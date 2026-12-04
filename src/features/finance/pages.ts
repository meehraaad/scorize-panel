export interface FinanceSection {
  id:
    | 'month'
    | 'transactions'
    | 'obligations'
    | 'accounts'
    | 'flow'
    | 'currency'
    | 'templates'
    | 'writers'
    | 'partners';
  /** Relative to the panel root (`/finance`). */
  to: string;
  permission: string | readonly string[];
}

// The keys of `./api`, spelled out: importing it here (the panel's menu and the lazy tabs share
// this file) splits `./api` into a chunk of its own on the panel's first load.
const REVIEW = 'can_review_payment_receipt';
const REPORTS = 'can_generate_payment_reports';
const ALL_ACCOUNTS = 'can_manage_all_wallet';
const ACCOUNTS = [ALL_ACCOUNTS, 'can_manage_wallet'] as const;
const EXPENSES = ['can_manage_all_expense', 'can_manage_expense', 'view_expense'] as const;
/** Who sees «تراکنش‌ها»: any kind of row in it. */
export const TRANSACTION_KEYS = [REVIEW, REPORTS, ...ACCOUNTS, ...EXPENSES] as const;
export const ASSET_KEYS = [REPORTS, ...ACCOUNTS] as const;
export const ASSET_VIEWS = ['all', 'accounts', 'stores'] as const;

export function assetView(
  asked: string | null,
  accounts: boolean,
  reports: boolean,
  managesAll: boolean,
) {
  if (asked === 'accounts' && accounts) return 'accounts';
  if (asked === 'stores' && (reports || managesAll)) return 'stores';
  // One page: everything by default for whoever sees holdings, else the money alone.
  return reports || managesAll ? 'all' : 'accounts';
}
const ANY = [...TRANSACTION_KEYS] as const;

/** «ماه»: the month at a glance (the panel's home). */
export const MONTH_SECTIONS = [
  { id: 'month', to: '', permission: REPORTS },
] as const satisfies readonly FinanceSection[];

/** «تراکنش‌ها»: one list of money in and out, and what waits for a decision. */
export const TRANSACTION_SECTIONS = [
  { id: 'transactions', to: 'transactions', permission: TRANSACTION_KEYS },
] as const satisfies readonly FinanceSection[];

/** «دریافتنی و پرداختنی»: instalments to come, pay and recurring payments to go. */
export const OBLIGATION_SECTIONS = [
  { id: 'obligations', to: 'obligations', permission: REPORTS },
] as const satisfies readonly FinanceSection[];

/** «دارایی‌ها»: the accounts and cash boxes, and every account's flow against its bank. */
export const ASSET_SECTIONS = [
  { id: 'accounts', to: 'accounts', permission: ASSET_KEYS },
  { id: 'flow', to: 'flow', permission: REPORTS },
] as const satisfies readonly FinanceSection[];

/** Owners close a month and split its profit (lang `MonthClose`). */
export const CLOSE_KEY = 'can_close_month';

/** «تنظیمات» (from the account menu): the main currency and rates, the bank-SMS templates, the
 * writers' rates, and the partners and their shares. */
export const SETTINGS_SECTIONS = [
  { id: 'currency', to: 'settings', permission: ANY },
  { id: 'templates', to: 'settings/templates', permission: ALL_ACCOUNTS },
  { id: 'writers', to: 'settings/writers', permission: EXPENSES },
  { id: 'partners', to: 'settings/partners', permission: [REPORTS, CLOSE_KEY] },
] as const satisfies readonly FinanceSection[];

/** Every finance page in menu order: where someone without a page's key is sent instead. */
export const FINANCE_PAGES: readonly FinanceSection[] = [
  ...MONTH_SECTIONS,
  ...TRANSACTION_SECTIONS,
  ...OBLIGATION_SECTIONS,
  ...ASSET_SECTIONS,
  ...SETTINGS_SECTIONS,
];

export const hrefOf = (section: Pick<FinanceSection, 'to'>) =>
  `/finance${section.to ? `/${section.to}` : ''}`;
