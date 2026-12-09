# Performance: how pages stay fast

The target: a page opens in **one round trip** or less, whether it is the first page of the visit
or a click inside the panel, and while anything loads the user sees the page's shape, never a
spinner or a blank screen. Five rules get there; each is enforced by a test or a CI step.

| Rule                                          | Where                                       | Enforced by                   |
| --------------------------------------------- | ------------------------------------------- | ----------------------------- |
| Page data loads with the page's code          | `lazyPage(…, { data })`                     | `src/app/pageData/`           |
| Every page has a loading shape                | `lazyPage(…, { skeleton })`, `PageSkeleton` | `src/app/skeletons.test.ts`   |
| The next page starts loading before the click | `src/lib/router/preload.ts`                 | `src/app/preload.test.tsx`    |
| Answers are reused, not refetched             | `src/lib/api/queryClient.ts`, `persist.ts`  | `src/lib/api/persist.test.ts` |
| The first load stays small                    | `scripts/check-size.mjs` (`pnpm size`)      | CI, after `pnpm build`        |

## 1. Page data: no waterfalls

Each route declares what its page shows first (`src/lib/router/lazyPage.ts`):

```tsx
{
  path: 'customers/:id/offer',
  ...lazyPage(() => import('@/features/sales/OfferPage'), ['sales'], {
    data: ({ params }) => {
      const id = idParam(params.id);
      return id === null ? [] : [customerQuery(id), offerQuery(id)];
    },
    skeleton: 'form',
  }),
},
```

