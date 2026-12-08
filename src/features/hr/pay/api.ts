import { queryOptions } from '@tanstack/react-query';
import { api, API_BASE } from '@/lib/api/client';
import { fromCalendar, toCalendar } from '@/lib/calendar';
import type { Face } from '@/lib/face/api';
import { HR_API, HR_KEY, type Team } from '../api';

/**
 * «حقوق و KPI»: the KPIs (for everyone, a position, a team or one person; measured by the system
 * or entered by hand), the month's values, the reward and penalty rules, how pay is worked out
 * (KPI bonus, penalty cap, insurance, tax brackets) and a month's pay with its slips. Django:
 * `api/hr/v1/` (`kpi.py`, `pay.py`; lang `human_resource/pay.py`, `metrics.py`, `calculators.py`). Months are Persian (`year`, `month` 1–12) whatever the user's
 * calendar; a final month's slips and results no longer change.
 */
export const PAY_KEY = [...HR_KEY, 'pay'] as const;

export interface PayMonth {
  year: number;
  month: number;
}

/** The Persian month `shift` months from this one. */
export function payMonth(shift = 0): PayMonth {
  const today = toCalendar(new Date(), 'persian');
  const index = today.year * 12 + (today.month - 1) + shift;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** The month's first day, for naming it in the user's language. */
export const firstDayOf = ({ year, month }: PayMonth) =>
  fromCalendar({ year, month, day: 1 }, 'persian');

export const monthQuery = ({ year, month }: PayMonth) =>
  `year=${String(year)}&month=${String(month)}`;

export type Scope = 'all' | 'position' | 'team' | 'person';

/** Who a KPI or a pay rule is for. */
export interface Scoped {
  scope: Scope;
  position: number | null;
  /** A team's name (`teams` in the HR options). */
  team: string | null;
  staff: { id: number; name: string } | null;
}

export type Direction = 'higher' | 'lower';

export interface Kpi extends Scoped {
  id: number;
  name: string;
  /** Who measures it (`kpi-catalog`); `manual`: entered by hand. */
  metric: string;
  params: Record<string, unknown>;
  direction: Direction;
  /** Reaching it is 100%. */
  target: number;
  /** The value worth 0%; null: 0. */
  worst: number | null;
  /** The most a KPI can score, in percent. */
  cap: number;
  weight: number;
  unit: string;
  /** Shown, but not counted in the score (nor pay) yet. */
  trial: boolean;
}

export interface Metric {
  key: string;
  label: string;
  unit: string;
  direction: Direction;
  group: string;
  automatic: boolean;
}

export interface Calculator {
  key: string;
  label: string;
}

export interface KpiCatalog {
  metrics: Metric[];
  calculators: Calculator[];
}

export const MANUAL = 'manual';

export interface PersonRef {
  id: number;
  name: string;
  face: Face | null;
}

export interface ResultDetail {
  value: number;
  /** What the system measured; null for a manual KPI. */
  measured: number | null;
  /** `override`: measured, then changed by hand (`note` says why). */
  source: 'manual' | 'auto' | 'override';
  note: string;
  /** A few words behind a measured value (late days, "12/14"). */
  evidence: string[];
  /** The KPI's score for this value, in percent. */
  part: number | null;
}

export interface ResultRow {
  staff: PersonRef;
  position: number | null;
  /** The KPIs that apply to this person this month. */
  kpis: number[];
  /** KPI id → result. */
  results: Record<string, number>;
  details: Record<string, ResultDetail>;
  /** Percent; null with no result yet. */
  score: number | null;
  /** The position's KPIs with no result. */
  missing: number;
}

export type DisputeStatus = 'open' | 'accepted' | 'rejected';

/** A person's objection to one of their values in a closed month, and HR's answer. */
export interface Dispute {
  id: number;
  staff: PersonRef;
  kpi: { id: number; name: string; unit: string };
  text: string;
  /** The value objected to. */
  value: number | null;
  status: DisputeStatus;
  answer: string;
  /** The value it was changed to, when accepted with one. */
  new_value: number | null;
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
}

/**
 * A month closed for review: no longer measured, and people can object until `disputes_until`
 * (a date, inclusive). Pay can't be made final while an objection is open.
 */
export interface MonthReview {
  closed: boolean;
  closed_at: string | null;
  closed_by: string | null;
  disputes_until: string | null;
}

export interface KpiResults extends PayMonth, MonthReview {
  /** The month's pay is final: results no longer change. */
  final: boolean;
  disputes: Dispute[];
  kpis: Kpi[];
  rows: ResultRow[];
}

export interface TaxBracket {
  /** The top of the bracket in Tomans; null: everything above. */
  upto: number | null;
  rate: number;
}

export interface PaySettings {
  kpi_bonus_percent: number;
  kpi_affects_pay: boolean;
  insurance_percent: number;
  tax_brackets: TaxBracket[];
  /** The most penalties take in a month, in percent of the base; null: no cap. */
  penalty_cap_percent: number | null;
  /** Days staff have to object once the month is shown to them. */
  objection_days: number;
}

export type Effect = 'reward' | 'penalty';
export type Basis = 'score' | 'kpi' | 'calculator';

export interface RuleStep {
  /** null: from anything. */
  from: number | null;
  /** Not included; null: no limit. */
  to: number | null;
  amount: number;
}

export interface PayRule extends Scoped {
  id: number;
  name: string;
  effect: Effect;
  /** What it reads: the KPI score (percent), one KPI's value, or a calculator's amount. */
  basis: Basis;
  kpi: number | null;
  calculator: string;
  method: 'steps' | 'per_unit';
  steps: RuleStep[];
  /** `per_unit`: for each unit above `above`. */
  amount: number;
  above: number;
  /** Nothing below this value; null: no limit. */
  minimum?: number | null;
  amount_unit: 'toman' | 'percent';
  /** A team's (or everyone's) value together, the same for all of them. */
  pooled: boolean;
  /** Shown on the slip, not paid. */
  trial: boolean;
  /** On the plans list: what it gave on last month's slips (null: last month's pay wasn't worked out). */
  last_month?: number | null;
}

/**
 * `rule`: worked out from a rule (again with the slip). The others are added by hand and kept:
 * overtime, a bonus and a correction of a paid month count before tax; an advance and another
 * deduction come off what is left.
 */
export type LineKind = 'rule' | 'overtime' | 'bonus' | 'advance' | 'deduction' | 'correction';
export const HAND_KINDS = ['overtime', 'bonus', 'advance', 'deduction'] as const;
export type HandKind = (typeof HAND_KINDS)[number];

export interface SlipLine {
  id?: number;
  kind?: LineKind;
  label: string;
  /** Plus: a reward; minus: a penalty. */
  amount: number;
  detail: string;
  trial: boolean;
  /** The rule the line came from (null: by hand, or the penalty cap's refund; absent in older answers). */
  rule?: number | null;
}

export interface Slip {
  id: number;
  staff: PersonRef;
  position: string | null;
  personnel_code: string;
  insured: boolean;
  base: number;
  /** The part of `base` on the contract and insurance list (insurance and tax come from it alone); null: all of it. */
  official: number | null;
  /** Paid on the official list (the official part less insurance and tax); the rest of `net` is paid on top. */
  official_net: number;
  kpi_score: number | null;
  kpi_bonus: number;
  addition: number;
  addition_note: string;
  /** The month's rewards less penalties (trial lines left out). */
  adjustment: number;
  lines: SlipLine[];
  gross: number;
  insurance: number;
  tax: number;
  deduction: number;
  deduction_note: string;
  /** What the lines added by hand after tax take (an advance, another deduction). */
  after_tax: number;
  rewards_total?: number;
  deductions_total?: number;
  net: number;
  /** When the person first opened it in «من» (once the month was shown to staff). */
  seen_at: string | null;
}

export type Totals = Pick<
  Slip,
  | 'base'
  | 'kpi_bonus'
  | 'addition'
  | 'adjustment'
  | 'gross'
  | 'insurance'
  | 'tax'
  | 'deduction'
  | 'after_tax'
  | 'rewards_total'
  | 'deductions_total'
  | 'net'
>;

export interface Payroll extends PayMonth {
  /** null: the month's pay isn't started. */
  id: number | null;
  status: 'draft' | 'final' | null;
  finalized_at: string | null;
  finalized_by: string | null;
  slips: Slip[];
  /** How many have opened their slip in «من». */
  seen: number;
  totals: Totals;
}

/** The accountant's spreadsheet of a month's payments (CSV). */
export const payrollExportUrl = (id: number) =>
  `${API_BASE}${HR_API}/payroll/${String(id)}/export/`;

export interface SlipDetail extends Slip, PayMonth {
  status: 'draft' | 'final';
}

export const kpisQuery = queryOptions({
  queryKey: [...PAY_KEY, 'kpis'],
  queryFn: ({ signal }) => api<{ kpis: Kpi[] }>(`${HR_API}/kpis/`, { signal }),
});

export const catalogQuery = queryOptions({
  queryKey: [...PAY_KEY, 'catalog'],
  queryFn: ({ signal }) => api<KpiCatalog>(`${HR_API}/kpi-catalog/`, { signal }),
  staleTime: 5 * 60_000,
});

export const rulesQuery = queryOptions({
  queryKey: [...PAY_KEY, 'rules'],
  queryFn: ({ signal }) => api<{ rules: PayRule[] }>(`${HR_API}/pay-rules/`, { signal }),
});

export const resultsQuery = (month: PayMonth) =>
  queryOptions({
    queryKey: [...PAY_KEY, 'results', month.year, month.month],
    queryFn: ({ signal }) =>
      api<KpiResults>(`${HR_API}/kpi-results/?${monthQuery(month)}`, { signal }),
  });

export const paySettingsQuery = queryOptions({
  queryKey: [...PAY_KEY, 'settings'],
  queryFn: ({ signal }) => api<PaySettings>(`${HR_API}/pay-settings/`, { signal }),
});

export const payrollQuery = (month: PayMonth) =>
  queryOptions({
    queryKey: [...PAY_KEY, 'payroll', month.year, month.month],
    queryFn: ({ signal }) => api<Payroll>(`${HR_API}/payroll/?${monthQuery(month)}`, { signal }),
  });

export type KpiInput = Omit<Kpi, 'id' | 'staff' | 'params'> & { staff: number | null };

export interface ResultInput {
  staff: number;
  kpi: number;
  /** null: remove a manual value, or go back to the measured one. */
  result: number | null;
  /** Why a measured value changes. */
  note?: string;
}

export interface AnswerInput {
  id: number;
  accept: boolean;
  answer: string;
  /** Accepting with a value changes the person's value to it. */
  value: number | null;
}

export type RuleInput = Omit<PayRule, 'id' | 'staff'> & { staff: number | null };

/**
 * A group's score plan («برنامه‌ی امتیاز», lang `api/hr/v1/plans.py`): the KPIs of exactly that
 * group (its goals), one reward on the score and at most one penalty on a goal where less is
 * better. Other rules of the group (`others`, such as a commission) are kept as they are.
 */
export interface Plan extends Scoped {
  /** `all`, `position:<id>`, `team:<name>` or `person:<id>`. */
  key: string;
  /** A position's or person's name; empty for everyone or a team. */
  name: string;
  /** Active people in the group. */
  people: number;
  goals: Kpi[];
  /** `amount` × 100 percent of the base at a full score; nothing under `minimum`. */
  reward: PayRule | null;
  /** `amount` Tomans for each unit of `kpi` over `above` (the goal's target). */
  penalty: PayRule | null;
  others: PayRule[];
  /**
   * KPIs of weight 0: measured only for a rule (a penalty «افزودن» made), never in the score and
   * never a goal. Absent before lang's phase 3.
   */
  measured?: Kpi[];
  /** The sales commission is paid to the group (its rule). */
  commission: boolean;
  /** «اگر کل گروه به `at_least` برسد، به هر نفر `amount` تومان» on goal `goal` (an index). */
  team_bonus: TeamBonus | null;
  /** What the commission and the team bonus gave last month (null: none, or no pay then). */
  commission_last_month?: number | null;
  team_bonus_last_month?: number | null;
  /** Every goal on trial: shown, not paid. */
  trial: boolean;
}

export interface TeamBonus {
  goal: number;
  at_least: number;
  amount: number;
}

export interface GoalInput extends Omit<KpiInput, keyof Scoped | 'trial'> {
  id: number | null;
  params: Record<string, unknown>;
  /** This goal alone on trial; left out: the plan's `trial`. */
  trial?: boolean | null;
}

export interface PlanInput {
  scope: Scope;
  position: number | null;
  team: string | null;
  staff: number | null;
  goals: GoalInput[];
  /** null: no reward. */
  reward: { percent: number; minimum: number | null } | null;
  /** `goal`: index in `goals`. */
  penalty: { goal: number; amount: number } | null;
  /** Left out: kept as it is. */
  commission?: boolean;
  team_bonus?: TeamBonus | null;
  trial: boolean;
}

/** The plan worked out on last month's values of the group's active people. */
export interface PlanPreview extends PayMonth {
  people: {
    staff: { id: number; name: string };
    score: number | null;
    reward: number;
    penalty: number;
    /** Goal index → value. */
    values: Record<string, number>;
  }[];
  /** The group's mean value of each goal (null: nothing measured). */
  averages: (number | null)[];
  score: number | null;
  /** Rewards less penalties for everyone. */
  cost: number;
}

export const plansQuery = queryOptions({
  queryKey: [...PAY_KEY, 'plans'],
  queryFn: ({ signal }) => api<{ plans: Plan[] }>(`${HR_API}/kpi-plans/`, { signal }),
});

export const planPreviewQuery = (body: PlanInput) =>
  queryOptions({
    queryKey: [...PAY_KEY, 'plan-preview', body],
    queryFn: ({ signal }) =>
      api<PlanPreview>(`${HR_API}/kpi-plans/preview/`, { method: 'POST', body, signal }),
  });

// «نویسنده‌ها»: what a writer earns per delivered order (lang `api/hr/v1/writers.py`, the model
// `finance.WriterRate`). Finance prices and pays a month's orders with them (its «پرداختنی‌ها»).

export interface WriterRate {
  id: number;
  /** Null: the kind's default. */
  writer: { id: number; name: string } | null;
  kind: string;
  amount: number;
  starts: string;
  by: string;
  at: string;
}

export interface WriterRatesData {
  rates: WriterRate[];
  writers: { id: number; name: string }[];
  kinds: { value: string; label: string }[];
}

export const writerRatesQuery = queryOptions({
  queryKey: [...PAY_KEY, 'writer-rates'],
  queryFn: ({ signal }) => api<WriterRatesData>(`${HR_API}/writer-rates/`, { signal }),
});

/**
 * One person's pay at a glance (`staff/<id>/pay/`, the staff list's side panel): the salary in its two
 * parts and a change set for a later day, every KPI and rule that applies in the month with where it
 * comes from (`scope`), what each gave that month (`month_amount`, null before the month's pay is worked
 * out), the settings' KPI bonus while it is on, the penalty cap and the month's slip.
 */
export interface PersonPay extends PayMonth {
  staff: {
    id: number;
    name: string;
    position: { id: number; name: string } | null;
    team: string | null;
  };
  salary: {
    total: number;
    official: number | null;
    has_insurance: boolean;
    next: { amount: number; official: number | null; effective: string; note: string } | null;
  };
  score: number | null;
  kpis: (Kpi & { value: number | null; part: number | null; share: number })[];
  rules: (PayRule & { month_amount: number | null })[];
  kpi_bonus: { percent: number; amount: number | null } | null;
  penalty_cap_percent: number | null;
  slip: (Slip & { status: 'draft' | 'final' }) | null;
}

export const personPayQuery = (id: number, month: PayMonth) =>
  queryOptions({
    queryKey: [...PAY_KEY, 'person', id, month.year, month.month],
    queryFn: ({ signal }) =>
      api<PersonPay>(`${HR_API}/staff/${String(id)}/pay/?${monthQuery(month)}`, { signal }),
  });

/** Which part of a salary a change for many people moves. */
export type SalaryPart = 'total' | 'official' | 'extra';

export interface BulkSalaryInput {
  staff: number[];
  part: SalaryPart;
  percent: number | null;
  amount: number | null;
  round_to: number;
  /** ISO day. */
  effective: string;
  note: string;
  /**
   * On a save: each person's salary the preview started from (staff id → total); someone's
   * changed since → 409 `changed`.
   */
  expect?: Record<string, number | null>;
  dry_run: boolean;
}

export interface BulkSalaryResult {
  rows: {
    staff: { id: number; name: string };
    /** What is in force on `effective` (a change set before it counts). */
    before: { total: number | null; official: number | null };
    after: { total: number; official: number | null };
    /** A change already set after `effective`: it replaces this one from its own day. */
    later?: { amount: number; official: number | null; effective: string } | null;
  }[];
  /** What the month's salaries grow by, all together. */
  difference: number;
  saved: boolean;
}

export interface BulkLineInput extends PayMonth {
  staff: number[];
  kind: HandKind;
  amount: number;
  note: string;
  /** The line's name on the slip; empty: the kind's own. */
  label: string;
  /** An advance paid back over this many months from the next one (a staff loan); 1: off this slip. */
  instalments?: number;
  dry_run: boolean;
}

export interface BulkLineResult {
  /** `found`: has pay that month, so gets the line. */
  rows: { staff: { id: number; name: string }; found: boolean }[];
  /** The month's pay: `draft`, or `new` before it is started. */
  state?: 'draft' | 'new';
  instalments?: number;
  /** Each month's instalment, and the day the first comes off (ISO); null without instalments. */
  instalment?: number | null;
  loan_from?: string | null;
  saved: boolean;
}

/** What «افزودن» adds to one or more groups each month: a KPI, a reward on the score, a penalty. */
export type ComposeKind = 'kpi' | 'reward' | 'penalty';

export interface ComposeInput {
  kind: ComposeKind;
  scope: Scope;
  positions: number[];
  teams: string[];
  staff: number[];
  /** Empty: the number's own name (needed for a number entered by hand). */
  name: string;
  /** Shown but not counted in the score or paid. */
  trial: boolean;
  kpi?: { metric: string; target: number; weight: number; params?: Record<string, unknown> };
  /** `percent` of the base at a full score; nothing under `minimum` (a score percent). */
  reward?: { percent: number; minimum: number | null };
  /** `amount` Tomans for each unit of `metric` over `free` a month. */
  penalty?: { metric: string; free: number; amount: number; params?: Record<string, unknown> };
  dry_run: boolean;
}

/** Who it reaches and what it would have meant on last month's numbers (`year`, `month`). */
export interface ComposeResult extends PayMonth {
  kind: ComposeKind;
  /** The first month it counts in (`YYYY-MM`, Persian); null: every month that isn't final. */
  starts: string | null;
  /** The picked groups' names ('' is everyone, a team is its key). */
  groups: string[];
  people: {
    staff: { id: number; name: string };
    position: string | null;
    team: Team | null;
    /** Last month's value (the score for a reward). */
    value: number | null;
    /** A KPI's share of the person's score, percent. */
    share: number | null;
    /** A reward (+) or penalty (−) in Tomans; null for a KPI. */
    amount: number | null;
  }[];
  count: number;
  /** Rewards less penalties for everyone; null for a KPI. */
  cost: number | null;
  trial: boolean;
  /** Groups that have it already (saving gives 409 `exists`). */
  exists: string[];
  saved: boolean;
}

export const composePreviewQuery = (body: Omit<ComposeInput, 'dry_run'>) =>
  queryOptions({
    queryKey: [...PAY_KEY, 'compose-preview', body],
    queryFn: ({ signal }) =>
      api<ComposeResult>(`${HR_API}/kpi-plans/add/`, {
        method: 'POST',
        body: { ...body, dry_run: true },
        signal,
      }),
  });

/** What a salary change for many people would give each (nothing saved). */
export const bulkSalaryPreviewQuery = (body: Omit<BulkSalaryInput, 'dry_run'>) =>
  queryOptions({
    queryKey: [...PAY_KEY, 'salary-preview', body],
    queryFn: ({ signal }) =>
      api<BulkSalaryResult>(`${HR_API}/salary-changes/`, {
        method: 'POST',
        body: { ...body, dry_run: true },
        signal,
      }),
  });

/** Who a line for many people would reach (nothing saved). */
export const bulkLinesPreviewQuery = (body: Omit<BulkLineInput, 'dry_run'>) =>
  queryOptions({
    queryKey: [...PAY_KEY, 'lines-preview', body],
    queryFn: ({ signal }) =>
      api<BulkLineResult>(`${HR_API}/payslip-lines/bulk/`, {
        method: 'POST',
        body: { ...body, dry_run: true },
        signal,
      }),
  });

/** A group's plan key (`planPath`): `all`, `position:<id>`, `team:<name>`, `person:<id>`. */
export function planKeyOf(item: Scoped): string {
  switch (item.scope) {
    case 'all':
      return 'all';
    case 'position':
      return `position:${String(item.position)}`;
    case 'team':
      return `team:${item.team ?? ''}`;
    case 'person':
      return `person:${String(item.staff?.id)}`;
  }
}
