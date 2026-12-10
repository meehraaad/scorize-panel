# Scorize Panel — project map (for any AI assistant)

Vite + React 19 + TypeScript SPA for Scorize's logged-in panels (applicant panel first), served at
`/panel/` on the main site's domain. The backend is the separate `scorize` Django repo
(`~/scorize`); this repo only calls its REST API under `/api/`, authenticated with the Django session cookie.

Design source: the "Scorize Dashboard Redesign" canvas (claude.ai artifact JEXyTSQ8XukDdVB2zphw28),
versions V6/V7 for the applicant panel.

## Read first

- `docs/architecture.md`: folder layout, every tech decision, theming, i18n, performance budget
- `docs/backend-integration.md`: how the panel talks to Django today (auth flow, endpoints)
- `docs/performance.md`: page data, loading skeletons, preload, cache and size budget
- `docs/backend-changes.md`: every change the redesign needs in Django. **Do not edit or connect anything
  in the scorize repo** until the migration: the old site must keep working as it is. Add needed backend
  changes to this list instead

## Hard rules

- **Tests don't race the clock** (docs/testing.md): wait for results, never for time; act only on
  what is on screen; `settled()` before counting requests; no retries or longer timeouts to hide a
  flake. Check new tests under load before pushing (docs/testing.md, section 6).
- **No literal UI text.** Every string goes in `src/locales/fa/*.json` (source) and every other
  language, used via `t('key')`. ESLint (`i18next/no-literal-string`) and `pnpm i18n:check` enforce it.
- **No raw colors.** Use token classes (`bg-surface`, `text-text-2`, `bg-primary`, …) from
  `src/styles/tokens.css`. A new token needs both light and dark values.
- **Type scale.** Text sizes by name (`text-title`, `text-lead`, `text-body`, …; smaller on phones),
  not pixels (docs/architecture.md, "Type scale"). Answers and fields stay 16px on phones.
- **RTL-safe layout.** Use logical utilities (`ps-*`, `me-*`, `start-*`, `text-start`), never `left`/`right`.
- **Panels**: navigation and routes live in `src/panels/<panel>/`; layouts in `src/app/layouts/`.
  Every page is lazy (`lazyPage`). Layers are enforced by ESLint (see docs/architecture.md).
- **Fast pages** (docs/performance.md). Each route lists every query its page reads on first render
  and names its loading shape: `lazyPage(load, namespaces, { data, skeleton })`. Add each new page
  to `PAGES` in `src/app/pageData/pages.ts` (never to a part file; `coverage.test.ts` fails a route
  without one). No spinners: loading shows `PageSkeleton` / `SkeletonRows`.
- **API calls** go through `api()` in `src/lib/api/client.ts` and React Query, straight to Django's
  endpoints (table in docs/backend-integration.md; schema at `/api/schema/`): the app has no mock
  mode and no sample data. `src/mocks/` is the fake Django the **tests** run against: mirror each
  new endpoint there with the shape Django sends. A feature whose endpoint hasn't shipped stays off
  in `src/lib/applicant/onServer.ts`.
- **Build pages from shared blocks** (`src/components/ui/`, listed in docs/architecture.md, previewed
  at `/dev/components` in dev). Don't copy a block's markup into a feature: extend the block instead.
- Accessible markup: real `<button>`/`<a>`, `aria-label` on icon-only buttons, touch targets ≥ 44px.
- **Messages**: what an action did goes in a toast (`toast.success/error` from `src/lib/toast.ts`;
  uploads through `uploadFile`/`uploadWithToast` in `src/lib/upload.ts`). `<Notice>` is only for what
  must be fixed on the page first or describes the page (docs/architecture.md, "Messages").
