import { useSearchParams } from '@/lib/router/searchParams';
import { payMonth, type PayMonth } from './pay/api';

/**
 * The staff page's state, all in its address so a reload, a shared link and the back button keep
 * it: the view, the column set, the filters, the pay month, the open person and their tab.
 */
export type StaffView = 'list' | 'chart' | 'teams' | 'moves' | 'rules';
export type StaffCols = 'work' | 'pay';
export type StaffFilter = 'all' | 'attention' | 'trial' | 'joining' | 'leaving' | 'inactive';
export type PaneTab = 'glance' | 'month' | 'info';

export const STAFF_FILTERS: readonly StaffFilter[] = [
  'all',
  'attention',
  'trial',
  'joining',
  'leaving',
  'inactive',
];
const PANE_TABS: readonly PaneTab[] = ['glance', 'month', 'info'];

/** `1405-08` ⇄ a month. */
export const monthParam = ({ year, month }: PayMonth) =>
  `${String(year)}-${String(month).padStart(2, '0')}`;

function parseMonth(value: string | null): PayMonth | null {
  const match = /^(\d{4})-(\d{1,2})$/.exec(value ?? '');
  if (!match) return null;
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? { year: Number(match[1]), month } : null;
}

const indexOf = ({ year, month }: PayMonth) => year * 12 + month - 1;

/** Months from this one (0: this month, −1: last month). */
export const shiftOf = (month: PayMonth) => indexOf(month) - indexOf(payMonth(0));

/** The pay month an address asks for: last month unless `month` names one up to next month. */
export function monthFromParams(params: URLSearchParams): PayMonth {
  const parsed = parseMonth(params.get('month'));
  return parsed && shiftOf(parsed) <= 1 ? parsed : payMonth(-1);
}

const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T =>
  allowed.find((item) => item === value) ?? fallback;

export function useStaffParams(views: readonly StaffView[], canPay: boolean) {
  const [params, setParams] = useSearchParams();
  const view = pick(params.get('view'), views, 'list');
  const cols: StaffCols = canPay && params.get('cols') === 'pay' ? 'pay' : 'work';
  // Last month by default (the month being checked and paid), never past next month.
  const month = monthFromParams(params);
  const openParam = Number(params.get('open'));
  const open = Number.isInteger(openParam) && openParam > 0 ? openParam : null;
  const tab = pick(params.get('tab'), PANE_TABS, cols === 'pay' ? 'glance' : 'info');

  /** Sets some keys and keeps the rest; null or the default removes a key. */
  const set = (patch: Record<string, string | null>, push = false) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(patch)) {
          if (value === null || value === '') next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace: !push },
    );
  };

  return {
    view,
    cols,
    month,
    shift: shiftOf(month),
    search: params.get('q') ?? '',
    team: params.get('team') ?? '',
    filter: pick(params.get('state'), STAFF_FILTERS, 'all'),
    open,
    tab,
    plan: params.get('plan') ?? 'all',
    settings: params.get('settings') === '1',
    set,
    setView: (value: StaffView) =>
      set({ view: value === 'list' ? null : value, open: null, tab: null, plan: null }),
    setMonth: (value: PayMonth) => set({ month: shiftOf(value) === -1 ? null : monthParam(value) }),
    /** Opens a person's pane (a new history entry, so «back» closes it). */
    openPerson: (id: number, on?: PaneTab) => set({ open: String(id), tab: on ?? null }, true),
    closePerson: () => set({ open: null, tab: null }),
  };
}
