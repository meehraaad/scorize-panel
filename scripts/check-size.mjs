// First-load budget (docs/architecture.md, "Performance budget"): the gzip size of what
// dist/index.html makes every visitor download before the first page (its scripts, the modules
// it preloads and its stylesheets). Run after `pnpm build`; fails when a budget is exceeded, so a
// heavy dependency or an eager import is caught in review instead of by users.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

// CSS 22.0: the type scale (named sizes, phone and wide values) and the finder's phone layout add
// about 0.5 KB of shared utility classes (2026-11-21).
// JS 187.2: the supervisor panel's client-services routes and nav (my services, their report, scopes; 2026-11-20).
// JS 187.4, CSS 21.5: the phone header lists the panels in the account menu (PanelChoices) and has
// smaller sizes (2026-11-21). JS 187.6: that panel list folds away on phones (2026-11-21).
// CSS 22.2: the finder's found-routes row, its phone results bar and the button scale (2026-11-21).
// JS 187.7: a case's tab per service, its route (2026-11-21).
// JS 188.4: the error screen's support code and the API client's request ID, which must work when a
// page's own code fails to load; the crash reporter itself loads only on a failure (2026-11-22).
// JS 189.1: the supervisor manager's section, its six sub-tab routes (team cases, team, moving
// cases, service settings) and their two queries, 0.7 KB (2026-11-22).
// JS 189.8: Executive Panel role, navigation and route prefetch definitions (2026-11-22).
// JS 196.1, CSS 22.3: what `test` weighed when the HR new-hire form merged in (195.3 / 22.201)
// plus the form's 0.5 KB, as CI measures it on Node 24 (2026-11-23, docs/performance.md).
// JS 196.2, CSS 22.4: enable the PWA build in CI and add the mobile install guide (2026-11-23).
// JS 196.5: the new-staff dialog's account-lookup flag and the hiring follow-ups in shared blocks,
// under 0.1 KB locally, plus CI's Node 24 margin (2026-11-23).
// JS 196.7: main's call-rating routes and test's hiring follow-ups together (+0.2 and +0.3 on 196.2).
// JS 197.4: the Executive customer workspace's nested route definitions and preload entries.
// The workspace screens, data loaders, and styles stay lazy.
// JS 196.4: sales call-rating navigation and routes. Their page and query code stay lazy (2026-11-23).
// JS 197.6: both of the above together, after test and main merged (2026-11-24).
// JS 197.7: 197.6 rounded up; the merged build measures just over 197.6 (2026-11-24).
// JS 197.9, CSS 22.8: the customer head's quick actions: the hover label under icon-only buttons
// (`tip`), the dock, the copy and tablet icons and the chat apps' brand colours, +0.2 JS and +0.3
// CSS locally on test's 197.2 / 22.3; CI's Node 24 measured the merge at 197.7 / 22.7 (2026-11-24).
// Site Health and Acquisition register two routes, one telemetry entry point and report layout styles.
// The report pages, collectors, and Web Vitals library load in separate chunks.
// Staff's tasks above the panels: the bell's combined count with its popup trigger and the /tasks route,
// the bottom tray minimized windows share, and the shared dismiss hook. The popup, the dock and the
// page stay lazy: +1.0 KB JS on test's 198.6; CSS as CI measures it (23.0, 22.9 locally) (2026-11-25).
// JS 199.9: CI on Node 24 measured the merged main just over 199.8 (2026-11-25).
// JS 199.8: main's personal call ratings under Me and test's pathway finder (Australia's nomination question,
// Canada's ranking, what-if) merged measure 199.7; none of the finder's code is in the first load (its what-if
// request has its own file), the rest is the shared chunks' module map (2026-11-25).
// JS 200.0: meeting0's calendar picker in the task composer and the tasks row's chips: their code stays
// lazy; the first load gains only the routes' module-map entries for the shared picker chunk, 199.896 → 199.943
// locally (2026-11-26).
// JS 200.4, CSS 23.1: the branch measured 200.018 / 23.010 on Node 26 before meeting0 round 2; its
// team boards add a «برد» route and nav item to the supervisor, executive and HR panels (pages
// lazy), 200.300 locally (2026-11-26).
// CSS 23.2: the pre-PR audit's dark-mode pills, truncation and focus outlines; CI (Linux) measured
// 23.1x where the local build rounds to 23.0 (2026-11-26).
// JS 200.6: the speed pass keeps the session through a rate limit (429), retries a short one once and
// saves the cache only on real changes; 200.3 → 200.52 locally (2026-11-27).
// JS 200.7: PageHeader isolates a Latin name in Persian titles (<bdi>), which is in the first load; 200.61
// locally (2026-11-27).
// JS 201.0: the shared copy and two-step delete strings (common.json «کپی شد», «بله، حذف»), which
// every panel reads, and icon buttons naming themselves in a tooltip (2026-11-27).
// JS 201.2: main's personal call ratings under «من» (a route in the Me layout) merged with the
// automation pass; CI (Node 24) measured 201.1, 200.9 locally (2026-11-28).
// JS 201.5: the executive customer page's case-file links (#212) merged after the budget above;
// 201.169 → 201.230 locally, CI (Node 24) measures ~0.2 more (2026-11-28).
// JS 202.8 / CSS 23.4: the finance panel (finance phase 1): its definition, role, nav strings and the
// queries its routes start; every page stays lazy. 201.2 → 202.6 JS and 23.0 → 23.3 CSS locally,
// plus CI's ~0.2 (2026-11-28).
// JS 203.0 / CSS 23.5: finance phase 2 part 4 (bank SMS): the unread-SMS query and its key that the
// templates route starts, and the pairing card's classes; every page stays lazy. Both were a few bytes
// over 202.8 / 23.4 locally (2026-11-29).
// JS 203.4 / CSS 23.6: finance phase 2 part 5 (money out): the «خروجی‌ها» nav item and route, its two
// page-data queries and filter, and whoami's open-asks count; the page, its dialogs and the category
// lists stay lazy. +0.2 KB JS and +0.1 CSS locally, plus CI's Node 24 margin (2026-11-29).
// JS 203.6: the withdrawal popup's once-a-session check in the workspace and finance in the task
// panels (bell, dock); the popup and its form stay lazy, +0.2 KB locally (2026-11-29).
// JS 203.8: «گردش و مغایرت» in the finance nav and its route's page data (the period filter); the
// page, its gap card and dialog stay lazy, +0.1 KB locally (2026-11-30).
// JS 204.0 / CSS 23.8: «صندوق‌ها» in the finance nav (its icon and route's page data) and the
// handover popup's once-a-session check; the page, its dialog and the popup stay lazy. 203.91 /
// 23.72 KB locally, plus CI's Node 24 margin (2026-11-30).
// JS 204.2: finance phase 8 (audit): the popups' one session flag the layout reads, and the finance
// lists' own query keys (each write refreshes only its lists); the popups' queue, the amount field
// and the dialogs stay lazy. +0.1 KB locally, plus CI's Node 24 margin (2026-11-30).
// JS 204.4 / CSS 23.9: no code change; CI (Node 24) measured the phase-8 build a few bytes over
// 204.2 / 23.8 on PR #225, so the margin covers it (2026-11-30).
// CSS 24.0: test's service stepper and hidden scrollbars (8fd3ee8, cbb85c7) measure 23.925 locally
// with no other change; the executive customers' merged owner pills add nothing measurable (2026-12-01).
// JS 204.9: phase 7 of the HR/Sales backlog: the review page's route data (its mine/account filter
// and the expense-invoice tab's query), the segmented parts' pressed style that the new period bar
// shares, the bottom bar's tabs for a single-key user and far dates' year (useFormat); the range
// calendar, the reason and received-detail windows stay lazy. 204.3 → 204.7 locally, plus CI's
// Node 24 margin (2026-12-01).
// JS 205.2 / CSS 24.1: no code change; CI (Node 24) measured the merge of test into the HR/Sales
// backlog at 205.0 / just over 24.0 on PR #230 (204.7 / 23.9 locally), so the margin covers it (2026-12-01).
// JS 205.5: the finance panel's new shell (two nav groups, one lazy tab layout for all of them, the
// settings route in the account menu); the settings page and its queries stay lazy. 205.0 → 205.2
// locally on test, and CI (Node 24) measured 205.4 on PR #234 (2026-12-02).
// CSS 24.2: the customer invoice redesign's card-transfer wait (the one spinner, its keyframes);
// 24.03 → 24.09 locally on test, and CI (Node 24) measured just over 24.1 on PR #235 (2026-12-02).
// JS 205.9: the finance panel redesign: four menu items with their route data (`boardApi`: the
// month, transactions, receivables and payables, one account and the overview), the menu's count
// (`NavBadge`, `me/waiting/`) and two arrow icons; the old receipts, received, outgoing and cash
// routes are gone. 205.2 → 205.7 locally, plus CI's Node 24 margin (2026-12-02).
// JS 207.6 / CSS 25.2: the finance boards' fidelity and next phases: twenty board icons in the shared
// icon map (trophy, trend, coin, bank, …), the account card tones and the money hero, and the new
// routes' data (writers' rates, partners, a month's close, holdings and net worth: `nextApi`, reads
// only; their writes and pages stay lazy). 205.9 → 207.3 JS and 24.1 → 25.0 CSS locally, plus CI's
// Node 24 margin (2026-12-02).
// JS 208.0: no code change; the merge of test (invoice redesign, supervisor pages moved) into the
// finance redesign is 207.4 locally and CI (Node 24) measured 207.8 on PR #236 (2026-12-02).
// JS 208.4 / CSS 25.8: the sales report (lang docs/sales-report), behind `salesReport`: its two routes'
// data (the filter parsed from the address, one query) and the founders' menu item; six chart tokens in
// both themes and the funnel's and cards' classes. The page, its charts and the range sheet stay lazy.
// 207.3 → 208.0 JS and 25.0 → 25.7 CSS locally, plus CI's Node 24 margin (2026-12-03).
// JS 208.5: the funnel's end (contract / product / writing) read from the address on first load, as its
// start and source are; its picker and texts stay lazy. 208.3 → 208.41 locally (2026-12-04).
// JS 208.7: the sales report's prefetched query waits on lang's cold build (202 `report_building`,
// its retry rule); the stale numbers' polling and texts stay lazy. 208.41 → 208.63 locally (2026-12-04).
// CSS 26.0: the lead funnel's branches (round 2, phase 5): the branch labels, the phone's branch list
// and the four branch colours (once, in :root), in the one stylesheet every page loads; the page's code
// stays lazy. 25.771 → 25.854 locally, plus CI's Node 24 margin (2026-12-04).
// JS 208.9: the report's comparison (`compare`, `cfrom`, `cto`) read from the address on first load, and
// its icon in the shared map; the picker, chips and texts stay lazy. 208.63 → 208.84 locally (2026-12-04).
// CSS 25.6: the accounts page as a wallet (cards, the money rail, the balance curve's fills and
// strokes, the stacked phone cards); every page stays lazy, 25.2 → 25.5 locally plus CI's margin
// (2026-12-04).
// JS 208.5 / CSS 26.6: test (the accounts wallet, the board, the supervisor panel retired) merged into the
// sales report: 208.1 / 26.3 locally, plus CI's Node 24 margin; the report's styles and the wallet's add up
// in the one stylesheet every page loads (2026-12-04).
// JS 208.8: CI (Node 24) measured that merge just over 208.5 (2026-12-04).
// JS 209.0: the sales manager's contracts area (round 3, phase 5): its layout, four routes, the old
// addresses' redirects and the register's query from the address; the pages stay lazy. 208.5 → 208.9
// locally, plus CI's margin (2026-12-06).
// JS 209.9: the sales manager's settings area (round 3, phase 6): its routes and the redirects from
// every old address, the section row's segmented and underline looks, and the tag, route and
// columns icons, the row scrolling its current tab into view; 209.0 → 209.7 locally, plus CI's margin
// (2026-12-06).
// JS 210.2: finance round 2: the setup popup (guide, pairing, samples and the template maker in one),
// the transactions range filter and the shared modal hook (209.9 → 210.0 locally, plus CI's margin).
// JS 209.2: unified staff reporting and payroll: route data preloads (`pulseQuery`, `myOverviewQuery`,
// `staffOverviewQuery`) and `manage_pay` in HR role/route guards; pages and report views stay lazy.
// 208.9 KB locally, plus CI's Node 24 margin (2026-12-06).
// JS 211.2 / CSS 27.0: test (unified staff reporting and payroll) merged into sales round 3 and finance
// round 2: 210.6 / 26.8 locally, plus CI's Node 24 margin (2026-12-06).
// JS 212.0: the manager's contracts page (its route behind its switch and its one query builder; the
// page, its dialogs and writes stay lazy) and HR pay's «افزودن» merged into test: 211.3 locally, CI
// (Node 24) measured 211.7, plus its margin (2026-12-07).
// JS 212.5: the finance header's live-rate bubble (its query and a lazy wrapper; the pill, the list
// and the refresh load on demand), about 0.2 KB, on test's 211.9 in CI. With the PWA build 211.9
// locally (Node 26), CI on Node 24 measured 212.3 (2026-12-07).
// JS 212.8 / CSS 27.2: HR's staff profile tabs (phase 4: the overview's day strip and two-column
// layouts, the KPI tab, the file's document slots and the grouped history). Their code stays in the
// person page's chunk; the first load gains about 0.1 KB JS (212.4 → 212.5 locally) and the new
// utility classes put CSS just over 27.0. Margin for CI's Node 24 (2026-12-08).
// JS 213.0: «من»'s tabs as routes (this month, work, pay, details, notifications), its guard and
// the password-free summary's query; the pages stay lazy. 212.9 locally (2026-12-08).
// JS 213.4 / CSS 27.4: «من» phase 7, the unread count on its tab row (the bell's query), the phone's
// whole-width tab track and its strings; the pages stay lazy. 213.2 / 27.2+ locally (2026-12-08).
// JS 213.8: phase 8 audit fixes (slip lines matched to rules by id, the cap refund with penalties,
// one «افزودن» bubble, month arrows). CI measured 213.7 (2026-12-08).
// JS 214.0: the executive manager's «گزارش» tab and route; the page and its query load in their own
// chunks (the route's loader imports the query). 213.6 locally, CI (Node 24) measured ~0.3 more (2026-12-08).
// JS 214.2: HR audit round 2 merged with the «گزارش» tab: persist skips every ['hr', …] key, the «من»
// unlock checks its age on every use, the shared MonthBar's limits. 213.5 locally, CI (Node 24) measured
// 214.1 (2026-12-08).
// JS 214.9: the sales manager's «منبع‌های لید» settings route, its query and the assign page's
// sources query, +0.7 KB; the editor, its hooks and the leads page's move-to-source action load
// with their pages (2026-12-08).
// JS 215.1 / CSS 27.5: the executive manager's phase 5 («تنظیم خدمت‌ها» as a list and editor,
// «سرپرست‌ها و دامنه‌ها» with the board's map): the pages stay lazy; the sales manager's permission
// moved to lib for the contract builder link, and the new utility classes. 214.854 / 27.420 locally
// (214.679 / 27.333 before), plus CI's Node 24 margin (2026-12-08).
// CSS 27.6: the staff profile and «من» brought to the canvas (gradient avatar, segmented tabs, score
// ring, the KPI card grid); CI measured 27.5 (2026-12-08).
// JS 215.3 / CSS 28.1: «مسیر مهاجرت»'s finder banner (#286): its three tones' tinted shadows
// (--banner-shadow*, both themes) and utility classes are in the shared stylesheet, 27.5 → 28.0; the
// route's last-result query adds to the first load's module map, CI measured 215.1 (2026-12-08).
// JS 215.9 / CSS 28.3: the finder banner together with the executive manager (phase 5 above, the
// segmented tabs and token undo): 215.201 / 28.210 locally, CI (Node 24) measured 215.8 / 28.2
// (2026-12-09).
// JS 216.3: management → messages' «تسک‌های سیستمی» route, its query and export link in the messages
// api module the founders panel already loads, and the site-health menu's own pulse icon; the page
// and its dialog stay lazy. 215.5 locally, CI (Node 24) measured 216.1 (2026-12-09).
// JS 217.0 / CSS 36.6: the applicant redesign (#295: guest home, case, documents, billing, auth), its
// story and hero utilities (arbitrary shadows, gradients, guest-hero nav variants) land in the one
// Tailwind sheet; pages stay lazy. 216.6 / 36.5 locally, CI (Node 24) measured 216.9 / 36.5. The
// CSS should come back down by moving the hero shadows and gradients into named classes (2026-12-11).
// CSS 36.7: the build test account link on the login step (#296), 36.6 locally (2026-12-11).
// JS 217.4: the phone tabs' glass lens gate (lib/glass/capable.ts) and its lazy import; the lens
// itself (vendor/liquid-glass, ~38 KB gzip) is its own chunk, loaded only on capable devices.
// 216.9 → 217.2 locally, plus CI's Node 24 margin (2026-12-11).
// JS 217.6: the tabs' Apple-style bar (liquid-bar) and the selected tab's pill over the whole tab;
// the rim refraction (NavRefraction) is lazy like the lens. 217.4 locally (2026-12-12).
// JS 218.6: `test` already measured 218.3 on CI (Node 24) before the sales money tab (#303) and 218.5
// after it; the tab's rework (#305) brings it to 218.4. The tab's screens stay lazy; the first load
// gains only shared chunks' module-map entries, so this records what `test` weighs (2026-12-12).
// JS 218.8: the PhD mentorship landing's route (/services/self-apply) and its lazy chunks' module-map
// entries; the page, its data and its dialogs stay lazy. 218.2 → 218.4 locally on test, CI (Node 24)
// measured 218.7 (2026-12-12).
const BUDGET_KB = { js: 218.8, css: 36.7 };
const DIST = 'dist';

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const files = [...html.matchAll(/(?:src|href)="[^"]*?\/(assets\/[^"]+\.(js|css))"/g)].map(
  ([, path, type]) => ({ path, type }),
);
if (files.length === 0) {
  console.error('check-size: no assets found in dist/index.html (run `pnpm build` first).');
  process.exit(1);
}

const totals = { js: 0, css: 0 };
for (const { path, type } of files) {
  totals[type] += gzipSync(readFileSync(join(DIST, path)), { level: 9 }).length / 1024;
}

let failed = false;
for (const type of ['js', 'css']) {
  const line = `${type.toUpperCase()} ${totals[type].toFixed(1)} KB gzip (budget ${BUDGET_KB[type]} KB)`;
  if (totals[type] > BUDGET_KB[type]) {
    console.error(`check-size: over budget: ${line}`);
    failed = true;
  } else console.log(`check-size: ${line}`);
}
process.exit(failed ? 1 : 0);