- **Money** (the finance panel, `src/features/finance/`, and the sale's account pick): the panel never
  decides a payment's state or shows a full card number itself. Decisions are Django's (`/api/finance/v1/`,
  one settle path), and a payment decision also refreshes tasks, the bell and the sales pages; any other
  finance write refreshes only its own lists (`features/finance/mutations.ts`), also when Django refuses
  it because the data moved on. Every amount a person types is an `AmountField` (Persian digits, live
  separators). A signed amount goes through `useFinanceFormat().signed` (sign and digits as one LTR piece),
  never `'+' + amount`; a report's period through `PeriodFilter` (its range calendar is lazy); a decision
  that needs a reason through `components/ReasonDialog`. Gate each page and nav item by its own finance key, like the route guard. A new locale namespace only reaches the tests
  after `node_modules/.vitest-cache` is cleared. An account is shown to staff by its name only
  (`useFinanceFormat().account`, `components/AccountMark`; bank and last four are `accountDetail`), never
  «bank •••• 1234»; the customer's payment page keeps bank and card. The redesigned pages (lang
  docs/finance/redesign): «ماه» `MonthPage`, «تراکنش‌ها» `TransactionsPage` (receipts and deposits open beside
  the list, `?open=<row key>`), «دریافتنی و پرداختنی» `ObligationsPage`, «دارایی‌ها» `AssetsPage` and one
  account's `AccountPage`; their queries live under `BOARD_KEY` (`boardApi.ts`), which every money write
  refreshes. A menu item's count is `NavItem.useBadge`. The look follows the boards (artifact
  SC5G2HLEgQWYHuy2qeVrfF): dark heroes are `bg-money-hero` (plum in both themes), an account's card and its
  page share one colour from `cardTone.ts` (`cardTones` over the cards shown together, `TONE_CLASS` →
  `bg-account tone-*`), month arrows are `components/MonthNav` (earlier month on the start side) or
  `MonthPill`. The next phases (lang `NEXT-PLAN.md`, queries and writes in `nextApi.ts`): «دستمزد
  نویسنده‌ها» `WritersPage`, «شرکا و سهم‌ها» `PartnersPage`, the paste dialog `components/PasteDialog`,
  holdings and net worth (`AssetsPage` `?view=all|accounts|stores`, `components/Holdings`), and «بستن ماه»
  `CloseMonthPage` (`/finance/close/<YYYY-MM>`, `splitProfit` mirrors lang `closing.split`).
- **HR and «من»** (`src/features/hr/`; lang `docs/hr/panel-completion/PLAN.md`): one staff list at
  `/hr/staff`, its views and filters in the address (`?view=chart|teams|moves|rules`, `cols=pay`, `q`, `team`,
  `state`, `month`, `open`); the old `/hr/pay/*` and `settings/plans|pay` redirect there. A person's file is
  `/hr/staff/:id?tab=overview|kpi|pay|file|history`. Every pay figure is Django's: HR's and «من»'s month
  is one `calc/PayCalculation` over `calc/model.ts` (slip lines match their rule by id), and a money write
  (`pay/components/add/`, `calc/ChangeSheet`) saves only the body Django previewed. «من» is routes
  (`/me`, `/me/work`, `/me/pay`, `/me/info`, `/me/settings`) for any active staff member, others go to
  `/account`; the slip's password is held 15 minutes in memory (`me/unlockContext.ts`), and the IBAN is
  only ever its last four.
- **A seller's sale** (`features/sales/components/SellDialog`, `SaleHandoff`; lang docs/sales-invoice-flow):
  every number is the server's quote (`quoteQuery`, keyed by basket, agreed total and credit); the sale never
  pays or opens the bank, its handoff shows the one invoice link; the customer picks online or transfer on
  that invoice (`contract/payment/Purchase.tsx`). A dialog that lives in the search (`?sell=`, `?sold=`)
  goes on a route with `shouldRevalidate: keepOnSearchChange` (`lib/router/lazyPage.ts`), so opening it
  doesn't refetch the page under it.
