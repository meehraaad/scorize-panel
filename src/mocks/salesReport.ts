import { http, HttpResponse } from 'msw';
import {
  FUNNEL_ENDS,
  JOURNEY_BUCKETS,
  type Journey,
  type ReportFunnel,
  type ContractSources,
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
const NOW_STEPS = [1248, 1036, 384, 61, 140] as const;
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
const NOW_DAYS = {
  in_person: [6, 9, 8, 7, 10, 9, 0, 8, 7, 11, 9, 8],
  online: [12, 14, 11, 13, 15, 13, 4, 12, 13, 16, 11, 10],
  won: [5, 6, 4, 7, 6, 5, 1, 6, 5, 7, 5, 4],
  cancelled: [0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 0, 0],
  products: [95, 120, 88, 140, 102, 110, 20, 130, 98, 150, 112, 95].map((m) => m * 1_000_000),
};

// The compared period (board R2Compare): 1,102 / 874 / 361 / 49 and its own days.
const BEFORE_STEPS = [1102, 874, 361, 49, 150] as const;
const BEFORE_DAYS = {
  in_person: [5, 8, 8, 6, 9, 8, 1, 7, 7, 10, 8, 7],
  online: [11, 13, 10, 12, 14, 12, 3, 12, 12, 15, 10, 9],
  won: [4, 5, 3, 4, 6, 2, 1, 5, 4, 6, 5, 4],
  cancelled: [0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0],
  products: [110, 130, 120, 135, 115, 140, 30, 125, 120, 160, 118, 110].map((m) => m * 1_000_000),
};

// «منابع قراردادها» (board R3Report): the shares of the range's contracts per source, as lang's
// `contract_sources`; `unknown` is a source whose name is gone. 61 now and 49 before on 12 days.
const WIN_SOURCES = [
  { code: 'k1', name: 'کمپین وبینار آلمان', group: 'campaign', now: 18, before: 14 },
  { code: 'call_request', name: 'درخواست تماس', group: 'site', now: 12, before: 11 },
  { code: 'c1', name: 'اینستاگرام', group: 'ads', now: 9, before: 10 },
  { code: 'chance_estimate', name: 'تخمین شانس پذیرش', group: 'site', now: 8, before: 6 },
  { code: 'k2', name: 'کمپین جشنوارهٔ پاییز', group: 'campaign', now: 6, before: 0 },
  { code: 'c2', name: 'گوگل ادز', group: 'ads', now: 4, before: 5 },
  { code: 'unknown', name: 'نامشخص/حذف‌شده', group: 'unknown', now: 4, before: 3 },
] as const;

/** `total` wins split by the weights (largest remainder, so the counts add up), most first. */
function contractSourcesOf(total: number, before: boolean): ContractSources {
  const weights: number[] = WIN_SOURCES.map((row) => (before ? row.before : row.now));
  const whole = weights.reduce((all, n) => all + n, 0);
  const exact = weights.map((n) => (whole ? (n * total) / whole : 0));
  const counts = exact.map(Math.floor);
  let left = total - counts.reduce((all, n) => all + n, 0);
  for (const n of exact
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest)) {
    if (left <= 0) break;
    counts[n.index] = (counts[n.index] ?? 0) + 1;
    left -= 1;
  }
  const sources = WIN_SOURCES.map(({ code, name, group }, index) => ({
    code,
    name,
    group,
    count: counts[index] ?? 0,
  }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
  return { total, attribution: 'credited_lead', sources };
}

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

// The board's journey (R2Journey): 61 contracts, three of them over two years (past the fence).
const JOURNEY_DAYS = [6, 14, 19, 11, 6, 2, 3];
const TOUCHES = [0, 3, 6, 9, 11, 9, 7, 5, 4, 2, 5];
const JOURNEY: Journey = {
  count: 61,
  first_touch: {
    buckets: JOURNEY_BUCKETS.map((key, n) => ({
      key,
      count: JOURNEY_DAYS[n] ?? 0,
      outliers: key === 'more' ? 3 : 0,
    })),
    median_days: 47,
    typical_days: 61,
    median_bucket: 'quarter',
    outliers: {
      count: 3,
      over_days: 731,
      customers: [
        { id: 31, name: 'سارا محمدی', days: 1240 },
        { id: 32, name: 'علی رضایی', days: 980 },
        { id: 33, name: 'نگار احمدی', days: 812 },
      ],
    },
  },
  last_lead: { median_days: 19, typical_days: 24 },
  touches: {
    histogram: TOUCHES.map((count, touches) => ({ touches, count })),
    median: 5,
    typical: 5.5,
    // Calls aren't stored in lang yet: no incoming calls in the mix.
    mix: { calls: 2.4, messages: 1.3, consultations: 0.9, incoming: null, visits: 0.3 },
    unanswered_avg: 3.1,
  },
};
const NO_JOURNEY: Journey = {
  count: 0,
  first_touch: {
    buckets: JOURNEY_BUCKETS.map((key) => ({ key, count: 0, outliers: 0 })),
    median_days: null,
    typical_days: null,
    median_bucket: null,
    outliers: { count: 0, over_days: null, customers: [] },
  },
  last_lead: { median_days: null, typical_days: null },
  touches: {
    histogram: TOUCHES.map((_count, touches) => ({ touches, count: 0 })),
    median: null,
    typical: null,
    mix: { calls: null, messages: null, consultations: null, incoming: null, visits: null },
    unanswered_avg: null,
  },
};

/** The range lang compares with (`compare_days`), roughly: a year back is 365 days here. */
function comparedRange(search: URLSearchParams, from: string, to: string) {
  const length = daysBetween(from, to);
  switch (search.get('compare')) {
    case 'previous':
      return { from: addDays(from, -length), to: addDays(from, -1) };
    case 'year':
      return { from: addDays(from, -365), to: addDays(to, -365) };
    case 'range': {
      const cfrom = search.get('cfrom');
      const cto = search.get('cto');
      return cfrom && cto ? { from: cfrom, to: cto } : null;
    }
    default:
      return null;
  }
}

export function salesReportOf(search: URLSearchParams, before = false): SalesReport {
  const ranged = search.get('period') === 'range';
  const daily = before ? BEFORE_DAYS : NOW_DAYS;
  const leadSteps = before ? BEFORE_STEPS : NOW_STEPS;
  const from = ranged ? (search.get('from') ?? FIRST_DAY) : FIRST_DAY;
  const to = ranged ? (search.get('to') ?? addDays(FIRST_DAY, 11)) : addDays(FIRST_DAY, 11);
  const length = Math.max(1, daysBetween(from, to));
  const empty = ranged && length <= 3;
  const scale = empty ? 0 : length / 12;
  const scaled = (n: number) => Math.round(n * scale);
  const series = (values: number[]) =>
    Array.from({ length }, (_, n) => (empty ? 0 : (values[n % 12] ?? 0)));
  const days = Array.from({ length }, (_, n) => addDays(from, n));
  const inPerson = series(daily.in_person);
  const online = series(daily.online);
  const won = series(daily.won);
  const cancelled = series(daily.cancelled);
  const products = series(daily.products);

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
    const steps = (row ? row.steps : code ? [0, 0, 0, 0, 0] : leadSteps).map(scaled);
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
      total_amount: scaled(before ? 7_100_000_000 : 8_420_000_000),
      collected: scaled(before ? 4_620_000_000 : 5_100_000_000),
      undated: 0,
      days: days.map((day, n) => ({ day, won: won[n] ?? 0, cancelled: cancelled[n] ?? 0 })),
    },
    products: {
      total: sum(products),
      days: days.map((day, n) => ({ day, amount: products[n] ?? 0 })),
    },
    contract_sources: contractSourcesOf(sum(won), before),
    journey: empty
      ? NO_JOURNEY
      : before
        ? {
            ...JOURNEY,
            count: 49,
            first_touch: { ...JOURNEY.first_touch, median_days: 53, typical_days: 66 },
          }
        : JOURNEY,
    missing_rates: empty ? [] : ['u'],
    compare: null,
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
    // «به‌روزرسانی گزارش» (lang BACKEND.md «Refresh»): `refresh=1` answers 202 with a `since` to
    // send back; the poll that sends it gets numbers built from then on.
    if (search.get('refresh') === '1')
      return HttpResponse.json(
        { detail: 'x', code: 'report_building', since: new Date().toISOString() },
        { status: 202, headers: { 'Retry-After': '1' } },
      );
    const report = salesReportOf(search);
    const other = comparedRange(search, report.from, report.to);
    if (other) {
      const asked = new URLSearchParams(search);
      asked.set('period', 'range');
      asked.set('from', other.from);
      asked.set('to', other.to);
      const {
        sources: _sources,
        compare: _compare,
        stale: _stale,
        built_at: _at,
        ...compared
      } = salesReportOf(asked, true);
      report.compare = compared;
    }
    return HttpResponse.json(report);
  }),
];
