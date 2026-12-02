export interface FinanceSection {
  id:
    'receipts' | 'received' | 'outgoing' | 'accounts' | 'cash' | 'flow' | 'currency' | 'templates';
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
/** Who sees each menu item: any of its tabs' keys. */
export const TRANSACTION_KEYS = [REVIEW, REPORTS, ...EXPENSES] as const;
export const ASSET_KEYS = [...ACCOUNTS, REPORTS] as const;
const ANY = [...TRANSACTION_KEYS, ...ACCOUNTS] as const;

/** «تراکنش‌ها»: what came in and went out, and the receipts waiting. */
export const TRANSACTION_SECTIONS = [
  { id: 'receipts', to: '', permission: REVIEW },
  { id: 'received', to: 'received', permission: REPORTS },
  { id: 'outgoing', to: 'outgoing', permission: EXPENSES },
] as const satisfies readonly FinanceSection[];

/** «دارایی‌ها»: the accounts, the cash boxes and each account's flow. */
export const ASSET_SECTIONS = [
  { id: 'accounts', to: 'accounts', permission: ACCOUNTS },
  { id: 'cash', to: 'cash', permission: ACCOUNTS },
  { id: 'flow', to: 'flow', permission: REPORTS },
] as const satisfies readonly FinanceSection[];

/** «تنظیمات» (from the account menu): the main currency and rates, the bank-SMS templates. */
export const SETTINGS_SECTIONS = [
  { id: 'currency', to: 'settings', permission: ANY },
  { id: 'templates', to: 'settings/templates', permission: ALL_ACCOUNTS },
] as const satisfies readonly FinanceSection[];

/** Every finance page in menu order: where someone without a page's key is sent instead. */
export const FINANCE_PAGES: readonly FinanceSection[] = [
  ...TRANSACTION_SECTIONS,
  ...ASSET_SECTIONS,
  ...SETTINGS_SECTIONS,
];

export const hrefOf = (section: Pick<FinanceSection, 'to'>) =>
  `/finance${section.to ? `/${section.to}` : ''}`;
