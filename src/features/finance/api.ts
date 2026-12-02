import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { monthRange, toValue, type CalendarKind } from '@/lib/calendar';

/**
 * The finance panel (lang `api/finance/v1/`, finance phase 1 «ورودی‌ها»): card-transfer receipts and
 * bank deposits waiting for a decision, the money received, the receiving accounts with the phones
 * that forward bank SMS, and the bank-SMS templates. Each part has its own key; the API checks
 * every request and never lets anyone decide on their own sale, upload or payment.
 */
/** finance.can_review_payment_receipt: the receipt queue and the deposits. */
export const REVIEW_PERMISSION = 'can_review_payment_receipt';
/** finance.can_generate_payment_reports: the received list. */
export const REPORTS_PERMISSION = 'can_generate_payment_reports';
/** finance.can_manage_all_wallet: every account, the auto-settle switch, phones and templates. */
export const ALL_ACCOUNTS_PERMISSION = 'can_manage_all_wallet';
/** finance.can_manage_wallet: the accounts the person manages (read and edit only). */
export const OWN_ACCOUNTS_PERMISSION = 'can_manage_wallet';
export const ACCOUNTS_PERMISSIONS = [ALL_ACCOUNTS_PERMISSION, OWN_ACCOUNTS_PERMISSION] as const;
/** Reading a bank SMS's text (lang `sms/<id>/`, each read logged). */
export const BANK_SMS_PERMISSION = 'can_view_bank_sms';
/** finance.can_manage_all_expense: every expense, booked on any account (and withdrawals with no holder). */
export const ALL_EXPENSES_PERMISSION = 'can_manage_all_expense';
/** finance.can_manage_expense: expenses on the accounts the person holds. */
export const OWN_EXPENSES_PERMISSION = 'can_manage_expense';
/** finance.view_expense: reads every expense. */
export const VIEW_EXPENSES_PERMISSION = 'view_expense';
export const EXPENSES_PERMISSIONS = [
  ALL_EXPENSES_PERMISSION,
  OWN_EXPENSES_PERMISSION,
  VIEW_EXPENSES_PERMISSION,
] as const;
export const FINANCE_PERMISSIONS = [
  REVIEW_PERMISSION,
  REPORTS_PERMISSION,
  ...ACCOUNTS_PERMISSIONS,
  ...EXPENSES_PERMISSIONS,
] as const;

export const FINANCE_API = '/finance/v1';
export const FINANCE_KEY = ['finance'] as const;
export const ACCOUNTS_KEY = [...FINANCE_KEY, 'accounts'] as const;
export const DEVICES_KEY = [...FINANCE_KEY, 'devices'] as const;
export const TEMPLATES_KEY = [...FINANCE_KEY, 'templates'] as const;

export type Currency = 'eur' | 'usd' | 'cad' | 'pound' | 'toman';
/** Django's currency codes for `useFormat().price` (the toman is `IRT`). */
export const CURRENCY_CODE: Record<Currency, string> = {
  eur: 'EUR',
  usd: 'USD',
  cad: 'CAD',
  pound: 'GBP',
  toman: 'IRT',
};

export interface Named {
  id: number;
  name: string;
}

export interface Page<T> {
  count: number;
  page_size: number;
  results: T[];
}

/** An account without its numbers (what sellers and the lists show). */
export interface MaskedAccount {
  id: number;
  title: string;
  bank: string;
  tail: string;
}

export type AccountKind = 'account' | 'cash';

export interface Account extends MaskedAccount {
  kind: AccountKind;
  holder_name: string;
  /** Full for its managers, `****1234` otherwise. */
  card_number: string | null;
  iban: string | null;
  currency: Currency;
  is_default: boolean;
  is_active: boolean;
  sellable: boolean;
  auto_settle: boolean;
  /** Tomans; 0: nothing settles by itself. */
  auto_settle_max: number;
  sms_senders: string[];
  manager: Named;
  description: string;
}

