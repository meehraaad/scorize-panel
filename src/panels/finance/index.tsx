import { redirect } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  ACCOUNTS_PERMISSIONS,
  ALL_ACCOUNTS_PERMISSION,
  BANK_SMS_PERMISSION,
  CLOSE_PERMISSION,
  FINANCE_PERMISSIONS,
  REPORTS_PERMISSION,
  accountChangesQuery,
  accountsQuery,
  devicesQuery,
  handoversQuery,
  flowFilterOf,
  flowQuery,
  presetsQuery,
  templatesQuery,
  unreadSmsQuery,
} from '@/features/finance/api';
import {
  ledgerQuery,
  monthQuery,
  obligationsQuery,
  overviewQuery,
  transactionFilterOf,
  transactionsQuery,
  waitingQuery,
} from '@/features/finance/boardApi';
import {
  assetView,
  ASSET_KEYS,
  FINANCE_PAGES,
  TRANSACTION_KEYS,
  hrefOf,
} from '@/features/finance/pages';
import { liveRatesQuery, settingsQuery } from '@/features/finance/settingsApi';
import { RatesBubble } from '@/features/finance/ratesBubble';
import { hrPath } from '@/features/hr/paths';
import { SettingsMenu } from '@/features/finance/settingsMenu';
import { queryClient } from '@/lib/api/queryClient';
import { hasAnyPermission } from '@/lib/auth/roles';
import { sessionQuery, START_PATH } from '@/lib/auth/session';
import i18n from '@/lib/i18n';
import { calendarKind } from '@/lib/i18n/useCalendar';
import { lazyPage } from '@/lib/router/lazyPage';
import type { NavItem, PanelDefinition } from '../types';

/** The signed-in user's keys, from the session the panel loaded first (a route's data runs after it). */
const holds = (permission: string | readonly string[]) => {
  const me = queryClient.getQueryData(sessionQuery.queryKey);
  return Boolean(me && hasAnyPermission(me, permission));
};

/** The count on «تراکنش‌ها»: what waits for me (a cheap read, kept a minute). */
const useWaiting = () => useQuery(waitingQuery).data?.total;

const NAVIGATION = [
  {
    id: 'month',
    to: '',
    label: 'panels.finance.nav.month',
    tab: 'panels.finance.nav.month',
    icon: 'chart',
    permission: REPORTS_PERMISSION,
  },
  {
    id: 'transactions',
    to: 'transactions',
    label: 'panels.finance.nav.transactions',
    tab: 'panels.finance.nav.transactions',
    icon: 'list',
    permission: TRANSACTION_KEYS,
    useBadge: useWaiting,
  },
  {
    id: 'obligations',
    to: 'obligations',
    label: 'panels.finance.nav.obligations',
    tab: 'panels.finance.nav.obligationsTab',
    icon: 'calendar',
    permission: REPORTS_PERMISSION,
  },
  {
    id: 'assets',
    to: 'accounts',
    label: 'panels.finance.nav.assets',
    tab: 'panels.finance.nav.assets',
    icon: 'card',
    permission: ASSET_KEYS,
  },
  {
    // «تنظیمات»: the main currency and rates, the SMS templates, partners. No
    // bottom tab on a phone: it sits in the «بیشتر» sheet (it is also in the account menu).
    id: 'settings',
    to: 'settings',
    label: 'panels.finance.nav.settings',
    icon: 'settings',
    permission: FINANCE_PERMISSIONS,
  },
] as const satisfies readonly NavItem[];

/**
 * The pages check their key too: the role only opens the panel. Someone without this page's key
 * goes to the first finance page they may open (`FINANCE_PAGES`, in menu order).
 */
const holders = (permission: string | readonly string[]) => async () => {
  const me = await queryClient.query({ ...sessionQuery, staleTime: 'static' });
  if (!me) return redirect(START_PATH);
  if (hasAnyPermission(me, permission)) return null;
  const first = FINANCE_PAGES.find((page) => hasAnyPermission(me, page.permission));
  return redirect(first ? hrefOf(first) : START_PATH);
};

