import { queryOptions } from '@tanstack/react-query';
import { api, API_BASE } from '@/lib/api/client';
import { monthRange, type CalendarKind } from '@/lib/calendar';

/**
 * The finance panel (lang `api/finance/v1/`, finance phase 1 «ورودی‌ها»): card-transfer receipts and
 * bank deposits waiting for a decision, the money received, the receiving accounts with the phones
 * that forward bank SMS, and the bank-SMS templates. Each part has its own key; the API checks
 * every request and never lets anyone decide on their own sale, upload or payment.
 */
/** finance.can_review_payment_receipt: the receipt queue and the deposits. */
export const REVIEW_PERMISSION = 'can_review_payment_receipt';
/** finance.can_generate_payment_reports: the received list. */
export const CLOSE_PERMISSION = 'can_close_month';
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
  /** Its nickname («ملت شرکت»): the one label staff pages show (bank and tail are its details). */
  name: string;
  title: string;
  bank: string;
  tail: string;
  /** Its card's colour, picked by its holder; '' (or missing in older answers): its bank's. */
  color?: CardTone | '';
}

/** The account cards' colours (design board «حساب‌ها و صندوق‌ها»), `Wallet.Color` in Django. */
export const CARD_TONES = [
  'wine',
  'navy',
  'bronze',
  'forest',
  'teal',
  'violet',
  'slate',
  'rust',
] as const;
export type CardTone = (typeof CARD_TONES)[number];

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
  /** Pasted by its holder in the panel, not forwarded by a phone (lang `deposits.paste`). */
  pasted?: boolean;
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

/**
 * `direction` is the one place the bank says which way the money went, with its word for each way
 * (`in`, `out`; either may be empty): one template reads a bank's money in and out. The older
 * one-way kinds `keyword` / `keyword_in` (money in) and `keyword_out` still read.
 */
export type PartKind =
  | 'fixed'
  | 'direction'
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
  /** `direction`: the bank's word for money in. */
  in?: string;
  /** `direction`: the bank's word for money out. */
  out?: string;
}

export type TemplateStatus = 'draft' | 'active' | 'archived';

export interface SmsTemplate {
  id: number;
  family: string;
  version: number;
  name: string;
  /** A built-in bank's key; empty for the team's own. */
  preset: string;
  /** The account whose own template this is; null: shared. */
  account: number | null;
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

export interface DryRunRow {
  reading: SmsReading | null;
  /** Active templates that would read it too. */
  clashes: number[];
  /** Active templates that read it the same: activating this one archives them (an old in/out half). */
  replaces: number[];
}

export interface DryRun {
  /** Why the parts don't compile. */
  error: string | null;
  results: (DryRunRow & {
    /** The same message in the other direction (its word swapped), when the template has both words. */
    other: DryRunRow | null;
  })[];
}

const searchOf = (values: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (value !== undefined && value !== '') params.set(key, String(value));
  const text = params.toString();
  return text ? `?${text}` : '';
};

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

/** A template as the setup popup names it. */
export interface TemplateBrief {
  id: number;
  name: string;
  preset: string;
  /** The account whose own template it is; null: shared. */
  account: number | null;
  status: TemplateStatus;
  unit: SmsUnit;
}

export type SetupDirection = 'in' | 'out';

export interface SetupRead {
  template: TemplateBrief;
  reading: SmsReading;
}

export interface SetupCandidate {
  template: TemplateBrief;
  fits: Record<SetupDirection, boolean>;
  readings: Record<SetupDirection, SmsReading | null>;
}

/**
 * «اتصال گوشی و پیامک» of one account (lang `api/finance/v1/setup.py`): everything the popup shows,
 * derived on the server. The two pasted samples are the holder's own bank messages: shown only here,
 * never kept in a list, and cleared by the server 30 days after activation. `version` grows with each
 * change, and a write with an old one is refused (409 `stale`).
 */
export interface SmsSetup {
  account: number;
  version: number;
  phone: {
    connected: boolean;
    device: { id: number; name: string; last_seen_at: string | null } | null;
    /** Phones the person may use for this account too («همین گوشی»). */
    reusable: { id: number; name: string }[];
  };
  samples: Record<SetupDirection, string | null>;
  /** What reads each sample today (the account's own active template first). */
  read: Record<SetupDirection, SetupRead | null>;
  candidates: SetupCandidate[];
  /** The two best templates read both samples equally well: the holder picks. */
  tied: boolean;
  template: TemplateBrief | null;
  activated_at: string | null;
  live: { id: number; direction: SetupDirection; amount: number; received_at: string } | null;
}

export const setupKey = (account: number) => [...DEVICES_KEY, 'setup', account] as const;

export const smsSetupQuery = (account: number) =>
  queryOptions({
    queryKey: setupKey(account),
    queryFn: ({ signal }) =>
      api<SmsSetup>(`${FINANCE_API}/accounts/${String(account)}/sms/setup/`, { signal }),
    // Holds the holder's raw bank messages: never saved in the tab's storage (lib/api/persist).
    meta: { persist: false },
  });

export interface SetupCheck {
  fits: Record<SetupDirection, boolean>;
  readings: Record<SetupDirection, SmsReading | null>;
}

export const devicesQuery = queryOptions({
  queryKey: DEVICES_KEY,
  queryFn: ({ signal }) => api<Device[]>(`${FINANCE_API}/devices/`, { signal }),
});

/**
 * The signed «اسکورایز پیامک» Shortcut (lang `devices.ShortcutView`; the test copy on the build
 * server). A plain link, so Safari on the iPhone saves it and opens it in Shortcuts.
 */
export const shortcutHref = `${API_BASE}${FINANCE_API}/devices/shortcut/`;

/** Whether the signed file is there yet (404 `shortcut_missing` until it is signed on a Mac). */
export const shortcutReadyQuery = queryOptions({
  queryKey: [...DEVICES_KEY, 'shortcut'],
  queryFn: async ({ signal }) => {
    const response = await fetch(shortcutHref, {
      method: 'HEAD',
      credentials: 'same-origin',
      signal,
    });
    return response.ok;
  },
  staleTime: Infinity,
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

/** The built-in banks' starting templates not added yet, by name (lang `sms_defaults.py`). */
export const presetsQuery = queryOptions({
  queryKey: [...TEMPLATES_KEY, 'presets'],
  staleTime: SETTINGS_STALE,
  queryFn: ({ signal }) =>
    api<{ missing: string[] }>(`${FINANCE_API}/sms-templates/presets/`, { signal }),
});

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

export const OUTGOING_KEY = [...FINANCE_KEY, 'outgoing'] as const;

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
 * «انتقال»: money moved between any two of our wallets (cash boxes, bank accounts), in one currency
 * or exchanged into another (`received`, in `to_currency`). It waits until the receiver says they
 * got it (between two of the recorder's own wallets it moves at once). `rate` (tomans per unit that
 * day) is only for the record.
 */
export interface Handover {
  id: number;
  state: HandoverState;
  /** In the giver's unit (`currency`). */
  amount: number;
  currency: Currency;
  /** What the receiver got, in its unit (`to_currency`); `amount` in one currency. */
  received: number;
  to_currency: Currency;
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