export interface AccountsData {
  results: Account[];
  /** May add accounts and change every setting. */
  manages_all: boolean;
}

export interface AccountChange {
  id: number;
  field: string;
  old: string;
  new: string;
  at: string;
  by: string | null;
}

export interface Device {
  id: number;
  name: string;
  /** The token's last 4 characters. */
  hint: string;
  wallets: MaskedAccount[];
  is_active: boolean;
  created_at: string;
  created_by: string;
  last_seen_at: string | null;
  revoked_at: string | null;
  /** Messages no template or account could read (none are kept). */
  unread_count: number;
  last_unread_at: string | null;
}

/** A one-time code for the Shortcut (lang `devices/pairings/`): shown only in this answer. */
export interface Pairing {
  /** 8 digits. */
  code: string;
  expires_at: string;
  /** The phone re-paired, or null for a new one. */
  device: number | null;
  wallets: MaskedAccount[];
}

export interface NewDevice extends Device {
  /** Shown only in this answer. */
  token: string;
}

export type ReceivedMethod = 'online' | 'card' | 'unknown';

export interface Proof {
  kind: 'gateway' | 'receipt' | 'deposit' | 'legacy';
  ref?: string;
  by?: string | null;
  at?: string;
  deposit?: number;
  occurred_at?: string | null;
}

/** What a payment paid for: a finance type (lang `FinanceType`, lower case), or a contract instalment. */
export type Item =
  | 'general'
  | 'consultation_reservation'
  | 'writing'
  | 'lottery'
  | 'campaign'
  | 'product'
  | 'service'
  | 'event'
  | 'instalment';

export interface ReceivedRow {
  id: number;
  items: Item[];
  customer: Named | null;
  amount: number;
  currency: Currency;
  received_at: string | null;
  /** True: proven by a bank deposit; false: the payment date. */
  received_known: boolean;
  payment_date: string | null;
  method: ReceivedMethod;
  account: MaskedAccount;
  proof: Proof;
  receipt_url: string | null;
}

/** One paid payment opened from «دریافت‌ها» (`received/<id>/`). */
export interface ReceivedDetail extends ReceivedRow {
  seller: string | null;
  /** The receiving account's holder. */
  holder: string | null;
  note: string;
  lines: {
    title: string;
    type: string;
    amount: number;
    before_discount: number | null;
    discount_code: string | null;
    credit: number;
  }[];
  deposit: { id: number; occurred_at: string | null; received_at: string; device: string } | null;
  history: Decision[];
}

export interface ReceivedData extends Page<ReceivedRow> {
  totals: { currency: Currency; amount: number; count: number }[];
}

export interface ReceivedFilter {
  from?: string | undefined;
  to?: string | undefined;
  currency?: Currency | undefined;
  method?: ReceivedMethod | undefined;
  account?: number | undefined;
  page?: number | undefined;
}

export type MatchState = 'one' | 'none' | 'several';
export type DecisionAction = 'confirm' | 'decline' | 'auto_confirm' | 'reopen';

export interface Decision {
  action: DecisionAction;
  /** null: the system (a bank deposit). */
  by: string | null;
  at: string;
  reason: string;
}

export interface ReceiptRow {
  id: number;
  items: Item[];
  /** The bought items' names. */
  title: string;
  seller: string | null;
  uploaded_by: { kind: 'customer' | 'staff'; name: string } | null;
  /** waiting: no receipt yet, a bank deposit fits it. */
  status: 'receipt' | 'waiting';
  customer: Named | null;
  amount: number;
  account: MaskedAccount | null;
  /** The account's holder: the one who decides. */
  holder: string | null;
  /** The money goes to an account I hold. */
  mine: boolean;
  created_at: string;
  uploaded_at: string | null;
  receipt_url: string | null;
  match: {
    state: MatchState;
    /** Empty on another holder's receipt unless I see every account: only `state` shows. */
    deposits: number[];
    /** The same deposits, newest first, with what the reviewer compares (not only page 1's). */
    rows: MatchingDeposit[];
  };
  history: Decision[];
  /** Only the holder of the account the money went to, never on their own sale or payment. */
  can_decide: boolean;
}

