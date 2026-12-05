/**
 * The old sales CRM page each `old` key came from (lang `user_profile/crm_redirect.py`, `TARGETS`).
 * Only these fixed paths are linked: the query never lands in the link as text.
 */
const OLD_PAGES = {
  seller: () => '/profile/crm/seller/',
  report: (id: number) => `/profile/crm/${String(id)}/user-report/`,
  detail: (id: number) => `/profile/crm/${String(id)}/user-detail/`,
  todo: (id: number) => `/profile/crm/${String(id)}/todo/`,
  history: (id: number) => `/profile/crm/${String(id)}/contact-history/`,
  purchases: (id: number) => `/profile/crm/${String(id)}/purchases/`,
  payments: (id: number) => `/profile/crm/${String(id)}/payments/`,
  payment: (id: number, payment: number | null) =>
    payment === null
      ? `/profile/crm/${String(id)}/payments/`
      : `/profile/crm/${String(id)}/payments/${String(payment)}/`,
  sell: (id: number) => `/profile/crm/${String(id)}/sell/`,
} as const;

type OldKey = keyof typeof OLD_PAGES;

export const positive = (value: string | null | undefined) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** The old page to go back to: its key's page, else the old page closest to this one. */
export function oldCrmPath(key: string | null, customer: number | null, payment: number | null) {
  if (customer === null) return OLD_PAGES.seller();
  if (key !== null && key !== 'seller' && Object.hasOwn(OLD_PAGES, key)) {
    return OLD_PAGES[key as Exclude<OldKey, 'seller'>](customer, payment);
  }
  return OLD_PAGES.detail(customer);
}
