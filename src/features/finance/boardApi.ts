import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import {
  FINANCE_API,
  FINANCE_KEY,
  type CashData,
  type Currency,
  type Deposit,
  type Explanation,
  type Expense,
  type ExpenseCategory,
  type MoneyAccount,
  type ReceiptRow,
} from './api';

/**
 * The redesigned finance panel's pages (design: «پنل مالی · داشبورد جدید»; lang `month/`,
 * `me/waiting/`, `transactions/`, `overview/`, `accounts/<id>/ledger/`, `obligations/`,
 * `recurring/`). Every query sits under `BOARD_KEY`, so a money write refreshes them all.
 */
export const BOARD_KEY = [...FINANCE_KEY, 'board'] as const;

/** A Persian month as the API names it: `1405-09`. */
export type MonthValue = string;

/** The month before or after `value` (`1405-01` − 1 = `1404-12`). */
export function stepMonth(value: MonthValue, by: number): MonthValue {
  const [year = 0, month = 1] = value.split('-').map(Number);
  const index = year * 12 + (month - 1) + by;
  return `${String(Math.floor(index / 12))}-${String((index % 12) + 1).padStart(2, '0')}`;
}

const withMonth = (path: string, month: MonthValue | null, extra: Record<string, string> = {}) => {
  const params = new URLSearchParams(extra);
  if (month) params.set('month', month);
  for (const [key, value] of [...params.entries()]) if (!value) params.delete(key);
  const text = params.toString();
  return `${FINANCE_API}/${path}${text ? `?${text}` : ''}`;
};

// «ماه» (lang `month.py`, `finance/summary.py`).

/** Where money came from (a source) or went (an expense category, `unexplained` apart). */
export type IncomeSource =
  | 'contracts'
  | 'consultation'
  | 'writing'
  | 'packages'
  | 'events'
  | 'lottery'
  | 'campaigns'
  | 'other'
  | `income_${string}`;

export interface RealAmount {
  currency: Currency;
  amount: number;
}

export interface MonthLine {
  key: IncomeSource | ExpenseCategory;
  /** In the main currency, each payment at its own day's rate. */
  amount: number;
  count: number;
  real: RealAmount[];
  /** The same days of the month before. */
  before: number;
}

export interface MonthData {
  /** The month before this one while it isn't closed (`1405-08`): the page's banner. */
  unclosed?: MonthValue | null;
  month: MonthValue;
  first: string;
  last: string;
  until: string;
  days: number;
  month_days: number;
  main_currency: Currency;
  profit: {
    in: number;
    out: number;
    net: number;
    before: { in: number; out: number; net: number };
  };
  /** Currencies with no rate: left out of the main-currency totals (never counted as 0). */
  missing_rates: Currency[];
  currencies: { currency: Currency; in: number; out: number; net: number }[];
  income: MonthLine[];
  costs: MonthLine[];
  unexplained: { amount: number; count: number; real: RealAmount[] };
}

export const monthQuery = (month: MonthValue | null) =>
  queryOptions({
    queryKey: [...BOARD_KEY, 'month', month],
    queryFn: ({ signal }) => api<MonthData>(withMonth('month/', month), { signal }),
  });

export interface Waiting {
  receipts: number;
  withdrawals: number;
  gaps: number;
  handovers: number;
  total: number;
}

/** What finance waits for from me (the «منتظر شما» card and the menu's badge). */
export const waitingQuery = queryOptions({
  queryKey: [...BOARD_KEY, 'waiting'],
  queryFn: ({ signal }) => api<Waiting>(`${FINANCE_API}/me/waiting/`, { signal }),
  staleTime: 60_000,
});

// «تراکنش‌ها» (lang `transactions.py`).

export type TransactionTab = 'all' | 'in' | 'out' | 'waiting';
export const TRANSACTION_TABS: readonly TransactionTab[] = ['all', 'in', 'out', 'waiting'];
export type TransactionKind =
  'payment' | 'receipt' | 'income' | 'expense' | 'withdrawal' | 'deposit';
export type TransactionStatus =
  | 'waiting_me'
  | 'waiting_other'
  | 'confirmed'
  | 'auto'
  | 'online'
  | 'unexplained'
  | 'booked'
  | 'moved';

