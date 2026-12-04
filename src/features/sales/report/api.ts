import { queryOptions } from '@tanstack/react-query';
import { API_BASE, ApiError, request } from '@/lib/api/client';
import { retryDelayRule, retryRule } from '@/lib/api/queryClient';
import { MANAGER_API, MANAGER_KEY } from '../api/manager';

/*
 * «گزارش فروش» (lang docs/sales-report/PLAN.md): activity, sales and the conversion funnel over a
 * range. One request per view; rates and averages are worked out here from the counts.
 * lang `api/sales/v1/report.py` serves it; definitions in lang docs/sales-report/BACKEND.md.
 */

export const REPORT_PERIODS = ['month', 'last', 'quarter'] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number] | 'range';
export type FunnelStart = 'lead' | 'consultation';
/** Where the funnel ends: a contract, or a paid product or writing order after its start. */
export type FunnelEnd = 'contract' | 'product' | 'writing';
export const FUNNEL_ENDS: readonly FunnelEnd[] = ['contract', 'product', 'writing'];
export type ConsultationKind = 'in_person' | 'online';
/** What the consultation funnel shows: '' all of them as one flow, one kind, or both side by side. */
export type KindChoice = '' | ConsultationKind | 'split';
/** A called lead's next step after its first answered call (lang BACKEND.md, «Branches»). */
export type LeadBranch = 'consultation' | 'visit' | 'follow_up' | 'direct' | 'none';
/** In drawing order, top to bottom. */
export const LEAD_BRANCHES: readonly LeadBranch[] = [
  'consultation',
  'visit',
  'follow_up',
  'direct',
  'none',
];
export type SourceGroup = 'campaign' | 'ads' | 'site';
/** The range shown beside this one (lang `compare_days`): '' none, the one right before, the same
 * Jalali days a year back, or two chosen days (`cfrom`/`cto`). */
export type Compare = '' | 'previous' | 'year' | 'range';
export const COMPARES: readonly Exclude<Compare, ''>[] = ['previous', 'year', 'range'];

export interface ReportFilter {
  period: ReportPeriod;
  /** `YYYY-MM-DD`, with `range` only. */
  from: string;
  to: string;
  start: FunnelStart;
  /** A lead source's code (campaign `k3`, team source `c12`, `call_request`); '' all sources. Lead path only. */
  source: string;
  /** Consultation path only: the page's own choice, never sent to lang. */
  kind: KindChoice;
  end: FunnelEnd;
  compare: Compare;
  /** `YYYY-MM-DD`, with `compare: 'range'` only. */
  cfrom: string;
  cto: string;
}

export interface LeadSteps {
  assigned: number;
  /** Reached an answered call (or a later step). */
  called: number;
  /** A paid consultation after the lead came in; null when the funnel doesn't end at a contract. */
  consulted: number | null;
  /** Reached the funnel's end (a contract, or the purchase it ends at). */
  won: number;
  /** Of those not called: no call was ever logged. The rest were called and never answered. */
  not_called: number;
}

export interface HeldWon {
  held: number;
  won: number;
}

/** The asked source, also when it brought no leads in this range (then it isn't in `sources`). */
export interface ReportSourceInfo {
  code: string;
  /** Null: the code names no campaign, team source or system source (deleted, mistyped link). */
  name: string | null;
  group: SourceGroup;
  leads: number;
}

export type ReportFunnel =
  | {
      start: 'lead';
      end: FunnelEnd;
      source: string | null;
      source_info: ReportSourceInfo | null;
      steps: LeadSteps;
      /** The called leads (`steps.called`) by their next step; `won` reached the end. */
      branches: Record<LeadBranch, { leads: number; won: number }>;
    }
  | {
      start: 'consultation';
      end: FunnelEnd;
      kind: string | null;
      in_person: HeldWon;
      online: HeldWon;
      /** Every consultation held; `won` counts people (one who signed after two sessions is one). */
      all: { held: number; people: number; won: number };
    };

export interface ReportSource {
  code: string;
  name: string;
  group: SourceGroup;
  /** Leads from it in this range. */
  leads: number;
}

/** 4A's buckets of days from the first touch, in order (≤۷ روز … بیش از ۲ سال). */
export const JOURNEY_BUCKETS = [
  'week',
  'month',
  'quarter',
  'half',
  'year',
  'two_years',
  'more',
] as const;
export type JourneyBucket = (typeof JOURNEY_BUCKETS)[number];
export const TOUCH_KINDS = ['calls', 'messages', 'consultations', 'incoming', 'visits'] as const;
export type TouchKind = (typeof TOUCH_KINDS)[number];

/**
 * The contracts won in the range, from the first touch and the last lead (4A), and their touches
 * (4B). Medians and «typical» averages (the mean inside the upper Tukey fence) are null with no
 * contracts.
 */