/** «همه» or «حساب‌های من» on the review page's lists. */
export type Scope = 'all' | 'mine';

export interface ReviewFilter {
  page?: number;
  scope?: 'mine';
  account?: number;
}

export interface ReceiptsData extends Page<ReceiptRow> {
  /** Of these (account filter applied), those to my accounts. */
  mine_count: number;
  /** The active bank accounts to filter by, mine first. */
  accounts: (MaskedAccount & { mine: boolean })[];
}

export type ReviewTab = 'receipts' | 'deposits' | 'expenses';

/**
 * What the review page shows for its address (`?tab=&page=&scope=mine&account=`): the open tab
 * («فاکتورهای هزینه» only with an expense key) and each list's query. The route loads the same.
 */
export const reviewQueriesOf = (params: URLSearchParams, seesExpenses: boolean) => {
  const asked = params.get('tab');
  const tab: ReviewTab =
    asked === 'deposits'
      ? 'deposits'
      : asked === 'expenses' && seesExpenses
        ? 'expenses'
        : 'receipts';
  const paged = reviewFilterOf(params);
  const { page = 1, ...filter } = paged;
  return {
    tab,
    page,
    filter,
    paged,
    receipts: receiptsQuery(tab === 'receipts' ? paged : filter),
    deposits: depositsQuery(tab === 'deposits' ? page : 1),
    expenses: tab === 'expenses' ? expenseInvoicesQuery(paged) : null,
  };
};

/** The review page's filter from its address (`?page=&scope=mine&account=`). */
export const reviewFilterOf = (params: URLSearchParams): ReviewFilter => {
  const page = Number(params.get('page')) || 1;
  const account = Number(params.get('account')) || undefined;
  return {
    ...(page > 1 && { page }),
    ...(params.get('scope') === 'mine' && { scope: 'mine' as const }),
    ...(account && { account }),
  };
};

/** A bank deposit that fits a receipt row, as Django sends it with the row. */
export interface MatchingDeposit {
  id: number;
  /** Tomans. */
  amount: number;
  account: MaskedAccount;
  occurred_at: string | null;
  received_at: string;
  device: string;
}

export type DepositState = 'one' | 'none' | 'several' | 'late' | 'dismissed' | 'used';
export type SmsUnit = 'rial' | 'toman';

export interface SuggestedPayment {
  id: number;
  amount: number;
  created_at: string;
  status: string;
  customer: Named | null;
}

export interface Deposit {
  id: number;
  account: MaskedAccount;
  /** Tomans. */
  amount: number;
  raw_amount: number;
  raw_unit: SmsUnit;
  card_tail: string;
  /** The bank's time; null: the message had none. */
  occurred_at: string | null;
  received_at: string;
  state: DepositState;
  device: string;
  template: string | null;
  payment: number | null;
  handled_by: string | null;
  handled_at: string | null;
  dismiss_reason: string;
  /** The account's balance after it, as the bank wrote it (tomans); null: none in the message. */
  balance?: number | null;
  /** The transfer's reference, when the message had one. */
  reference?: string;
  suggestions: SuggestedPayment[];
  /** Its account is mine: only its holder links it or puts it aside. */
  mine: boolean;
  holder: string | null;
}

/** `keyword` is the older money-in word (read as `keyword_in`); a template has one direction word. */
export type PartKind =
  | 'fixed'
  | 'keyword'
  | 'keyword_in'
  | 'keyword_out'
  | 'amount'
  | 'card'
  | 'date'
  | 'time'
  | 'datetime'
  | 'balance'
  | 'reference'
  | 'ignore';