/** The `outgoing/` row an expense or withdrawal carries, to explain or open it in place. */
export interface OutgoingDetail {
  key: string;
  state: 'open' | 'explained' | 'manual';
  ask: Explanation | null;
  expense: (Expense & { may_change: boolean }) | null;
}

export interface Transaction {
  key: string;
  kind: TransactionKind;
  id: number;
  at: string | null;
  direction: 'in' | 'out';
  amount: number;
  currency: Currency;
  account: MoneyAccount;
  holder: string | null;
  title: string;
  party: string;
  status: TransactionStatus;
  has_file: boolean;
  receipt: ReceiptRow | null;
  /** A bank deposit nothing settled: its holder links it to an invoice or puts it aside. */
  deposit: Deposit | null;
  outgoing: OutgoingDetail | null;
  /** A withdrawal: the manual expense it may be. */
  suggestion?: string | null;
  category?: string;
}

/** The days a list covers (both included, never past today): a Persian month or a custom range. */
export interface Period {
  kind: 'month' | 'range';
  /** `YYYY-MM-DD`. */
  from: string;
  to: string;
  month: MonthValue | null;
}

/** The cash in the rows of the period, account and search asked for (every page and tab), in the
 * main currency at each day's rate. Only for those who read the reports. */
export interface TransactionsSummary {
  main_currency: Currency;
  in: { amount: number; count: number };
  out: { amount: number; count: number };
  net: number;
  currencies: { currency: Currency; in: number; out: number; net: number }[];
  /** Currencies left out of the main-currency sums for want of a rate (never counted as 0). */
  missing_rates: Currency[];
  /** Listed, not counted: receipts in review and bank deposits nothing settled. */
  pending: { count: number; receipts: number; deposits: number };
}

export interface TransactionsData {
  count: number;
  page_size: number;
  results: Transaction[];
  counts: Record<TransactionTab, number>;
  month: MonthValue;
  period: Period;
  /** Absent on «منتظر» and without the reports key. */
  summary?: TransactionsSummary;
  /** The account filter's choices: the active accounts by name. */
  accounts: MoneyAccount[];
}