export interface Journey {
  count: number;
  first_touch: {
    /** `outliers`: of `count`, those past the fence (drawn striped). */
    buckets: { key: JourneyBucket; count: number; outliers: number }[];
    median_days: number | null;
    typical_days: number | null;
    median_bucket: JourneyBucket | null;
    outliers: {
      count: number;
      /** The fence in days; null with no outliers. */
      over_days: number | null;
      customers: { id: number; name: string; days: number }[];
    };
  };
  last_lead: { median_days: number | null; typical_days: number | null };
  touches: {
    /** 0…10, the last «10 or more». */
    histogram: { touches: number; count: number }[];
    median: number | null;
    typical: number | null;
    /** Per contract; `incoming` null until calls are stored. */
    mix: Record<TouchKind, number | null>;
    unanswered_avg: number | null;
  };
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
  /** The way to the range's contracts (4A, 4B; lang `api/sales/v1/journey.py`). */
  journey: Journey;
  /** Currencies left out of the money above for want of an exchange rate. */
  missing_rates: string[];
  /** The other range with the same filters, its `days` with their own dates (aligned by position);
   * null unless `compare` was asked. */
  compare: ComparedReport | null;
  /** These numbers (or the compared range's) are the last ones built, at `built_at`, while lang
   * builds newer ones. */
  stale: boolean;
  built_at: string;
}

/** The compared range: the same numbers, without a source picker of its own. */
export type ComparedReport = Omit<SalesReport, 'compare' | 'sources' | 'stale' | 'built_at'>;

/** Today on this device's calendar, `YYYY-MM-DD`. */
export const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const todayOf = () => today();

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KINDS: readonly KindChoice[] = ['in_person', 'online', 'split'];
// A source code as Django makes them: `k<id>`, `c<id>` or a system source's name.
const SOURCE = /^[a-z][a-z0-9_]{0,63}$/;

export const DEFAULT_FILTER: ReportFilter = {
  period: 'month',
  from: '',
  to: '',
  start: 'lead',
  source: '',
  kind: '',
  end: 'contract',
  compare: '',
  cfrom: '',
  cto: '',
};

/** The longest custom range lang answers (`range_too_long` past it). */
export const MAX_RANGE_DAYS = 366;