export type PartShape = 'ymd' | 'md' | 'token' | 'line';

export interface SmsPart {
  kind: PartKind;
  text?: string;
  shape?: PartShape;
}

export type TemplateStatus = 'draft' | 'active' | 'archived';

export interface SmsTemplate {
  id: number;
  family: string;
  version: number;
  name: string;
  /** A built-in bank's key; empty for the team's own. */
  preset: string;
  senders: string[];
  unit: SmsUnit;
  parts: SmsPart[];
  samples: string[];
  status: TemplateStatus;
  created_by: string | null;
  created_at: string;
  activated_by: string | null;
  activated_at: string | null;
  archived_by: string | null;
  archived_at: string | null;
  matched_count: number;
  last_matched_at: string | null;
}

export type TokenKind = 'num' | 'word' | 'punct' | 'nl';
export type ValueKind = 'amount' | 'card' | 'date' | 'time' | 'datetime' | 'balance' | 'reference';

export interface SmsToken {
  kind: TokenKind;
  text: string;
  /** The value kinds this token could be. */
  fits: ValueKind[];
}

export interface SmsReading {
  /** Tomans. */
  amount: number;
  raw_amount: number;
  unit: SmsUnit;
  card_tail: string;
  occurred_at: string | null;
  /** Older answers lack these three (lang finance phase 2, part 4). */
  direction?: 'in' | 'out';
  /** Tomans; null: the template reads no balance. */
  balance?: number | null;
  reference?: string;
}

export interface DryRun {
  /** Why the parts don't compile. */
  error: string | null;
  results: { reading: SmsReading | null; clashes: number[] }[];
}

const searchOf = (values: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (value !== undefined && value !== '') params.set(key, String(value));
  const text = params.toString();
  return text ? `?${text}` : '';
};

export const receiptsQuery = (filter: ReviewFilter = {}) =>
  queryOptions({
    queryKey: [...FINANCE_KEY, 'receipts', filter],
    queryFn: ({ signal }) =>
      api<ReceiptsData>(`${FINANCE_API}/receipts/${searchOf({ ...filter })}`, { signal }),
  });

/** «فاکتورهای هزینه»: the expenses with an invoice file that I may see, newest first. */
export const expenseInvoicesQuery = (filter: ReviewFilter = {}) =>
  queryOptions({
    queryKey: [...FINANCE_KEY, 'expense-invoices', filter],
    queryFn: ({ signal }) =>
      api<Page<Expense & { may_change: boolean }> & { mine_count: number }>(
        `${FINANCE_API}/expenses/${searchOf({ ...filter, file: 1 })}`,
        { signal },
      ),
  });

export const depositsQuery = (page = 1) =>
  queryOptions({
    queryKey: [...FINANCE_KEY, 'deposits', page],
    queryFn: ({ signal }) =>
      api<Page<Deposit>>(
        `${FINANCE_API}/deposits/${searchOf({ page: page > 1 ? page : undefined })}`,
        {
          signal,
        },
      ),
  });

export const receivedQuery = (filter: ReceivedFilter) =>
  queryOptions({
    queryKey: [...FINANCE_KEY, 'received', filter],
    queryFn: ({ signal }) =>
      api<ReceivedData>(`${FINANCE_API}/received/${searchOf({ ...filter })}`, { signal }),
  });

export const receivedDetailQuery = (id: number) =>
  queryOptions({
    queryKey: [...FINANCE_KEY, 'received', 'detail', id],
    // A paid payment doesn't change: no refetch on every focus.
    staleTime: 5 * 60_000,
    queryFn: ({ signal }) =>
      api<ReceivedDetail>(`${FINANCE_API}/received/${String(id)}/`, { signal }),
  });

// Accounts and templates change only through this panel, whose writes refresh them: not on every focus.
const SETTINGS_STALE = 5 * 60_000;