/**
 * Finance (design: the «پنل مالی · داشبورد جدید» canvas): «ماه» the month at a glance in the main
 * currency; «تراکنش‌ها» one list of money in and out, with the receipts to decide (never on one's
 * own sale or upload) and the withdrawals to explain; «دریافتنی و پرداختنی» instalments to come and
 * pay and recurring payments to go; «دارایی‌ها» the accounts (each with its own page: balance,
 * ledger, bank check, settings and phones), the cash boxes and their handovers, and the flow against
 * the banks; «تنظیمات», from the account menu, the main currency and rates and the bank-SMS
 * templates. Django: `api/finance/v1/`. Every page is its own lazy chunk.
 */
export const financePanel: PanelDefinition = {
  id: 'finance',
  path: 'finance',
  name: 'panels.finance.name',
  description: 'panels.finance.description',
  icon: 'card',
  tone: 'warn',
  navLabel: 'panels.finance.nav.label',
  navigation: NAVIGATION,
  // «تنظیمات مالی» in the account menu, loaded when the menu opens.
  account: { Menu: SettingsMenu },
  // Today's dollar in tomans beside the bell (docs/finance/live-rates.md); its code loads after the
  // page, its data with every page (the backend and the panel both keep it an hour).
  headerAction: RatesBubble,
  data: () => [liveRatesQuery],
  // Each route lists what its page shows first (docs/performance.md, "Page data").
  routes: [
    // The tabs of each menu item (`features/finance/pages.ts`) over their pages.
    {
      // The menu's count (what waits for me) comes with every finance page.
      ...lazyPage(() => import('@/features/finance/FinanceLayout'), ['finance'], {
        data: () => [waitingQuery],
      }),
      children: [
        // «ماه»: the month at a glance.
        {
          index: true,
          ...lazyPage(() => import('@/features/finance/MonthPage'), ['finance'], {
            guard: holders(REPORTS_PERMISSION),
            data: ({ request }) => [
              monthQuery(new URL(request.url).searchParams.get('month')),
              settingsQuery,
              holds(ACCOUNTS_PERMISSIONS) && overviewQuery,
              waitingQuery,
            ],
            skeleton: 'list',
          }),
        },
        // «تراکنش‌ها»: money in and out, and what waits for a decision.
        {
          path: 'transactions',
          ...lazyPage(() => import('@/features/finance/TransactionsPage'), ['finance'], {
            guard: holders(TRANSACTION_KEYS),
            data: ({ request }) => {
              // The totals above the list come with it (`summary`).
              return [transactionsQuery(transactionFilterOf(new URL(request.url).searchParams))];
            },
            skeleton: 'list',
          }),
        },
        // «دریافتنی و پرداختنی».
        {
          path: 'obligations',
          ...lazyPage(() => import('@/features/finance/ObligationsPage'), ['finance'], {
            guard: holders(REPORTS_PERMISSION),
            data: ({ request }) => [
              obligationsQuery(new URL(request.url).searchParams.get('month')),
            ],
            skeleton: 'list',
          }),
        },
        // «دارایی‌ها»: the accounts and cash boxes, one account, and the flow.
        {
          path: 'accounts',
          ...lazyPage(() => import('@/features/finance/AssetsPage'), ['finance'], {
            guard: holders(ASSET_KEYS),
            data: async ({ request }) => {
              const { assetsQuery, netWorthQuery, pricesQuery } =
                await import('@/features/finance/nextApi');
              const accounts = holds(ACCOUNTS_PERMISSIONS);
              const reports = holds(REPORTS_PERMISSION);
              const manager = holds(ALL_ACCOUNTS_PERMISSION);
              const view = assetView(
                new URL(request.url).searchParams.get('view'),
                accounts,
                reports,
                manager,
              );
              const money = accounts && view !== 'stores';
              return [
                accounts && overviewQuery,
                money && handoversQuery({ page: 1 }),
                manager && money && accountsQuery,
                (reports || manager) && view !== 'accounts' && assetsQuery,
                reports && accounts && netWorthQuery,
                view === 'stores' && pricesQuery,
              ];
            },
            skeleton: 'list',
          }),
        },
        {
          path: 'accounts/:id',
          ...lazyPage(() => import('@/features/finance/AccountPage'), ['finance'], {
            guard: holders(ACCOUNTS_PERMISSIONS),
            data: ({ params }) => [
              accountsQuery,
              overviewQuery,
              devicesQuery,
              accountChangesQuery(Number(params.id)),
              ledgerQuery(Number(params.id)),
              holds(REPORTS_PERMISSION) &&
                flowQuery(flowFilterOf(new URLSearchParams(), calendarKind(i18n.language))),
            ],
            skeleton: 'list',
          }),
        },
        {
          path: 'flow',
          ...lazyPage(() => import('@/features/finance/FlowPage'), ['finance'], {
            guard: holders(REPORTS_PERMISSION),
            data: ({ request }) => [
              flowQuery(
                flowFilterOf(new URL(request.url).searchParams, calendarKind(i18n.language)),
              ),
            ],
            skeleton: 'list',
          }),
        },
        // «بستن ماه و تقسیم سود»: a month's balance, open items, the split and the payouts.
        {
          path: 'close/:month',
          ...lazyPage(() => import('@/features/finance/CloseMonthPage'), ['finance'], {
            guard: holders(REPORTS_PERMISSION),
            data: async ({ params }) => {
              const { closeQuery } = await import('@/features/finance/nextApi');
              return [closeQuery(params.month ?? '')];
            },
            skeleton: 'list',
          }),
        },
        // The pages the redesign folded into others: their old addresses still open the new place.
        { path: 'received', loader: () => redirect('/finance/transactions?tab=in') },
        { path: 'outgoing', loader: () => redirect('/finance/transactions?tab=out') },
        { path: 'cash', loader: () => redirect('/finance/accounts?view=accounts#cash') },
        { path: 'templates', loader: () => redirect('/finance/settings/templates') },
        // «تنظیمات» (account menu): the main currency and rates, the rate key, the phones.
        {
          path: 'settings',
          ...lazyPage(() => import('@/features/finance/SettingsPage'), ['finance'], {
            guard: holders(FINANCE_PERMISSIONS),
            data: () => [
              settingsQuery,
              holds(ACCOUNTS_PERMISSIONS) && devicesQuery,
              holds(ACCOUNTS_PERMISSIONS) && accountsQuery,
            ],
            skeleton: 'list',
          }),
        },
        // Writers' rates moved to HR («حقوق و پاداش» → «نویسنده‌ها», key `manage_pay`).
        { path: 'settings/writers', loader: () => redirect(hrPath('settings/writers')) },
        {
          path: 'settings/partners',
          ...lazyPage(() => import('@/features/finance/PartnersPage'), ['finance'], {
            guard: holders([REPORTS_PERMISSION, CLOSE_PERMISSION]),
            data: async () => {
              const { partnersQuery } = await import('@/features/finance/nextApi');
              return [partnersQuery];
            },
            skeleton: 'list',
          }),
        },
        {
          path: 'settings/templates',
          ...lazyPage(() => import('@/features/finance/SmsTemplatesPage'), ['finance'], {
            guard: holders(ALL_ACCOUNTS_PERMISSION),
            data: () => [
              templatesQuery,
              presetsQuery,
              accountsQuery,
              holds(BANK_SMS_PERMISSION) && unreadSmsQuery,
            ],
            skeleton: 'list',
          }),
        },
      ],
    },
  ],
};