/** Days from `from` to `to`, both counted. */
export const daysIn = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/** A real calendar day as `YYYY-MM-DD` (no 30 February, no month 13). */
export function isDay(value: string) {
  if (!DAY.test(value)) return false;
  const [year = 0, month = 0, day = 0] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export type RangeProblem = 'invalid' | 'reversed' | 'futureStart' | 'tooLong';

/**
 * Why lang would refuse this custom range, checked before asking: both days real, in order, the
 * first not after today (Tehran's, as the panel's clock is) and at most a year. A later last day
 * is fine: lang stops at today.
 */
export function rangeProblem(
  filter: Pick<ReportFilter, 'period' | 'from' | 'to'>,
  today = todayOf(),
): RangeProblem | null {
  if (filter.period !== 'range') return null;
  if (!isDay(filter.from) || !isDay(filter.to)) return 'invalid';
  if (filter.from > filter.to) return 'reversed';
  if (filter.from > today) return 'futureStart';
  return daysIn(filter.from, filter.to) > MAX_RANGE_DAYS ? 'tooLong' : null;
}

/** Why lang would refuse the compared range, by the same rules as the report's own. */
export const compareProblem = (filter: Pick<ReportFilter, 'compare' | 'cfrom' | 'cto'>) =>
  filter.compare === 'range'
    ? rangeProblem({ period: 'range', from: filter.cfrom, to: filter.cto })
    : null;

/** A custom range longer than lang serves: the page asks for a shorter one instead of loading. */
export const tooLong = (filter: Pick<ReportFilter, 'period' | 'from' | 'to'>) =>
  rangeProblem(filter) === 'tooLong';

/** The view from the page address; anything unknown falls back to the default. */
export function reportFilterOf(params: URLSearchParams): ReportFilter {
  const asked = params.get('period');
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  // A custom range stays one even when its days are wrong: the page says why, not another report.
  const ranged = asked === 'range';
  const period: ReportPeriod = ranged
    ? 'range'
    : (REPORT_PERIODS.find((value) => value === asked) ?? 'month');
  const start: FunnelStart = params.get('start') === 'consultation' ? 'consultation' : 'lead';
  const source = params.get('source') ?? '';
  const kind = params.get('kind') ?? '';
  const end = params.get('end');
  const compare = COMPARES.find((value) => value === params.get('compare')) ?? '';
  return {
    period,
    from: ranged ? from : '',
    to: ranged ? to : '',
    start,
    source: start === 'lead' && SOURCE.test(source) ? source : '',
    kind: start === 'consultation' ? (KINDS.find((value) => value === kind) ?? '') : '',
    end: FUNNEL_ENDS.find((value) => value === end) ?? 'contract',
    compare,
    cfrom: compare === 'range' ? (params.get('cfrom') ?? '') : '',
    cto: compare === 'range' ? (params.get('cto') ?? '') : '',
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
    end: filter.end === 'contract' ? null : filter.end,
    compare: filter.compare || null,
    cfrom: filter.compare === 'range' ? filter.cfrom : null,
    cto: filter.compare === 'range' ? filter.cto : null,
  };
}

function queryString(filter: ReportFilter) {
  const search = new URLSearchParams({ period: filter.period });
  for (const [key, value] of Object.entries(reportSearchOf(filter)))
    if (value && key !== 'period') search.set(key, value);
  return search.toString();
}

export const REPORT_API = `${MANAGER_API}/report/`;

/** lang refused the reader (401/403): what they saw before is no longer theirs to see. */
export const isRefused = (error: unknown): error is ApiError =>
  error instanceof ApiError && (error.status === 401 || error.status === 403);

/** lang is building this view's first numbers (202 `report_building`): ask again shortly. */
export class ReportBuilding extends Error {
  constructor(
    readonly retryAfter: number,
    /** The view being built: its wait is measured from its first 202. */
    readonly view: string,
  ) {
    super('report_building');
  }
}

/** lang's worker failed to build the numbers (500 `report_failed`): asking again soon won't help. */
export const isBuildFailed = (error: unknown): error is ApiError =>
  error instanceof ApiError &&
  error.status === 500 &&
  (error.body as { code?: unknown } | null)?.code === 'report_failed';

/**
 * How long a build is waited for: lang's job may wait in the queue, then runs up to its 120 s
 * soft limit (its queries stop at 110 s and the failure is told as `report_failed`); a job lost
 * with its worker is queued again when its 180 s lease ends (lang `api/sales/tasks.py`). Four
 * minutes cover the queue, the run and one such re-queue; past them the page says it's busy.
 */
export const BUILD_WAIT_MS = 240_000;
/** Polls 1, 2, 3, 4, then every 5 s (lang's `Retry-After` is 1). */
const BUILD_POLL_MAX_S = 5;
// When each view's build was first answered 202 in the current load.
const buildingSince = new Map<string, number>();

/** Whether to ask again for a view lang is still building, else for any other failure. */
export function keepPolling(failureCount: number, error: unknown) {
  if (isBuildFailed(error)) return false;
  if (!(error instanceof ReportBuilding)) return retryRule(failureCount, error);
  if (failureCount === 0 || !buildingSince.has(error.view))
    buildingSince.set(error.view, Date.now());
  return Date.now() - (buildingSince.get(error.view) ?? 0) < BUILD_WAIT_MS;
}

export const pollDelay = (attempt: number, error: unknown) =>
  error instanceof ReportBuilding
    ? Math.min(Math.max(error.retryAfter, attempt + 1), BUILD_POLL_MAX_S) * 1000
    : retryDelayRule(attempt, error);

/**
 * One view's report. The consultation kind only picks what the funnel shows (lang sends both kinds
 * either way), so it isn't part of the request. No placeholder: while another view loads, its
 * sections wait rather than show the last view's numbers under the new filter's title.
 * lang never builds a report in the request (BACKEND.md): a first build answers 202 and is polled
 * (the query stays pending, so the skeleton stays) for BUILD_WAIT_MS; a failed build stops it at
 * once. The page polls stale numbers (`staleReport.ts`). The same GET is the poll, so there is no
 * job to name or guess.
 */
export const salesReportQuery = (filter: ReportFilter) => {
  const asked: ReportFilter = { ...filter, kind: '' };
  const view = queryString(asked);
  return queryOptions({
    queryKey: [...MANAGER_KEY, 'report', asked],
    queryFn: async ({ signal }) => {
      const { ok, status, data, requestId, retryAfter } = await request(
        `${API_BASE}${REPORT_API}?${view}`,
        { signal },
      );
      if (status === 202) throw new ReportBuilding(retryAfter || 1, view);
      if (!ok) throw new ApiError(status, data, requestId, retryAfter);
      return data as SalesReport;
    },
    enabled: !rangeProblem(filter) && !compareProblem(filter),
    retry: keepPolling,
    retryDelay: pollDelay,
  });
};

/** The routes' data: the address's view, none for a range lang refuses. */
export function reportPageQuery(search: URLSearchParams) {
  const filter = reportFilterOf(search);
  return !rangeProblem(filter) && !compareProblem(filter) && salesReportQuery(filter);
}

/** The same view as a spreadsheet (lang `manager/report/export/`), built from the parsed filter only. */
export const reportExportHref = (filter: ReportFilter) =>
  `${API_BASE}${MANAGER_API}/report/export/?${queryString(filter)}`;

/** `part / whole`, or null when there is nothing to divide by (shown as «—»). */
export const rate = (part: number, whole: number) => (whole > 0 ? part / whole : null);