export const accountsQuery = queryOptions({
  queryKey: ACCOUNTS_KEY,
  staleTime: SETTINGS_STALE,
  queryFn: ({ signal }) => api<AccountsData>(`${FINANCE_API}/accounts/`, { signal }),
});

export const accountChangesQuery = (id: number) =>
  queryOptions({
    queryKey: [...FINANCE_KEY, 'accounts', id, 'changes'],
    queryFn: ({ signal }) =>
      api<AccountChange[]>(`${FINANCE_API}/accounts/${String(id)}/changes/`, { signal }),
  });

export const devicesQuery = queryOptions({
  queryKey: DEVICES_KEY,
  queryFn: ({ signal }) => api<Device[]>(`${FINANCE_API}/devices/`, { signal }),
});

/** One forwarded bank SMS (lang `BankSms`): never its text in a list. */
export interface BankSms {
  id: number;
  outcome: 'read' | 'unread' | 'duplicate';
  received_at: string;
  device: string;
  account: MaskedAccount | null;
  template: string | null;
  deposit: number | null;
  /** False once cleared (after a year) and for a duplicate. */
  has_text: boolean;
  text_cleared_at: string | null;
}

export interface BankSmsText extends BankSms {
  text: string | null;
}

export const unreadSmsQuery = queryOptions({
  queryKey: [...FINANCE_KEY, 'sms', 'unread'],
  queryFn: ({ signal }) =>
    api<{ count: number; page_size: number; results: BankSms[] }>(
      `${FINANCE_API}/sms/?outcome=unread`,
      { signal },
    ),
});

export const templatesQuery = queryOptions({
  queryKey: TEMPLATES_KEY,
  staleTime: SETTINGS_STALE,
  queryFn: ({ signal }) => api<SmsTemplate[]>(`${FINANCE_API}/sms-templates/`, { signal }),
});

export type ReceivedPeriod = 'today' | 'month' | 'last' | 'range';
export const RECEIVED_PERIODS: readonly ReceivedPeriod[] = ['today', 'month', 'last', 'range'];

/**
 * The received list's filter, read from the page address (so the route's page data reads the same):
 * `period` today, this month (the default), last month (calendar months: Jalali in Persian) or a
 * `range` with its own `from` and `to`.
 */
export function receivedFilterOf(params: URLSearchParams, kind: CalendarKind): ReceivedFilter {
  const currency = params.get('currency');
  const method = params.get('method');
  const account = Number(params.get('account'));
  const page = Number(params.get('page'));
  const period = periodOf(params);
  const today = toValue(new Date(), false);
  const days =
    period === 'today'
      ? { from: today, to: today }
      : period === 'range'
        ? { from: params.get('from') ?? undefined, to: params.get('to') ?? undefined }
        : monthRange(kind, period === 'last' ? -1 : 0);
  return {
    from: days.from,
    to: days.to,
    currency: currency && currency in CURRENCY_CODE ? (currency as Currency) : undefined,
    method: method === 'online' || method === 'card' || method === 'unknown' ? method : undefined,
    account: Number.isInteger(account) && account > 0 ? account : undefined,
    page: Number.isInteger(page) && page > 1 ? page : undefined,
  };
}

export function periodOf(params: URLSearchParams): ReceivedPeriod {
  const value = params.get('period');
  return RECEIVED_PERIODS.find((period) => period === value) ?? 'month';
}

// Money out (lang `outgoing.py`, `expenses.py`, finance phase 2 part 5).

/** `Expense.Category` by name (the lists the forms show: `./categories`). */
export type ExpenseCategory =
  | 'rent'
  | 'cash'
  | 'marketing'
  | 'other'
  | 'refund'
  | 'writing_staff'
  | 'office'
  | 'exchange'
  | 'salary'
  | 'bank_fee'
  | 'internal_transfer'
  | 'insurance_premium'
  | 'tax'
  | 'mortgage'
  | 'technical'
  | 'shareholder_interest'
  | 'ceo_salary';

