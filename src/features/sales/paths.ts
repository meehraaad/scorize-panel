/**
 * Router paths of the sales panel's pages. The panel lives at /sales (src/panels/sales); features
 * can't import panels, so the root is repeated here.
 */
export const SALES_ROOT = '/sales';

export const salesPath = (to = '') => (to ? `${SALES_ROOT}/${to}` : SALES_ROOT);

/** A seller's month for the manager (the team page's leaderboard): `?month=` for a past one. */
export const sellerMonthPath = (seller: number, month?: string | null) =>
  salesPath(`manager/team/${String(seller)}${month ? `?month=${month}` : ''}`);

/** What the customer page opens with: the call log, a message, or a consultation session to log. */
export type LogIntent = 'call' | 'message' | 'meeting';

export function customerPath(id: number, log?: LogIntent, reservation?: number) {
  const params = new URLSearchParams();
  if (log) params.set('log', log);
  if (reservation) params.set('reservation', String(reservation));
  const query = params.toString();
  return `${SALES_ROOT}/customers/${String(id)}${query ? `?${query}` : ''}`;
}

/** The manager's «قراردادها» area (round 3): contract text, the agreement desk, customers' contracts. */
export const CONTRACTS_AREA = 'manager/contracts';

/** A contract's text on the manager's side (S74): the standard one is "standard", the rest their id. */
export const contractPath = (id: number | null) =>
  salesPath(`${CONTRACTS_AREA}/templates/${id === null ? 'standard' : String(id)}`);

/** The agreement desk, on one offer (`?draft=`) or none. */
export const approvalsPath = (draft?: number) =>
  salesPath(`${CONTRACTS_AREA}/agreements${draft === undefined ? '' : `?draft=${String(draft)}`}`);

/** An offer's contract to print before the manager approves it (S68). */
export const approvalPrintPath = (draft: number) =>
  salesPath(`${CONTRACTS_AREA}/agreements/${String(draft)}/contract`);

/**
 * The manager's «تنظیمات» area (round 3): customer tags, migration pathways, board stages,
 * consultation types and the office phone line.
 */
export const SETTINGS_AREA = 'manager/settings';

/** A page in the settings area: `settingsPath('phone/hours')`, `settingsPath('consultations/3')`. */
export const settingsPath = (to: string) => salesPath(`${SETTINGS_AREA}/${to}`);