export interface TransactionFilter {
  tab: TransactionTab;
  month: MonthValue | null;
  /** A custom range (`YYYY-MM-DD`, both days): both set, or both ''. It wins over `month`. */
  from: string;
  to: string;
  account: string;
  q: string;
  page: number;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function transactionFilterOf(params: URLSearchParams): TransactionFilter {
  const tab = params.get('tab');
  return {
    tab: TRANSACTION_TABS.includes(tab as TransactionTab) ? (tab as TransactionTab) : 'all',
    ...(() => {
      const from = params.get('from') ?? '';
      const to = params.get('to') ?? '';
      return DAY.test(from) && DAY.test(to)
        ? { month: null, from, to }
        : { month: params.get('month'), from: '', to: '' };
    })(),
    account: params.get('account') ?? '',
    q: params.get('q') ?? '',
    page: Math.max(1, Number(params.get('page')) || 1),
  };
}

export const transactionsQuery = (filter: TransactionFilter) =>
  queryOptions({
    queryKey: [...BOARD_KEY, 'transactions', filter],
    queryFn: ({ signal }) =>
      api<TransactionsData>(
        withMonth('transactions/', filter.month, {
          tab: filter.tab === 'all' ? '' : filter.tab,
          from: filter.from,
          to: filter.to,
          account: filter.account,
          q: filter.q,
          page: filter.page > 1 ? String(filter.page) : '',
        }),
        { signal },
      ),
  });

// «دارایی‌ها › حساب‌ها و صندوق‌ها» (lang `overview.py`).

export type AccountCheck = 'ok' | 'gap' | 'no_sms' | 'no_balance';

export interface OverviewAccount {
  account: MoneyAccount;
  holder: { id: number; name: string } | null;
  /** Ours (the ledger's), in the account's currency. */
  balance: number;
  in_main: number | null;
  /** The balance in tomans at today's rate; null for a toman account or without a rate. */
  in_toman?: number | null;
  in: number;
  out: number;
  check: AccountCheck;
  /** The bank's balance less ours, when it disagrees. */
  difference: number | null;
  gap: number | null;
  last_sms_at: string | null;
  phones: number;
  sellable: boolean;
  auto_settle: boolean;
  auto_settle_max: number;
  is_default: boolean;
  open_asks: number;
  /** Our balance at the end of each day of this month up to today, oldest first (the card's line). */
  trend?: number[];
}

export interface OverviewData {
  main_currency: Currency;
  total: number;
  /** `total` in tomans at today's rate; null when the main currency is the toman. */
  total_toman?: number | null;
  missing_rates: Currency[];
  month: MonthValue;
  accounts: OverviewAccount[];
  cash: Omit<CashData, 'currencies'> & {
    currencies: (CashData['currencies'][number] & {
      in_main: number | null;
      in_toman?: number | null;
    })[];
  };
}

export const overviewQuery = queryOptions({
  queryKey: [...BOARD_KEY, 'overview'],
  queryFn: ({ signal }) => api<OverviewData>(`${FINANCE_API}/overview/`, { signal }),
});

// «یک حساب» (lang `ledger.py`).

export interface LedgerRow {
  kind: 'payment' | 'income' | 'expense';
  id: number;
  at: string;
  direction: 'in' | 'out';
  amount: number;
  title: string;
  source: 'online' | 'card' | 'auto' | 'sms' | 'manual' | 'transfer';
  /** The account's balance right after this row. */
  balance: number;
}

export interface LedgerData {
  count: number;
  page_size: number;
  results: LedgerRow[];
  account: MoneyAccount;
  balance: number;
}

export const ledgerQuery = (id: number, page = 1) =>
  queryOptions({
    queryKey: [...BOARD_KEY, 'ledger', id, page],
    queryFn: ({ signal }) =>
      api<LedgerData>(
        `${FINANCE_API}/accounts/${String(id)}/ledger/${page > 1 ? `?page=${String(page)}` : ''}`,
        { signal },
      ),
  });

// «دریافتنی و پرداختنی» (lang `obligations.py`, `finance/obligations.py`).

export interface Receivable {
  id: number;
  name: string;
  title: string;
  contract: number;
  applicant: number;
  due: string;
  /** Due before this month and still unpaid. */
  carried: boolean;
  amount: number;
  currency: Currency;
  state: 'received' | 'late' | 'due';
  days: number;
}

export interface RecurringState {
  period?: string;
  id: number;
  title: string;
  category: ExpenseCategory;
  amount: number;
  currency: Currency;
  day: number;
  due: string;
  state: 'paid' | 'late' | 'due';
  days: number;
  wallet: number | null;
  is_active: boolean;
  expense: { id: number; amount: number; at: string } | null;
}

export interface Payroll {
  id: number;
  state: 'draft' | 'final';
  people: number;
  base: number;
  kpi: number;
  addition: number;
  net: number;
}

/** A writer's pay for the orders they delivered in the month (tomans), paid once a month. */
export interface WriterPayout {
  period?: string;
  writer: { id: number; name: string };
  orders: number;
  amount: number;
  kinds: { kind: string; orders: number; amount: number }[];
  /** Kinds with no rate: left out of `amount`, never counted as 0. */
  missing: string[];
  currency: Currency;
  state: 'paid' | 'late' | 'due';
  days: number;
  expense: { id: number; amount: number; at: string } | null;
}

export interface ObligationsData {
  month: MonthValue;
  first: string;
  last: string;
  current: boolean;
  main_currency: Currency;
  receivables: Receivable[];
  payroll: Payroll | null;
  recurring: RecurringState[];
  writers: WriterPayout[];
  totals: {
    receivables: { received: number; late: number; coming: number };
    payables: { paid: number; left: number };
  };
  forecast: {
    today: number;
    coming: number;
    going: number;
    end: number;
    if_late_stay: number;
  } | null;
  missing_rates: Currency[];
}

export const obligationsQuery = (month: MonthValue | null) =>
  queryOptions({
    queryKey: [...BOARD_KEY, 'obligations', month],
    queryFn: ({ signal }) => api<ObligationsData>(withMonth('obligations/', month), { signal }),
  });

export interface RecurringPayment {
  id: number;
  title: string;
  category: ExpenseCategory;
  amount: number;
  currency: Currency;
  day: number;
  wallet: number | null;
  is_active: boolean;
}
