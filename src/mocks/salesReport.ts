import { http, HttpResponse } from 'msw';
import {
  FUNNEL_ENDS,
  type ReportFunnel,
  type ReportSource,
  type SalesReport,
  type LeadBranch,
} from '@/features/sales/report/api';
import { forbidden, storage } from './session';

/*
 * «گزارش فروش» in the shape lang's `api/sales/v1/report.py` answers, on the approved mockup's 12
 * days. A custom range of three days or fewer is empty, «کمپین بورسیهٔ هلند» (`k6`) has no leads
 * (so, as in lang, it is only in `funnel.source_info` when asked for),
 * and a range over 366 days is refused as there (`range_too_long`). Calls aren't stored in lang
 * yet, so `calls`, `incoming_split` and `online_avg_minutes` are null; a dollar contract has no rate.
 */

// Reza (sales manager), Bahar (founder, no staff record), Amir (superuser).
const READERS = new Set([4, 5, 6]);
const FIRST_DAY = '2026-11-22';
// Assigned, called (answered), consulted, won, never called.
const LEAD_STEPS = [1248, 1036, 384, 61, 140] as const;
const SOURCES: (Omit<ReportSource, 'leads'> & { steps: readonly number[] })[] = [
  { code: 'k1', name: 'کمپین وبینار آلمان', group: 'campaign', steps: [180, 151, 58, 9, 20] },
  { code: 'k2', name: 'کمپین جشنوارهٔ پاییز', group: 'campaign', steps: [94, 80, 22, 4, 9] },
  { code: 'k3', name: 'کمپین اپلای کانادا', group: 'campaign', steps: [61, 49, 15, 3, 7] },
  { code: 'k6', name: 'کمپین بورسیهٔ هلند', group: 'campaign', steps: [0, 0, 0, 0, 0] },
  { code: 'c1', name: 'اینستاگرام', group: 'ads', steps: [312, 250, 71, 10, 38] },
  { code: 'c2', name: 'گوگل ادز', group: 'ads', steps: [140, 121, 40, 6, 12] },
  {
    code: 'chance_estimate',
    name: 'تخمین شانس پذیرش',
    group: 'site',
    steps: [220, 198, 90, 17, 15],
  },
  { code: 'call_request', name: 'درخواست تماس', group: 'site', steps: [175, 170, 63, 11, 3] },
  { code: 'failed_purchase', name: 'خرید ناموفق', group: 'site', steps: [48, 44, 12, 3, 2] },
  { code: 'manual', name: 'ثبت دستی', group: 'site', steps: [18, 14, 0, 0, 4] },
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

// The board's branches (R2Branches: 384 / 96 / 318 / 14 / 224 of 1,036 called; 31 / 9 / 7 / 14 of
// 61 contracts), scaled to `called` and `won`, summing to them as lang's do.
const BRANCH_SHARES = { consultation: 384, visit: 96, follow_up: 318, direct: 14 } as const;
const BRANCH_WON = { consultation: 31, visit: 9, follow_up: 7, direct: 14 } as const;
function branchesOf(
  called: number,
  won: number,
): Record<LeadBranch, { leads: number; won: number }> {
  const out = { none: { leads: 0, won: 0 } } as Record<LeadBranch, { leads: number; won: number }>;
  let leftLeads = called;
  let leftWon = won;
  for (const branch of ['consultation', 'visit', 'follow_up', 'direct'] as const) {
    const leads = Math.min(Math.round((called * BRANCH_SHARES[branch]) / 1036), leftLeads);
    const ended = Math.min(Math.round((won * BRANCH_WON[branch]) / 61), leftWon, leads);
    out[branch] = { leads, won: ended };
    leftLeads -= leads;
    leftWon -= ended;
  }
  // What's left of the contracts went straight; the rest of the leads took no step yet.
  out.direct = { leads: out.direct.leads + leftWon, won: out.direct.won + leftWon };
  out.none = { leads: Math.max(leftLeads - leftWon, 0), won: 0 };
  return out;
}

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

  // Like lang: a purchase ends fewer leads than a contract, and its path has no consultation step.
  const end = FUNNEL_ENDS.find((value) => value === search.get('end')) ?? 'contract';
  const purchase = end !== 'contract';
  const ended = (n: number) =>
    end === 'product' ? Math.round(n * 1.6) : purchase ? Math.round(n * 0.7) : n;
  let funnel: ReportFunnel;
  if (search.get('start') === 'consultation') {
    const kind = search.get('kind');
    funnel = {
      start: 'consultation',
      end,
      kind: kind === 'in_person' || kind === 'online' ? kind : null,
      in_person: { held: sum(inPerson), won: scaled(ended(27)) },
      online: { held: sum(online), won: scaled(ended(19)) },
      // People: a few had two sessions (board R2Consult: 46 of 236).
      all: {
        held: sum(inPerson) + sum(online),
        people: Math.round((sum(inPerson) + sum(online)) * 0.92),
        won: scaled(ended(27)) + scaled(ended(19)),
      },
    };
  } else {
    const code = search.get('source') || null;
    const row = SOURCES.find((source) => source.code === code);
    const steps = (row ? row.steps : code ? [0, 0, 0, 0, 0] : LEAD_STEPS).map(scaled);
    funnel = {
      start: 'lead',
      end,
      source: code,
      // As lang names the asked source even without leads; a code naming nothing has no name.
      source_info: code
        ? {
            code,
            name: row?.name ?? null,
            group: row?.group ?? (code.startsWith('k') ? 'campaign' : 'site'),
            leads: steps[0] ?? 0,
          }
        : null,
      steps: {
        assigned: steps[0] ?? 0,
        called: steps[1] ?? 0,
        consulted: purchase ? null : (steps[2] ?? 0),
        won: ended(steps[3] ?? 0),
        not_called: steps[4] ?? 0,
      },
      branches: branchesOf(steps[1] ?? 0, ended(steps[3] ?? 0)),
    };
  }
  return {
    from,
    to,
    funnel,
    // Like lang: only the sources with leads in this range.
    sources: SOURCES.map(({ steps, ...source }) => ({
      ...source,
      leads: scaled(steps[0] ?? 0),
    })).filter((source) => source.leads > 0),
    consultations: {
      in_person: sum(inPerson),
      online: sum(online),
      online_avg_minutes: null,
      won: { in_person: scaled(27), online: scaled(19) },
      days: days.map((day, n) => ({
        day,
        in_person: inPerson[n] ?? 0,
        online: online[n] ?? 0,
      })),
    },
    calls: null,
    incoming_split: null,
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
    missing_rates: empty ? [] : ['u'],
    stale: false,
    built_at: new Date().toISOString(),
  };
}

export const salesReportHandlers = [
  http.get('/api/sales/v1/manager/report/', ({ request }) => {
    const user = storage.get();
    if (!user || !READERS.has(user)) return forbidden();
    const search = new URL(request.url).searchParams;
    const from = search.get('from') ?? '';
    const to = search.get('to') ?? '';
    if (search.get('period') === 'range' && from && to && daysBetween(from, to) > 366)
      return HttpResponse.json({ to: ['Choose at most a year.'] }, { status: 400 });
    return HttpResponse.json(salesReportOf(search));
  }),
];
