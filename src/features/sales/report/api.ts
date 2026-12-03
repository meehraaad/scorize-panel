import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { MANAGER_API, MANAGER_KEY } from '../api/manager';

/*
 * «گزارش فروش» (lang docs/sales-report/PLAN.md): activity, sales and the conversion funnel over a
 * range. One request per view; rates and averages are worked out here from the counts.
 * lang `api/sales/v1/report.py` serves it; definitions in lang docs/sales-report/BACKEND.md.
 */

export const REPORT_PERIODS = ['month', 'last', 'quarter'] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number] | 'range';
export type FunnelStart = 'lead' | 'consultation';
export type ConsultationKind = 'in_person' | 'online';
export type SourceGroup = 'campaign' | 'ads' | 'site';

export interface ReportFilter {
  period: ReportPeriod;
  /** `YYYY-MM-DD`, with `range` only. */
  from: string;
  to: string;
  start: FunnelStart;
  /** A lead source's code (campaign `k3`, team source `c12`, `call_request`); '' all sources. Lead path only. */
  source: string;
  /** '' both kinds. Consultation path only. */
  kind: ConsultationKind | '';
}

export interface LeadSteps {
  assigned: number;
  /** Reached an answered call (or a later step). */
  called: number;
  consulted: number;
  won: number;
  /** Of those not called: no call was ever logged. The rest were called and never answered. */
  not_called: number;
}

export interface HeldWon {
  held: number;
  won: number;
}

export type ReportFunnel =
  | { start: 'lead'; source: string | null; steps: LeadSteps }
  | {
      start: 'consultation';
      kind: ConsultationKind | null;
      in_person: HeldWon;
      online: HeldWon;
    };

export interface ReportSource {
  code: string;
  name: string;
  group: SourceGroup;
  /** Leads from it in this range. */
  leads: number;
}

export interface CallTotals {
  count: number;
  seconds: number;
}

export interface SalesReport {
  /** First and last day, both inclusive. */
  from: string;
  to: string;
  funnel: ReportFunnel;
  sources: ReportSource[];
  consultations: {
    in_person: number;
    online: number;
    online_avg_minutes: number | null;
    /** Contracts from each kind of consultation (C2, C3), whatever funnel is shown. */
    won: { in_person: number; online: number };
    days: { day: string; in_person: number; online: number }[];
  };
  /** Null while calls aren't stored in lang (BACKEND.md, owner decision 1). */
  calls: { incoming: CallTotals; leads: CallTotals } | null;
  /** New and old customers' incoming calls; null while calls aren't stored. */
  incoming_split: { new: number; old: number } | null;
  contracts: {
    won: number;
    cancelled: number;
    /** Tomans. */
    total_amount: number;
    collected: number;
    days: { day: string; won: number; cancelled: number }[];
  };
  products: { total: number; days: { day: string; amount: number }[] };
  /** Currencies left out of the money above for want of an exchange rate. */
  missing_rates: string[];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KINDS: readonly ConsultationKind[] = ['in_person', 'online'];
// A source code as Django makes them: `k<id>`, `c<id>` or a system source's name.
const SOURCE = /^[a-z][a-z0-9_]{0,63}$/;

export const DEFAULT_FILTER: ReportFilter = {
  period: 'month',
  from: '',
  to: '',
  start: 'lead',
  source: '',
  kind: '',
};

/** The longest custom range lang answers (`range_too_long` past it). */
export const MAX_RANGE_DAYS = 366;

/** Days from `from` to `to`, both counted. */
export const daysIn = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/** A custom range longer than lang serves: the page asks for a shorter one instead of loading. */
export const tooLong = (filter: Pick<ReportFilter, 'period' | 'from' | 'to'>) =>
  filter.period === 'range' && daysIn(filter.from, filter.to) > MAX_RANGE_DAYS;

/** The view from the page address; anything unknown falls back to the default. */
export function reportFilterOf(params: URLSearchParams): ReportFilter {
  const asked = params.get('period');
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const ranged = asked === 'range' && DAY.test(from) && DAY.test(to) && from <= to;
  const period: ReportPeriod = ranged
    ? 'range'
    : (REPORT_PERIODS.find((value) => value === asked) ?? 'month');
  const start: FunnelStart = params.get('start') === 'consultation' ? 'consultation' : 'lead';
  const source = params.get('source') ?? '';
  const kind = params.get('kind') ?? '';
  return {
    period,
    from: ranged ? from : '',
    to: ranged ? to : '',
    start,
    source: start === 'lead' && SOURCE.test(source) ? source : '',
    kind: start === 'consultation' ? (KINDS.find((value) => value === kind) ?? '') : '',
  };
}

/** The filter as the address keeps it: defaults left out, so a bare link is this month's lead funnel. */
export function reportSearchOf(filter: ReportFilter): Record<string, string | null> {
  return {
    period: filter.period === 'month' ? null : filter.period,
    from: filter.period === 'range' ? filter.from : null,
    to: filter.period === 'range' ? filter.to : null,
    start: filter.start === 'lead' ? null : filter.start,
    source: filter.start === 'lead' && filter.source ? filter.source : null,
    kind: filter.start === 'consultation' && filter.kind ? filter.kind : null,
  };
}

function queryString(filter: ReportFilter) {
  const search = new URLSearchParams({ period: filter.period });
  for (const [key, value] of Object.entries(reportSearchOf(filter)))
    if (value && key !== 'period') search.set(key, value);
  return search.toString();
}

export const REPORT_API = `${MANAGER_API}/report/`;

export const salesReportQuery = (filter: ReportFilter) =>
  queryOptions({
    queryKey: [...MANAGER_KEY, 'report', filter],
    queryFn: ({ signal }) => api<SalesReport>(`${REPORT_API}?${queryString(filter)}`, { signal }),
    placeholderData: keepPreviousData,
    enabled: !tooLong(filter),
  });

/** The routes' data: the address's view, none for a range lang refuses. */
export function reportPageQuery(search: URLSearchParams) {
  const filter = reportFilterOf(search);
  return !tooLong(filter) && salesReportQuery(filter);
}

/** The same view as a spreadsheet (lang `manager/report/export/`), built from the parsed filter only. */
export const reportExportHref = (filter: ReportFilter) =>
  `/api${MANAGER_API}/report/export/?${queryString(filter)}`;

/** `part / whole`, or null when there is nothing to divide by (shown as «—»). */
export const rate = (part: number, whole: number) => (whole > 0 ? part / whole : null);
