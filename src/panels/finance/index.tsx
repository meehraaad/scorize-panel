import { redirect } from 'react-router';
import {
  ACCOUNTS_PERMISSIONS,
  ALL_ACCOUNTS_PERMISSION,
  BANK_SMS_PERMISSION,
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
    id: 'receipts',
    to: '',
    label: 'panels.finance.nav.receipts',
    tab: 'panels.finance.tabs.receipts',
    icon: 'fileCheck',
    permission: REVIEW_PERMISSION,
  },
  {
    id: 'received',
    to: 'received',
    label: 'panels.finance.nav.received',
    tab: 'panels.finance.tabs.received',
    icon: 'chart',
    permission: REPORTS_PERMISSION,
  },
  {
    id: 'outgoing',
    to: 'outgoing',
    label: 'panels.finance.nav.outgoing',
    tab: 'panels.finance.tabs.outgoing',
    icon: 'upload',
    permission: EXPENSES_PERMISSIONS,
  },
  {
    id: 'flow',
    to: 'flow',
    label: 'panels.finance.nav.flow',
    tab: 'panels.finance.tabs.flow',
    icon: 'retry',
    permission: REPORTS_PERMISSION,
  },
  {
    id: 'cash',
    to: 'cash',
    label: 'panels.finance.nav.cash',
    tab: 'panels.finance.tabs.cash',
    icon: 'cash',
    permission: ACCOUNTS_PERMISSIONS,
  },
  {
    id: 'accounts',
    to: 'accounts',
    label: 'panels.finance.nav.accounts',
    tab: 'panels.finance.tabs.accounts',
    icon: 'card',
    permission: ACCOUNTS_PERMISSIONS,
  },
  {
    id: 'templates',
    to: 'templates',
    label: 'panels.finance.nav.templates',
    icon: 'chat',
    permission: ALL_ACCOUNTS_PERMISSION,
  },
] as const satisfies readonly NavItem[];

/**
 * The pages check their key too: the role only opens the panel. Someone without this page's key
 * goes to the first finance page they may open.
 */
const holders = (permission: string | readonly string[]) => async () => {
  const me = await queryClient.query({ ...sessionQuery, staleTime: 'static' });
  if (!me) return redirect(START_PATH);
  if (hasAnyPermission(me, permission)) return null;
  const first = NAVIGATION.find((item) => hasAnyPermission(me, item.permission));
  return redirect(first ? `/finance${first.to ? `/${first.to}` : ''}` : START_PATH);
};

/**
 * Finance (design: "Scorize finance · phase 1" canvas): the money that comes in. Reviewers decide
 * on card-transfer receipts and the bank deposits the office phones forward (never on their own
 * sale or upload); the received list proves each payment; the accounts page keeps where money may
 * be paid to, the auto-settle switch and the phones; the template builder teaches the server a
 * bank's SMS; «خروجی‌ها» asks what each withdrawal was for and books expenses with no SMS (phase 2,
 * part 5); «گردش و مغایرت» sums each account's money in and out and checks the bank's balances (part 6);
 * «صندوق‌ها» shows who holds the cash and each handover, which waits for its receiver (part 7). Django: `api/finance/v1/`. Every page is its own lazy chunk.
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
  // Each route lists what its page shows first (docs/performance.md, "Page data").
  routes: [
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
    {
      path: 'flow',
      ...lazyPage(() => import('@/features/finance/FlowPage'), ['finance'], {
        guard: holders(REPORTS_PERMISSION),
        data: ({ request }) => [
          flowQuery(flowFilterOf(new URL(request.url).searchParams, calendarKind(i18n.language))),
        ],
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
      path: 'accounts',
      ...lazyPage(() => import('@/features/finance/AccountsPage'), ['finance'], {
        guard: holders(ACCOUNTS_PERMISSIONS),
        // The phones card: every phone for a finance admin, a holder's own phones for a holder.
        data: () => [accountsQuery, devicesQuery],
        skeleton: 'list',
      }),
    },
    {
      path: 'templates',
      ...lazyPage(() => import('@/features/finance/SmsTemplatesPage'), ['finance'], {
        guard: holders(ALL_ACCOUNTS_PERMISSION),
        data: () => [templatesQuery, accountsQuery, holds(BANK_SMS_PERMISSION) && unreadSmsQuery],
        skeleton: 'list',
      }),
    },
  ],
};
