# CI: what runs and what to keep in mind

`.github/workflows/ci.yml` runs on every pull request and on every push to `test` and `main`.
Branch protection waits on two names only: `check` (this workflow) and `branch-rules`
(`branch-rules.yml`, docs/git-flow.md).

| Job                         | What it runs                                               | Usual time |
| --------------------------- | ---------------------------------------------------------- | ---------- |
| `lint`                      | `format:check`, ESLint (cached on PRs), `i18n:check`       | ~1–3 min   |
| `typecheck`                 | `pnpm typecheck`                                           | ~1.5 min   |
| `test (1/6)` … `test (6/6)` | `pnpm test --shard=n/6`: a sixth of the test files each    | ~1.5–2 min |
| `build`                     | `pnpm build`, then `pnpm size`                             | ~1.5 min   |
| `check`                     | fails unless every job above succeeded                     | seconds    |
| `image`                     | pushes to `main` only: the `ghcr.io/…/scorize-panel` image | —          |

## `check` is the one gate

- It has `if: always()` and fails when any job it needs failed, was cancelled or was skipped.
  Without that, a failed job makes `check` **skipped**, and GitHub counts a skipped required check
  as passed: a red test would not block the merge.
- **A new job goes in `check.needs`**, or it can fail without blocking anything.
- A newer push cancels the older run of the same branch (`concurrency`), so `check` shows red on
  the older commit. That's expected: only the newest commit's run counts. On `test`, two merges
  close together leave only the second one's run.
- Don't give a needed job an `if` that can skip it on a PR: the gate treats a skipped job as a
  failure. Put such a job outside `check.needs` on purpose, and say so in a comment.
- Branch protection requires the name `check`. Renaming it, or requiring a matrix job like
  `test (1/6)` by name instead, needs a change in the repo's settings too.

## Tests in parts

- vitest gives each test file to exactly one part, and each file already runs in its own worker,
  so splitting changes no result. `fail-fast` is off: every part finishes, so one run shows every
  failure.
- Reproduce a failing part locally: `pnpm test --shard=2/6` (the job's name says which part).
- Some tests are flaky on CI's slower runners (they pass locally and on a re-run):
  `SettingsArea`, `preload`, `onServer`, `i18n`, `SalesReport`, the supervisor `Manager` test.
  Re-run only the failed part (`gh run rerun <id> --failed`) before hunting a bug, and fix the
  flake when you can; don't add retries to hide it.
- The parts are split by file count, not by time. A part can't finish faster than its slowest
  file, so more parts only help while no single file is slower than a part. Measure first (per
  file: `pnpm vitest run --reporter=json --outputFile=<file>`):
  - if one file is the floor, split that file;
  - if every part is clearly slower than build and typecheck (~1.5 min), raise the count: the
    matrix list and the `/6` together.
- The page-data check was the floor (171 pages in one file, ~63 s, mostly its 300 ms quiet wait
  per page), so it runs as `src/app/pageData/part1…3.test.ts` over one list of pages
  (docs/performance.md, "The guard"). Its parts are even by design, about 21 s each locally. The
  slowest files now are `SalesReport` (~26 s) and `CustomerTabs` (~23 s).
- Before pushing, a quick run of only the tests your change touches:
  `pnpm vitest run --changed origin/test`. The full suite locally takes ~2 min on a 12-core laptop.

## Lint cache

- ESLint uses `strictTypeChecked`: some rules read types from other files. On a PR, ESLint skips
  files whose content hasn't changed since the cached run, so a change in `a.ts`'s types can leave
  a new finding in an unchanged `b.ts` unseen.
- That gap closes after merging: a push to `test` or `main` restores no cache and lints
  everything. **If `test`'s CI turns red on lint after a merge, fix it at once on a new branch.**
- The cache key changes with `pnpm-lock.yaml`, `eslint.config.js` and `tsconfig*.json`, so a PR
  touching any of them lints everything.
- The cache is by content (`--cache-strategy content`): checkout gives every file a new time, so
  the default (by time) would never hit.
- To lint with no cache on a PR (e.g. to rule the cache out), re-run the job after deleting the
  `eslint-…` caches in the repo's Actions → Caches, or run `pnpm lint` locally.

## Changing the workflow

- Pin every action by commit SHA with its version in a comment, like the rest of the file.
- Never put `github.event.*` text (titles, branch names, bodies) straight into a `run:`; pass it
  through `env:` (see `branch-rules.yml`).
- The PR that changes CI is its own proof: check the job times and that `check` fails on a test
  failure before merging.