- **The sales report** («گزارش فروش», `features/sales/report/`; lang docs/sales-report): one page at
  `/sales/manager/report` and `/founders/sales-report`; its whole view lives in the address
  (`reportFilterOf` / `reportSearchOf`), so both routes use `keepOnSearchChange` and `reportPageQuery`. The
  funnel's filter is its title (`FunnelFilter`), its chart pure geometry (`funnelGeometry.ts`); rates and
  averages are worked out here from the server's counts. A range past 366 days isn't asked for (`tooLong`).
  Each view is a snapshot (`report/query.ts`: `staleTime: Infinity`, no focus/reconnect refetch, never
  replaced by sales changes); only «به‌روزرسانی گزارش» rebuilds it (lang's `refresh=1`, then its `since` until
  numbers built from then on). Builds and Excel files are jobs (`lib/jobs/jobs.ts`, the report's in
  `reportJobs.ts`): they poll to one deadline whatever page or panel the person moves to, show as pills in
  the corner (`components/ui/JobTray.tsx`, mounted in `WorkspaceLayout`), keep a finished file in memory
  only, and go with logout or another account. «منابع قراردادها» (`ContractSources.tsx`) counts every win
  in the range by its credited lead's source, not the funnel's cohort. The manager's «قراردادها»
  (`ContractsLayout`: templates, the agreement desk, the customers' contracts `ContractRegisterPage`) and
  «تنظیمات» (`SettingsLayout`: tags, pathways, stages, consultations, phone) areas; every older manager
  address redirects with its query string, and the phone key alone opens only `settings/phone…`
  (`managerArea`, `src/panels/sales/index.tsx`). The branching funnel, the journey (`Journey.tsx`) and the comparison (`ComparePicker`,
  `compare.tsx`; a delta's colour says better or worse, `goodWhen`) draw with the shared `components/charts/`
  (`Histogram`, `StackBar`, `Ghost`, `Delta`, the funnel).
- **The executive manager** (`/executive/manager`, `src/panels/executive/manager.ts`; pages in
  `features/supervisor/{contracts,manager,scopes}`; lang docs/executive/manager-completion/PLAN.md and
  docs/client-services.md): «قراردادها» (index; lane, search, owner, kind and `?supervisor=` in the address),
  «تیم» (`?person=` opens «انتقال کار», `?focus=` rings a card), «وضعیت خدمت‌ها» (`services`, `?period=`,
  `?team=`), «سرپرست‌ها و دامنه‌ها» (`scopes`), «تنظیم خدمت‌ها» (`kinds`), the team report (`report`), and mail.
  Old `cases` and `move` addresses redirect with `replace`. Every owner change goes through the page
  (`contracts/saving.tsx`): its toast's «برگرداندن» sends back the server's signed `undo.token` as it came
  (null when nothing changed). Needs `apply.can_assign_supervisor`; the service pages need
  `ON_SERVER.clientServices`.
- **Links from API data** go through `safeHref()` (`src/lib/url.ts`). The CSP (`security-headers.conf`)
  allows no inline scripts except the hashed boot script in `index.html`.

## Git flow (read `docs/git-flow.md`; same rules in lang and scorize-panel)

- **Branch** from the latest `origin/test`: `git fetch origin && git switch -c <type>/<area>-<slug> origin/test --no-track`. `type` is one of `feat|fix|perf|refactor|docs|chore|test|hotfix`. Lowercase kebab-case, e.g. `feat/finance-sms-setup`. No agent prefixes (`codex/`, `feature/`, `merge/`): the agent goes in the commit trailer and the PR body. Claude cloud sessions keep the `claude/*` branch they were given. Work that spans both repos uses the same branch name in each.
- **PR** always into `test`, never into prod (`master` in lang, `main` in the panel), never into another branch. The title is a Conventional Commit (`feat(finance): …`). Keep the branch current by merging `origin/test` into it: no rebase, no force-push.
- **Merge** with a merge commit, only when CI is green (the panel: `check` + `branch-rules`; lang: `branch-rules` + full pytest compared with an `origin/test` baseline), then delete the branch remotely and locally (`gh pr merge <n> --merge --delete-branch`).
- **Release** (`test` → prod) only when the owner says go. **Hotfix**: `hotfix/<slug>` from prod, PR into prod, then the same branch into `test`.

## Commands

`pnpm dev` (proxy to Django on :8000) · `pnpm lint` · `pnpm typecheck` ·
`pnpm test` · `pnpm i18n:check` · `pnpm build` · `pnpm size` (after build). Run lint, typecheck, test and i18n:check before finishing a change.

**Small changes** (text, a style, one component, a fix in a file or two): run only `pnpm lint` and
`pnpm typecheck` on your side, then push. CI runs the rest, so don't wait for it or re-run it locally.
Put several small asks in one PR rather than one PR each.

**CI** (docs/ci.md): the tests run in 6 parts (`test (n/6)`; reproduce one with
`pnpm test --shard=n/6`), and `check` is the one gate: a new job goes in its `needs`. A PR's lint
is cached; the full lint runs after a merge on `test`, so fix a red `test` lint at once. Quick
check before pushing: `pnpm vitest run --changed origin/test`. A test that passes only on a re-run
is flaky: fix it (docs/testing.md).

- **Popups:** every modal `<dialog>` opens through `components/ui/useModal` (`Dialog`, `Sheet`, `StageDialog`, the date pickers, `CallRequest`, the agenda popup, the «بیشتر» sheet; `PanelSwitcher` is its own). The dim layer and the page's scroll lock are one CSS rule in `styles/index.css` (`::backdrop` loses custom properties on older iOS Safari, so never use `backdrop:bg-black/40`). The finance «اتصال گوشی و پیامک» popup (`features/finance/components/shortcutGuide/`: `SmsSetupDialog`, `SetupSamples`, `SetupTemplateMaker`) is the guide and the tool in one; opened without an account it asks which first.
