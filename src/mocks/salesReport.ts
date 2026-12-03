import { http, HttpResponse } from 'msw';
import type {
  ReportFunnel,
  ReportSource,
  SalesReport,
} from '@/features/sales/report/api';
import { forbidden, storage } from './session';

/*
 * «گزارش فروش»: the same numbers as lang's phase-2 stub (`api/sales/fixtures/sales_report.json`,
 * the approved mockup's 12 days). A custom range of three days or fewer is empty, and «کمپین
 * بورسیهٔ هلند» (`c6`) has no leads, as there.
 */

// Reza (sales manager), Bahar (founder, no staff record), Amir (superuser).
const READERS = new Set([4, 5, 6]);
const FIRST_DAY = '2026-11-22';
const LEAD_STEPS = [1248, 1036, 384, 61] as const;
const SOURCES: (Omit<ReportSource, 'leads'> & { steps: readonly number[] })[] = [
  { code: 'c1', name: 'کمپین وبینار آلمان', group: 'campaign', steps: [180, 151, 58, 9] },
  { code: 'c2', name: 'کمپین جشنوارهٔ پاییز', group: 'campaign', steps: [94, 80, 22, 4] },
  { code: 'c3', name: 'کمپین اپلای کانادا', group: 'campaign', steps: [61, 49, 15, 3] },
  { code: 'c6', name: 'کمپین بورسیهٔ هلند', group: 'campaign', steps: [0, 0, 0, 0] },
  { code: 'c4', name: 'اینستاگرام', group: 'ads', steps: [312, 250, 71, 10] },
  { code: 'c5', name: 'گوگل ادز', group: 'ads', steps: [140, 121, 40, 6] },
  { code: 'chance_estimate', name: 'تخمین شانس پذیرش', group: 'site', steps: [220, 198, 90, 17] },
  { code: 'call_request', name: 'درخواست تماس', group: 'site', steps: [175, 170, 63, 11] },
  { code: 'failed_purchase', name: 'خرید ناموفق', group: 'site', steps: [48, 44, 12, 3] },
  { code: 'manual', name: 'ثبت دستی', group: 'site', steps: [18, 14, 0, 0] },
];
const DAYS = {
  in_person: [6, 9, 8, 7, 10, 9, 0, 8, 7, 11, 9, 8],
  online: [12, 14, 11, 13, 15, 13, 4, 12, 13, 16, 11, 10],
  won: [5, 6, 4, 7, 6, 5, 1, 6, 5, 7, 5, 4],
  cancelled: [0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 0, 0],
  products: [95, 120, 88, 140, 102, 110, 20, 130, 98, 150, 112, 95].map((m) => m * 1_000_000),
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const addDays = (day: string, count: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
};
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

export function salesReportOf(search: URLSearchParams): SalesReport {
  const ranged = search.get('period') === 'range';
  const from = ranged ? (search.get('from') ?? FIRST_DAY) : FIRST_DAY;
  const to = ranged ? (search.get('to') ?? addDays(FIRST_DAY, 11)) : addDays(FIRST_DAY, 11);
  const length = Math.max(1, daysBetween(from, to));
  const empty = ranged && length <= 3;
  const scale = empty ? 0 : length / 12;
  const scaled = (n: number) => Math.round(n * scale);
  const series = (values: number[]) =>
    Array.from({ length }, (_, n) => (empty ? 0 : (values[n % 12] ?? 0)));
  const days = Array.from({ length }, (_, n) => addDays(from, n));
  const inPerson = series(DAYS.in_person);
  const online = series(DAYS.online);
  const won = series(DAYS.won);
  const cancelled = series(DAYS.cancelled);
  const products = series(DAYS.products);

  let funnel: ReportFunnel;
  if (search.get('start') === 'consultation') {
    const kind = search.get('kind');
    funnel = {
      start: 'consultation',
      kind: kind === 'in_person' || kind === 'online' ? kind : null,
      in_person: { held: sum(inPerson), won: scaled(27) },
      online: { held: sum(online), won: scaled(19) },
    };
  } else {
    const code = search.get('source') || null;
    const row = SOURCES.find((source) => source.code === code);
    const steps = (row ? row.steps : code ? [0, 0, 0, 0] : LEAD_STEPS).map(scaled);
    funnel = {
      start: 'lead',
      source: code,
      steps: {
        assigned: steps[0] ?? 0,
        called: steps[1] ?? 0,
        consulted: steps[2] ?? 0,
        won: steps[3] ?? 0,
      },
    };
  }
  return {
    from,
    to,
    funnel,
    sources: SOURCES.map(({ steps, ...source }) => ({ ...source, leads: scaled(steps[0] ?? 0) })),
    consultations: {
      in_person: sum(inPerson),
      online: sum(online),
      online_avg_minutes: empty ? null : 38,
      won: { in_person: scaled(27), online: scaled(19) },
      days: days.map((day, n) => ({
        day,
        in_person: inPerson[n] ?? 0,
        online: online[n] ?? 0,
      })),
    },
    calls: {
      incoming: { count: scaled(1062), seconds: scaled(267_600) },
      leads: { count: scaled(2297), seconds: scaled(425_100) },
    },
    incoming_split: empty ? null : { new: scaled(340), old: scaled(180) },
    contracts: {
      won: sum(won),
      cancelled: sum(cancelled),
      total_amount: scaled(8_420_000_000),
      collected: scaled(5_100_000_000),
      days: days.map((day, n) => ({ day, won: won[n] ?? 0, cancelled: cancelled[n] ?? 0 })),
    },
    products: {
      total: sum(products),
      days: days.map((day, n) => ({ day, amount: products[n] ?? 0 })),
    },
  };
}

export const salesReportHandlers = [
  http.get('/api/sales/v1/manager/report/', ({ request }) => {
    const user = storage.get();
    if (!user || !READERS.has(user)) return forbidden();
    return HttpResponse.json(salesReportOf(new URL(request.url).searchParams));
  }),
];