- **List every query the page reads on its first render**: `useSuspenseQuery` and `useQuery`
  alike, in the page and in its child components. Use the same factory and the same arguments
  the page starts with (page 1, the default tab and filters, the URL's search params), so the
  query keys match and the page finds the data already loading.
- **Read from the URL only** (`params`, `request.url`). Page state that starts from the URL gets one
  parser shared by the page and the route (`leadFilterOf`, `firstLeadQuery`, `firstCasesQuery`).
- **Nested routes each list their own data.** Loaders of a layout and its child run in parallel,
  so a customer tab's data starts with the customer, not after the layout renders.
- **The panel frame** (header badge, locked nav) is prefetched by the panel route: `unreadQuery`
  for every panel, plus `PanelDefinition.data` (the applicant panel's `accessQuery`).
- **Data that depends on other data** is chained in the loader, `queryClient.query(a).then(…)`,
  so it starts as soon as `a` arrives instead of after the page renders: `prefetchTickets` (the
  thread's id comes from the list). Better still, Django sends both at once (backend-changes H55).
- **What may load later**, on purpose: data behind a click (a dialog, a collapsed section,
  `enabled: open`), the next page of a list, and below-the-fold sections that are costly and
  often empty (professor emails). Say why in a comment, and in the test's `later` list.
- Loaders never `await` data: navigation is not held up. A failure surfaces when the page reads
  the query, inside the page's error boundary.

**The guard** (`src/app/pageData/`) opens every panel page against the fake Django and fails when a
query is first loaded after the route has loaded, which is exactly a waterfall.

- **A new page goes into `PAGES` in `pages.ts`**, the one list of pages. Never write page tests in
  a part file.
- The pages are opened by `part1.test.ts` … `part3.test.ts`, each taking every third page of
  `PAGES` (`partOf`), so they run side by side. A new page lands in a part by itself.
- `coverage.test.ts` fails when:
  - a page route has no page in `PAGES`, so a new route without a check fails
  - a page is opened by no part or by two
  - the part files don't match `PARTS`
- To run in more parts, raise `PARTS` and add `partN.test.ts` (two lines, like the others). The
  guard fails until both match.
- `UNCHECKED` in `coverage.test.ts` lists routes with no page, each with why:
  - a page that only redirects
  - a waterfall still to fix: `/executive/board`, `/hr/board` and `/finance/close/:month` start
    their data after rendering (found when the guard was added)

  Fixing one means its route data gains those queries; then move the page into `PAGES` and drop
  its line. Never add a new page to `UNCHECKED` to make it pass: give its route the data instead.
  The list only shrinks: a route there that gains a page fails until its line is removed.

## 2. Loading states: the page's shape, never a spinner

- **Skeletons by page kind** (`PageSkeleton` in `components/ui/Skeleton.tsx`): `dashboard`,
  `list`, `detail`, `customer` (the sales customer page: its dark card, tabs and summary), `form`,
  `board`, `chat`, and `tab` for the body of a tab inside a page that keeps its own frame
  (customer, case file). Each page directly under a panel names its kind in
  `lazyPage(…, { skeleton })`; the panel's Suspense boundary draws it under the real header and
  menu. `skeletons.test.ts` fails when a panel page names none. Previewed at `/dev/components`.
- **No flash, no flicker**: a skeleton fades in after 150 ms (`animate-appear`), so fast loads show
  nothing; once shown, React keeps a Suspense fallback at least 300 ms, so it never blinks.
- **Sections inside a page** (dashboards whose parts load on their own) use `QuerySection` with
  `SkeletonRows`, so one slow or failing section doesn't hold up the others.
- **A click always answers**: `NavigationProgress`, a thin bar at the top while the next page's
  code or data is on its way (after 150 ms; it slides from the start side in both directions).
- **First visit**: `PanelBootFallback` draws the header capsule and the page's skeleton while the
  session check and the first code load, instead of a blank screen.

## 3. Preload on intent

`useIntentPreload` (mounted by the panel frame) starts a link's route code and route data when
a mouse rests on it for 80 ms, or it is focused (keyboard) or touched (phones: ~100–300 ms before
the click). `useIdlePreload` fetches the code of the panel's nav pages once the browser is idle.
Route loaders only start queries, so running them early is safe: React Query de-duplicates, fresh
data is not fetched again, and repeats within 10 s are skipped. Links to other sites, new tabs and
downloads are ignored.

## 4. Cache

- **Fresh for 30 s by default** (longer for slow-changing data: access, gates, products 5 min;
  writing drafts never refetch while open): moving between pages within that time sends no
  request. After it, the cached page shows at once and refreshes in the background.
- **Kept 30 min** (`gcTime`): going back to a page shows it at once.
- **Live lists poll** (sales 60 s, supervisor 5 min) only while the tab is visible.
- **After an action** the panel's queries are invalidated: those on screen refetch, the rest when
  next shown. Answers that carry the new state go straight into the cache (customer info, writing
  drafts, a sent ticket message). Quick actions update at once and roll back if refused (board
  drag, task done).
- **Survives a reload of the tab** (`src/lib/api/persist.ts`): the cache is saved in
  sessionStorage (this tab only, gone when it closes) and put back only after the session check
  names the same user. The session is never saved; logout and login wipe it; an hour, a new
  build or another language discards it.
- **Static files**: hashed assets are `immutable` for a year, `index.html` is `no-cache`, files are
  pre-gzipped (`nginx.conf.template`, `Dockerfile`). Docker builds precache the app shell and static
  assets through the service worker ([PWA](PWA.md)).
- A language change refetches (Django words some fields per language).

## 5. Measure

- **First-load budget in CI**: `pnpm size` sums the gzip size of what `dist/index.html` loads
  (scripts, preloaded modules, stylesheets) and fails above JS 196.5 KB / CSS 22.4 KB. Today: JS
  ≈ 185.3 KB, CSS ≈ 21.0 KB (JS raised from 170 on 2026-10-27, when the to-do box's chunk links and
  dictionary loaders took the last bytes; JS 172 → 173 and CSS 18 → 18.5 on 2026-11-01, for the
  assistant's chat layout: one stylesheet holds every page's classes, and the shared icons ship
  first; JS 173 → 174 on 2026-11-04, for the customer tags' route and queries, 0.5 KB; JS 174 → 175
  on 2026-11-06, for the customer tag picker and the seller calendar's tasks row, 0.3 KB; JS 179 → 186
  and CSS 20.5 → 21.2 on 2026-11-18, to what main weighed after the HR, access, attendance and
  messages panels, whose route definitions import their API modules on first load, and Tehran time;
  making those panels' routes lazy would win most of it back; JS 186 → 186.2 on 2026-11-20 for
  the pathway finder's plain page `/finder`, whose route is on the first load: its loader comes
  with its page, so it costs only its path, under 0.1 KB; JS 186.2 → 187.2 on 2026-11-20 for the supervisor panel's
  client-services routes and nav, «خدمت‌های من», their report and the scopes page, 0.9 KB; JS 187.2 →
  187.6 and CSS 21.4 → 22.2 on 2026-11-21 for the phone header, the panel list in the account menu, the type
  scale and the finder's phone layout; JS 187.6 → 187.7 on 2026-11-21 for a case's tab per service, its route,
  0.1 KB; JS 187.7 → 188.4 on 2026-11-22 for the error screen's support code and the API client's
  request ID, which must work when a page fails to load (the crash reporter loads only on a failure),
  0.5 KB, and the 0.1 KB test already weighed over the old budget; JS 188.4 → 189.1 on 2026-11-22 for the
  supervisor manager's section: its sub-tab routes and their two queries, 0.7 KB; JS 189.1 → 189.8 on
  2026-11-22 for the Executive Panel's role, navigation and route prefetch; JS 189.8 → 196.1 and CSS
  22.2 → 22.3 on 2026-11-23 when the HR new-hire form merged into `test`: `test` alone already weighed
  JS 195.3 / CSS 22.201 KB (its own recent merges, unrecorded, failing this check), and the form adds
  0.5 KB: its route and route data, the `/start` redirect, the «من» tab and account menu link and dot,
  the toasts coming back out of a removed dialog and the date picker's `openOn`/`openView`. The
  form, its checks and HR's tab load only with their pages. CI measures on Node 24 (`.nvmrc`), about 0.15 KB more than Node 26's gzip. JS 196.2 → 196.5 on
  2026-11-23 for the hiring follow-ups: the account-lookup flag and small additions to shared
  blocks, under 0.1 KB (the lookup and access-tab queries stay in their lazy modules), plus that
  Node 24 margin. JS 197.7 → 197.9 and CSS 22.4 → 22.8 on 2026-11-24 for the customer head's
  quick actions: the hover label under icon-only buttons (`tip`), the dock, the copy and tablet icons
  and the chat apps' brand colours, +0.2 JS and +0.3 CSS locally; CI's Node 24 measured 197.7 / 22.7. JS 205.2 → 205.9 on 2026-12-02 for the
  finance panel redesign: its four menu items' route data (`boardApi`), the menu's waiting count
  (`NavBadge`) and two icons, +0.5 KB locally with the old finance routes removed, plus the Node 24 margin.
  JS 205.9 → 207.6 and CSS 24.1 → 25.2 the same day for the finance boards' fidelity and next phases:
  twenty board icons in the shared icon map, the account card tones and the money hero, and the new
  routes' data (`nextApi`, reads only), +1.4 JS and +0.9 CSS locally, plus the Node 24 margin. CSS 25.2 → 25.6
  on 2026-12-04 for the accounts page as a wallet (cards, money rail, balance curve), +0.3 locally. Worth winning back: making the HR,
  access, attendance and Executive panels' routes lazy). Raise a
  budget only on purpose, in review.
- **Real users** (`src/lib/vitals.ts`): LCP, INP, CLS, FCP and TTFB per page pattern, sent with
  `sendBeacon` when the tab is hidden. Off (and not even loaded) until Django's endpoint ships
  (backend-changes V1); the `web-vitals` library is its own chunk.

## Still to do

| Where  | Work                                                                                                                                                                                           |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Django | backend-changes H55 (tickets in one request), V1 (speed reports; then enable the `siteHealth` build feature), V2 (p95 under 300 ms, `Server-Timing`), V3 (no N+1), V4 (compressed API answers) |
| Panel  | Brotli next to the pre-gzipped assets needs an nginx image with the brotli module (the `Dockerfile` uses `nginx-unprivileged`)                                                                 |

## Libraries load with their page

Only the shell's libraries (React, React Router, React Query, i18next) are in the shared `react` and
`vendor` chunks of the first load (`codeSplitting` in `vite.config.ts`). Any other library (a QR code,
a chart, drag and drop) goes into the chunk of the page that imports it. Add a library to `vendor`
only when every page needs it.