export type MoneyAccount = MaskedAccount & { currency: Currency };

/** The manual expense a withdrawal may be («همین هزینه است؟»). */
export interface ExpenseMatch {
  id: number;
  title: string;
  category: ExpenseCategory;
  amount: number;
  at: string;
  by: Named | null;
}

/** A withdrawal waiting for its holder's answer. */
export interface Explanation {
  id: number;
  amount: number;
  currency: Currency;
  account: MoneyAccount;
  occurred_at: string | null;
  received_at: string;
  /** Null: no one holds the account, finance answers. */
  holder: Named | null;
  match: ExpenseMatch | null;
}

export interface Expense {
  id: number;
  title: string;
  category: ExpenseCategory;
  amount: number;
  currency: Currency;
  account: MoneyAccount;
  at: string | null;
  note: string;
  by: Named | null;
  /** The withdrawal SMS it explains; null: booked by hand. */
  withdrawal: number | null;
  created_at: string;
  file: string | null;
  may_change?: boolean;
}

export type OutgoingState = 'open' | 'explained' | 'manual';

export interface OutgoingRow {
  key: string;
  state: OutgoingState;
  withdrawal: number | null;
  at: string;
  amount: number;
  currency: Currency;
  account: MoneyAccount;
  ask: Explanation | null;
  expense: (Expense & { may_change: boolean }) | null;
}

export interface OutgoingData extends Page<OutgoingRow> {
  open_count: number;
}

export interface ExpenseAccount extends MoneyAccount {
  bookable: boolean;
  active: boolean;
}

export interface ExpenseChange {
  id: number;
  action: 'created' | 'edited' | 'linked' | 'deleted';
  changes: { field: string; old: unknown; new: unknown }[];
  by: Named;
  at: string;
}

export type OutgoingTab = 'open' | 'all';
export type OutgoingSource = 'sms' | 'manual';

export interface OutgoingFilter {
  tab: OutgoingTab;
  source?: OutgoingSource | undefined;
  account?: number | undefined;
  currency?: Currency | undefined;
  from?: string | undefined;
  to?: string | undefined;
  page?: number | undefined;
}

/**
 * «خروجی‌ها»'s filter, read from the page address: the «نیاز به توضیح» tab first, any time unless a
 * period is picked (the periods of «دریافت‌ها»).
 */
export function outgoingFilterOf(params: URLSearchParams, kind: CalendarKind): OutgoingFilter {
  const source = params.get('source');
  const currency = params.get('currency');
  const account = Number(params.get('account'));
  const page = Number(params.get('page'));
  const period = params.get('period');
  const today = toValue(new Date(), false);
  const days =
    period === 'today'
      ? { from: today, to: today }
      : period === 'month' || period === 'last'
        ? monthRange(kind, period === 'last' ? -1 : 0)
        : period === 'range'
          ? { from: params.get('from') ?? undefined, to: params.get('to') ?? undefined }
          : { from: undefined, to: undefined };
  return {
    tab: params.get('tab') === 'all' ? 'all' : 'open',
    source: source === 'sms' || source === 'manual' ? source : undefined,
    currency: currency && currency in CURRENCY_CODE ? (currency as Currency) : undefined,
    account: Number.isInteger(account) && account > 0 ? account : undefined,
    from: days.from,
    to: days.to,
    page: Number.isInteger(page) && page > 1 ? page : undefined,
  };
}

export type OutgoingPeriod = 'any' | 'today' | 'month' | 'last' | 'range';
export const OUTGOING_PERIODS: readonly OutgoingPeriod[] = [
  'any',
  'today',
  'month',
  'last',
  'range',
];

export function outgoingPeriodOf(params: URLSearchParams): OutgoingPeriod {
  const value = params.get('period');
  return OUTGOING_PERIODS.find((period) => period === value) ?? 'any';
}

