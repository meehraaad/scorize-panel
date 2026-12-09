# Tests that don't flake, and stay fast

A flaky test (passes locally, fails on CI, passes on a re-run) costs every pull request a re-run
and teaches everyone to ignore red. CI's runners are much slower than a laptop: 4 shared vCPUs,
2 vitest workers, other files running beside yours (docs/ci.md). A test that only passes when the
machine is fast is a broken test, and often it hides a real bug a slow phone would hit too.

**Rules for every new or changed test.** Agents follow them like the other hard rules in AGENTS.md.

## 1. Wait for results, never for time

- After an action that does something async (a click that navigates, changes the address, saves),
  wait for its result: `await screen.findBy…` or `await waitFor(() => expect(…))`. Asserting
  synchronously right after the click passes only when React happened to render in time.
- Never use real time to create a state: no `await delay(400)` in a mock so that "loading" can be
  seen. Hold the response on a promise the test releases. Then "while it loads" is a state, not a
  race:
  ```ts
  let release = () => {};
  const answered = new Promise<void>((resolve) => { release = resolve; });
  server.use(http.get(URL, async () => { await answered; return HttpResponse.json(…); }));
  // … assert the loading state …
  release();
  ```
- Don't raise a timeout or add `retry` to make a test pass. Find what it was racing.

## 2. Act like a person: only on what is on screen

- Interact once the page has drawn the thing you're about to use. After a navigation, wait for the
  new page's heading before clicking on it. A click made while a lazy page still loads can land on
  an element that is being replaced, and then it is lost.
- Query elements fresh after each await. A reference kept across a re-render can point at a
  detached element, and clicks on it do nothing. Inside `waitFor`, look the element up on each try.
- An action retried inside `waitFor` must really repeat. `focus()` on an element that already has
  focus fires nothing, so `blur()` first (src/app/preload.test.tsx).

## 3. Count requests only when the page is quiet

- Before counting requests or asserting that something was _not_ loaded, `await settled()`
  (`src/test/settled.ts`, no query loading for 300 ms). On a slow runner a page's own late
  requests are still starting when its first text appears.
- Don't leave requests in flight at the end of a test. They answer during the next test and break
  its counts. Wait for the last view's result before the test ends.
- Reset module state that lives across tests (maps, caches, timers) in `beforeEach`.

## 4. When the test is right and the app is wrong

Several flaky tests here were real bugs that a fast machine hides. Fix the app:

- **The address**: use `useSearchParams` from `@/lib/router/searchParams`, never react-router's
  (ESLint enforces it). React Router's `setParams((current) => …)` gets the params of the last
  render, so two quick changes lost the first (`?show=busy` → off → «visa» kept `show=busy`).
- **A toast after saving, from a component that leaves the screen when it succeeds**
  (an answered to-do, a removed row): use `mutateAsync().then(ok, fail)`, not
  `mutate(vars, { onSuccess })`. React Query skips `mutate()`'s own callbacks once the component
  has unmounted, so the toast was sometimes lost.

## 5. Fast tests

A test file is the unit vitest spreads over workers and over CI's parts, so a slow file holds up
its whole part.

- Keep a file under ~15 s locally. Past that, split it by what it covers, as
  `src/app/pageData/` does: one list of cases, several part files, a guard that none is lost
  (docs/performance.md, "The guard").
- Test pure logic with plain unit tests (a function and its inputs), not by rendering the app. Keep
  `renderApp` for what needs the real page.
- One `renderApp` per test. Don't wait for anything the assertion doesn't need.
- Measure: `pnpm vitest run --reporter=json --outputFile=/tmp/t.json` gives each file's time.

## 6. Check a test for flakiness before pushing

Run the files you touched on few CPUs with more workers than CPUs. That's harsher than CI, so a
race shows up locally:

```sh
# Linux: 2 CPUs, 4 workers, a few times
for i in 1 2 3 4 5; do taskset -c 0-1 pnpm vitest run <files> --maxWorkers=4 || break; done
# macOS (no taskset): many more workers than cores
for i in 1 2 3 4 5; do pnpm vitest run <files> --maxWorkers=24 || break; done
```

If a test fails on CI and passes when its part is re-run, it is flaky: reproduce it as above, fix
the cause, and say what it was in the PR. The rules above come from these fixes:

| Test                             | What it raced                                        | Fix                                   |
| -------------------------------- | ---------------------------------------------------- | ------------------------------------- |
| `supervisor/Manager` (filters)   | two address updates before a re-render               | `@/lib/router/searchParams` (app bug) |
| `ActivityBox` (survey answer)    | the row unmounted before `mutate()`'s toast callback | `mutateAsync().then` (app bug)        |
| `SettingsArea` (settings tabs)   | clicked while the next lazy page loaded              | wait for its heading                  |
| `SalesReport` F07                | a 400 ms `delay` and a synchronous check             | a released promise and `waitFor`      |
| `preload` (focus intent)         | re-focusing a focused link fires nothing             | `blur()` before each `focus()`        |
| `CustomerTabs` (sale, no reload) | counted the page's own late requests                 | `settled()` first                     |
