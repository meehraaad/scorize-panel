import { redirect } from 'react-router';
import {
  ACCOUNTS_PERMISSIONS,
  ALL_ACCOUNTS_PERMISSION,
  BANK_SMS_PERMISSION,
  FINANCE_PERMISSIONS,
  EXPENSES_PERMISSIONS,
  REPORTS_PERMISSION,
  REVIEW_PERMISSION,
  accountsQuery,
  cashQuery,
  handoversQuery,
  devicesQuery,
  expenseAccountsQuery,
  flowFilterOf,
  flowQuery,
  outgoingFilterOf,
  outgoingQuery,
  reviewQueriesOf,
  receivedFilterOf,
  receivedQuery,
  templatesQuery,
  unreadSmsQuery,
} from '@/features/finance/api';
import { ASSET_KEYS, FINANCE_PAGES, TRANSACTION_KEYS, hrefOf } from '@/features/finance/pages';
import { settingsQuery } from '@/features/finance/settingsApi';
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

const NAVIGATION = [
  {
    id: 'transactions',
    to: '',
    label: 'panels.finance.nav.transactions',
    tab: 'panels.finance.nav.transactions',
    icon: 'retry',
    permission: TRANSACTION_KEYS,
  },
  {
    id: 'assets',
    to: 'accounts',
    label: 'panels.finance.nav.assets',
    tab: 'panels.finance.nav.assets',
    icon: 'card',
    permission: ASSET_KEYS,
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
 * Finance (design: the "پنل مالی · داشبورد جدید" canvas; earlier pages: "Scorize finance · phase 1"):
 * «تراکنش‌ها» gathers the receipts to decide (never on one's own sale or upload), the money received
 * with its proof and the money out («خروجی‌ها», what each withdrawal was for); «دارایی‌ها» the
 * accounts (where money may be paid to, the auto-settle switch and the phones), the cash boxes and
 * their handovers, and each account's flow against the bank's balances; «تنظیمات», from the account
 * menu, the main currency and rates and the bank-SMS templates. Django: `api/finance/v1/`. Every
 * page is its own lazy chunk.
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
  // Each route lists what its page shows first (docs/performance.md, "Page data").
  routes: [
    // The tabs of each menu item (`features/finance/pages.ts`) over their pages.
    {
      ...lazyPage(() => import('@/features/finance/FinanceLayout'), ['finance']),
      children: [
        // «تراکنش‌ها»: one tab per page until phase 3 makes them one list.
        {
          index: true,
          ...lazyPage(() => import('@/features/finance/ReceiptsPage'), ['finance'], {
            guard: holders(REVIEW_PERMISSION),
            data: ({ request }) => {
              const seesExpenses = holds(EXPENSES_PERMISSIONS);
              const view = reviewQueriesOf(new URL(request.url).searchParams, seesExpenses);
              return [
                view.receipts,
                view.deposits,
                view.expenses,
                view.tab === 'expenses' && expenseAccountsQuery,
              ];
            },
            skeleton: 'list',
          }),
        },
        {
          path: 'received',
          ...lazyPage(() => import('@/features/finance/ReceivedPage'), ['finance'], {
            guard: holders(REPORTS_PERMISSION),
            // The account filter lists the accounts for those who may see them.
            data: ({ request }) => [
              holds(ACCOUNTS_PERMISSIONS) && accountsQuery,
              receivedQuery(
                receivedFilterOf(new URL(request.url).searchParams, calendarKind(i18n.language)),
              ),
            ],
            skeleton: 'list',
          }),
        },
        {
          path: 'outgoing',
          ...lazyPage(() => import('@/features/finance/OutgoingPage'), ['finance'], {
            guard: holders(EXPENSES_PERMISSIONS),
            data: ({ request }) => [
              expenseAccountsQuery,
              outgoingQuery(
                outgoingFilterOf(new URL(request.url).searchParams, calendarKind(i18n.language)),
              ),
            ],
            skeleton: 'list',
          }),
        },
        // «دارایی‌ها»: the accounts, the cash boxes and the flow.
        {
          path: 'accounts',
          ...lazyPage(() => import('@/features/finance/AccountsPage'), ['finance'], {
            guard: holders(ACCOUNTS_PERMISSIONS),
            // The phones card: every phone for a finance admin, a holder's own phones for a holder.
            data: () => [accountsQuery, devicesQuery],
            skeleton: 'list',
          }),
        },
        {
          path: 'cash',
          ...lazyPage(() => import('@/features/finance/CashPage'), ['finance'], {
            guard: holders(ACCOUNTS_PERMISSIONS),
            data: () => [cashQuery, handoversQuery({ page: 1 })],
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
        // «تنظیمات» (account menu): the main currency and rates, the bank-SMS templates.
        {
          path: 'settings',
          ...lazyPage(() => import('@/features/finance/SettingsPage'), ['finance'], {
            guard: holders(FINANCE_PERMISSIONS),
            data: () => [settingsQuery],
            skeleton: 'list',
          }),
        },
        {
          path: 'settings/templates',
          ...lazyPage(() => import('@/features/finance/SmsTemplatesPage'), ['finance'], {
            guard: holders(ALL_ACCOUNTS_PERMISSION),
            data: () => [
              templatesQuery,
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