export const OUTGOING_KEY = [...FINANCE_KEY, 'outgoing'] as const;

export const outgoingQuery = (filter: OutgoingFilter) =>
  queryOptions({
    queryKey: [...OUTGOING_KEY, filter],
    queryFn: ({ signal }) =>
      api<OutgoingData>(`${FINANCE_API}/outgoing/${searchOf({ ...filter })}`, { signal }),
  });

export const expenseAccountsQuery = queryOptions({
  queryKey: [...FINANCE_KEY, 'expense-accounts'],
  staleTime: SETTINGS_STALE,
  queryFn: ({ signal }) =>
    api<{ results: ExpenseAccount[] }>(`${FINANCE_API}/expenses/accounts/`, { signal }),
});

export const expenseChangesQuery = (id: number) =>
  queryOptions({
    queryKey: [...OUTGOING_KEY, 'changes', id],
    queryFn: ({ signal }) =>
      api<{ results: ExpenseChange[] }>(`${FINANCE_API}/expenses/${String(id)}/changes/`, {
        signal,
      }),
  });

/** My withdrawals waiting for an answer (any active staff: a seller may hold an account). */
export const explanationsQuery = queryOptions({
  queryKey: [...OUTGOING_KEY, 'mine'],
  queryFn: ({ signal }) =>
    api<{ count: number; results: Explanation[] }>(`${FINANCE_API}/me/explanations/`, { signal }),
});

// «گردش و مغایرت» (lang `flow.py`, `finance/reconcile.py`, finance phase 2 part 6).

export type GapState = 'open' | 'resolved' | 'explained';
/** Whether an account's balance can be checked against its bank messages. */
export type FlowCheck = 'ok' | 'gap' | 'no_balance' | 'no_sms';

export interface GapEnd {
  /** The bank message. */
  id: number;
  at: string;
  /** Tomans, as the bank wrote it. */
  balance: number;
}

export interface GapStep {
  id: number;
  at: string;
  direction: 'in' | 'out';
  amount: number;
  balance: number | null;
}

/**
 * Two bank messages with a balance whose money doesn't add up between them (usually a message that
 * never reached the phone). `difference` is the bank's figure less what it should have been: below
 * zero, money left with no message.
 */
export interface BalanceGap {
  id: number;
  state: GapState;
  expected: number;
  observed: number;
  difference: number;
  before: GapEnd;
  after: GapEnd;
  created_at: string;
  resolved_at: string | null;
  note: string;
  by: Named | null;
  explained_at: string | null;
  may_explain: boolean;
  /** The messages between the two balances (open gaps only), at most 30. */
  steps: GapStep[];
  more_steps: boolean;
}

export interface FlowAccount {
  account: MoneyAccount;
  kind: AccountKind;
  active: boolean;
  holder: Named | null;
  in: { payments: number; payments_count: number; incomes: number; total: number };
  out: { expenses: number; unexplained: number; unexplained_count: number; total: number };
  transfers: { in: number; out: number };
  net: number;
  check: FlowCheck;
  /** The bank's last balance by the period's end, and our ledger's at that same moment. */
  bank: { balance: number; at: string; ledger: number; difference: number } | null;
  ledger: number;
  open_asks: number;
  gaps: BalanceGap[];
}

export interface FlowCurrency {
  currency: Currency;
  in: number;
  out: number;
  unexplained: number;
  /** Moved between our own accounts, counted once. */
  moved: number;
  net: number;
  accounts: number;
  open_gaps: number;
  open_asks: number;
  unchecked: number;
}

export interface FlowData {
  from: string;
  to: string;
  currencies: FlowCurrency[];
  accounts: FlowAccount[];
}

export type FlowPeriod = 'month' | 'last' | 'range';
export const FLOW_PERIODS: readonly FlowPeriod[] = ['month', 'last', 'range'];

export interface FlowFilter {
  from?: string | undefined;
  to?: string | undefined;
}

export function flowPeriodOf(params: URLSearchParams): FlowPeriod {
  const value = params.get('period');
  return FLOW_PERIODS.find((period) => period === value) ?? 'month';
}

/** The period from the page address: this month (the default), last month, or a range of days. */
export function flowFilterOf(params: URLSearchParams, kind: CalendarKind): FlowFilter {
  const period = flowPeriodOf(params);
  const days =
    period === 'range'
      ? { from: params.get('from') ?? undefined, to: params.get('to') ?? undefined }
      : monthRange(kind, period === 'last' ? -1 : 0);
  return { from: days.from, to: days.to };
}

export const FLOW_KEY = [...FINANCE_KEY, 'flow'] as const;

export const flowQuery = (filter: FlowFilter) =>
  queryOptions({
    queryKey: [...FLOW_KEY, filter],
    queryFn: ({ signal }) =>
      api<FlowData>(`${FINANCE_API}/flow/${searchOf({ ...filter })}`, { signal }),
  });

// «صندوق‌ها» (lang `cash.py`, `finance/handovers.py`, finance phase 2 part 7).

export type HandoverState = 'waiting' | 'accepted' | 'cancelled';

/** One side of a handover: a cash box or a bank account, and the person who holds it. */
export interface HandoverSide extends MaskedAccount {
  kind: AccountKind;
  holder: Named | null;
}

export interface HandoverOption extends HandoverSide {
  currency: Currency;
}

/**
 * Cash given from one box to another of the same currency. It waits until the receiver says they
 * got it; only then does the money move. `rate` (tomans per unit that day) is only for the record.
 */
export interface Handover {
  id: number;
  state: HandoverState;
  amount: number;
  currency: Currency;
  from: HandoverSide;
  to: HandoverSide;
  rate: number | null;
  toman: number | null;
  note: string;
  created_by: Named;
  created_at: string;
  accepted_by: Named | null;
  accepted_at: string | null;
  cancelled_by: Named | null;
  cancelled_at: string | null;
  cancel_reason: string;
  may_accept: boolean;
  /** Who is asked: the receiver, or the giver when the receiver recorded it out of their box. */
  answer_as: 'receiver' | 'giver';
  may_cancel: boolean;
}

/** A wallet a handover may come from, with what it can still hand over. */
export interface HandoverSource extends HandoverOption {
  available: number;
}

export interface CashBox extends HandoverOption {
  balance: number;
  /** Handed over, waiting for its receiver. */
  on_the_way: number;
  /** What it can still hand over. */
  available: number;
  is_active: boolean;
}

export interface CashData {
  currencies: { currency: Currency; total: number; on_the_way: number; boxes: number }[];
  holders: { holder: Named | null; boxes: CashBox[] }[];
  waiting: Handover[];
  give_from: HandoverSource[];
  give_to: HandoverOption[];
}

export const CASH_KEY = [...FINANCE_KEY, 'cash'] as const;

export const cashQuery = queryOptions({
  queryKey: CASH_KEY,
  queryFn: ({ signal }) => api<CashData>(`${FINANCE_API}/cash/`, { signal }),
});

export interface HandoverFilter {
  page?: number | undefined;
  currency?: Currency | undefined;
}

export const handoversQuery = (filter: HandoverFilter = {}) =>
  queryOptions({
    queryKey: [...CASH_KEY, 'history', filter],
    queryFn: ({ signal }) =>
      api<Page<Handover>>(`${FINANCE_API}/handovers/${searchOf({ ...filter })}`, { signal }),
  });

/** The handovers waiting for me to accept (any active staff: a seller may hold a box). */
export const myHandoversQuery = queryOptions({
  queryKey: [...CASH_KEY, 'mine'],
  queryFn: ({ signal }) =>
    api<{ count: number; results: Handover[] }>(`${FINANCE_API}/me/handovers/`, { signal }),
});
