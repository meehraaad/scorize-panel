import { http, HttpResponse } from 'msw';
import type { ChangePreview } from '@/features/hr/calc/changeApi';
import type { CalcExtras, CalcMonthRow } from '@/features/hr/calc/model';
import type { MyMonth } from '@/features/hr/me/api';
import type { MyInfo } from '@/features/hr/profileApi';
import type {
  Dispute,
  Kpi,
  KpiCatalog,
  KpiResults,
  PayMonth,
  PayRule,
  Plan,
  PlanInput,
  PlanPreview,
  Scoped,
  PaySettings,
  Payroll,
  ResultDetail,
  LineKind,
  ResultInput,
  Slip,
  SlipLine,
  Totals,
  WriterRate,
} from '@/features/hr/pay/api';
import { firstDayOf, payMonth } from '@/features/hr/pay/api';
import { toValue } from '@/lib/calendar';
import { formsToReview, hrAllowed, payStaff } from './hr';
import { forbidden, notFound, storage } from './session';

/**
 * Fake «حقوق و KPI» (lang `api/hr/v1/pay.py`, `kpi.py`, `human_resource/pay.py`): the sales rep
 * position (2) has two manual KPIs, «تماس موفق» (target 300, weight 3) and «قرارداد» (target 8,
 * weight 1); no values, no rules and no month of pay yet. Works scores, reward and penalty lines
 * and pay out the way Django does. An automatic KPI measures `MEASURED` for everyone (evidence
 * "8/10") when the month is measured again. A month can be closed for review; then each staff user
 * (2, 3, 4, 6 in src/mocks/handlers.ts) sees «من» as «علی رضایی» (staff 1, a sales rep) and can
 * object until its last day.
 */
const API = '/api/hr/v1';

interface MockSlip extends Pick<
  Slip,
  'addition' | 'addition_note' | 'deduction' | 'deduction_note'
> {
  id: number;
  staff: number;
  /** Lines added by hand (kept when the month is worked out again). */
  hand?: (SlipLine & { id: number; kind: LineKind })[];
  seen_at?: string | null;
}

interface MockMonth extends PayMonth {
  id: number;
  status: 'draft' | 'final';
  finalized_at: string | null;
  slips: MockSlip[];
}

function manualKpi(id: number, name: string, target: number, weight: number, unit: string): Kpi {
  return {
    id,
    name,
    metric: 'manual',
    params: {},
    direction: 'higher',
    target,
    worst: null,
    cap: 100,
    weight,
    unit,
    trial: false,
    scope: 'position',
    position: 2,
    team: null,
    staff: null,
  };
}

const DEFAULT_SETTINGS: PaySettings = {
  kpi_bonus_percent: 20,
  kpi_affects_pay: true,
  insurance_percent: 7,
  tax_brackets: [
    { upto: 24_000_000, rate: 0 },
    { upto: 30_000_000, rate: 10 },
    { upto: 38_000_000, rate: 15 },
    { upto: 50_000_000, rate: 20 },
    { upto: 66_666_667, rate: 25 },
    { upto: null, rate: 30 },
  ],
  penalty_cap_percent: 10,
  objection_days: 3,
};

const MEASURED = 80;

const CATALOG: KpiCatalog = {
  metrics: [
    {
      key: 'manual',
      label: 'ورود دستی',
      unit: '',
      direction: 'higher',
      group: 'manual',
      automatic: false,
    },
    {
      key: 'attendance.late_days',
      label: 'روزهای دیرکرد',
      unit: 'روز',
      direction: 'lower',
      group: 'attendance',
      automatic: true,
    },
    {
      key: 'tasks.on_time_percent',
      label: 'کارهای سر وقت',
      unit: '٪',
      direction: 'higher',
      group: 'tasks',
      automatic: true,
    },
  ],
  calculators: [{ key: 'sales.commission', label: 'پورسانت فروش' }],
};

interface MockResult {
  value: number;
  measured: number | null;
  source: ResultDetail['source'];
  note: string;
}

let nextId = 100;
/** «نویسنده‌ها» (lang `api/hr/v1/writers.py`): Mina has her own SOP rate. */
let rates: WriterRate[] = [];
let kpis: Kpi[] = [];
let rules: PayRule[] = [];
let results = new Map<string, MockResult>();
let settings: PaySettings = DEFAULT_SETTINGS;
let months: MockMonth[] = [];
let reviews = new Map<string, { closed_at: string; disputes_until: string }>();
let disputes: (Omit<Dispute, 'staff' | 'kpi'> & PayMonth & { staff: number; kpi: number })[] = [];

const STAFF_USERS = new Set([2, 3, 4, 6]);
const monthKey = (month: PayMonth) => `${String(month.year)}:${String(month.month)}`;

export function resetHrPayMocks() {
  rates = [
    {
      id: 1,
      writer: null,
      kind: 'sop',
      amount: 4_000_000,
      starts: '2025-01-01',
      by: 'امیر',
      at: '2025-01-01T08:00:00Z',
    },
    {
      id: 2,
      writer: { id: 41, name: 'مینا نویسنده' },
      kind: 'sop',
      amount: 5_000_000,
      starts: '2025-06-01',
      by: 'امیر',
      at: '2025-06-01T08:00:00Z',
    },
    {
      id: 3,
      writer: null,
      kind: 'cv',
      amount: 1_500_000,
      starts: '2025-01-01',
      by: 'امیر',
      at: '2025-01-01T08:00:00Z',
    },
  ];
  kpis = [manualKpi(1, 'تماس موفق', 300, 3, 'تماس'), manualKpi(2, 'قرارداد', 8, 1, 'قرارداد')];
  rules = [];
  results = new Map();
  settings = structuredClone(DEFAULT_SETTINGS);
  months = [];
  reviews = new Map();
  disputes = [];
}
resetHrPayMocks();

const resultKey = (month: PayMonth, staff: number, kpi: number) =>
  [month.year, month.month, staff, kpi].join(':');

function monthOf(url: string): PayMonth {
  const params = new URL(url).searchParams;
  return { year: Number(params.get('year')), month: Number(params.get('month')) };
}

type Person = ReturnType<typeof payStaff>[number];

function appliesTo(item: Pick<Kpi, 'scope' | 'position' | 'team' | 'staff'>, person: Person) {
  switch (item.scope) {
    case 'all':
      return true;
    case 'position':
      return item.position !== null && person.position?.id === item.position;
    case 'team':
      return item.team !== null && person.team === item.team;
    case 'person':
      return item.staff?.id === person.id;
  }
}

/** `KPI.part` in Django. */
function partOf(kpi: Kpi, value: number) {
  const worst = kpi.worst ?? 0;
  let part: number;
  if (kpi.direction === 'lower') {
    part =
      worst <= kpi.target ? (value <= kpi.target ? 1 : 0) : (worst - value) / (worst - kpi.target);
  } else {
    part =
      kpi.target <= worst ? (value >= kpi.target ? 1 : 0) : (value - worst) / (kpi.target - worst);
  }
  return Math.min(Math.max(part, 0), kpi.cap / 100);
}

function mine(month: PayMonth, person: Person) {
  const own = kpis.filter((kpi) => appliesTo(kpi, person));
  const values: Record<string, number> = {};
  const details: Record<string, ResultDetail> = {};
  for (const kpi of own) {
    const row = results.get(resultKey(month, person.id, kpi.id));
    if (!row) continue;
    values[String(kpi.id)] = row.value;
    details[String(kpi.id)] = {
      ...row,
      evidence: row.measured === null ? [] : ['8/10'],
      part: Math.round(partOf(kpi, row.value) * 1000) / 10,
    };
  }
  return { own, values, details };
}

function scoreOf(own: Kpi[], values: Record<string, number>) {
  let total = 0;
  let weights = 0;
  for (const kpi of own) {
    const value = values[String(kpi.id)];
    if (value === undefined || kpi.trial) continue;
    total += partOf(kpi, value) * kpi.weight;
    weights += kpi.weight;
  }
  return weights ? Math.round((total / weights) * 1000) / 10 : null;
}

/** `rule_lines` + `capped` in Django (calculators pay nothing here). */
function linesOf(month: PayMonth, person: Person, score: number | null): SlipLine[] {
  const lines: SlipLine[] = [];
  for (const rule of rules) {
    if (!appliesTo(rule, person) || rule.basis === 'calculator') continue;
    const value =
      rule.basis === 'score'
        ? score
        : (results.get(resultKey(month, person.id, rule.kpi ?? 0))?.value ?? null);
    if (value === null) continue;
    let amount =
      rule.method === 'steps'
        ? (rule.steps.find(
            (step) =>
              (step.from === null || value >= step.from) && (step.to === null || value < step.to),
          )?.amount ?? 0)
        : Math.max(value - rule.above, 0) * rule.amount;
    if (rule.amount_unit === 'percent') amount = (person.salary * amount) / 100;
    amount = Math.round(amount);
    if (amount)
      lines.push({
        label: rule.name,
        amount: rule.effect === 'penalty' ? -amount : amount,
        detail: String(value),
        trial: rule.trial,
        rule: rule.id,
      });
  }
  const penalties = -lines.reduce(
    (sum, line) => sum + (line.amount < 0 && !line.trial ? line.amount : 0),
    0,
  );
  const cap = settings.penalty_cap_percent;
  if (cap !== null && penalties > Math.round((person.salary * cap) / 100)) {
    const limit = Math.round((person.salary * cap) / 100);
    lines.push({
      label: 'سقف تنبیه',
      amount: penalties - limit,
      detail: `${String(cap)}%`,
      trial: false,
      rule: null,
    });
  }
  return lines;
}

function incomeTax(taxable: number) {
  let tax = 0;
  let below = 0;
  for (const row of settings.tax_brackets) {
    const top = row.upto === null ? taxable : Math.min(taxable, row.upto);
    if (top > below) tax += ((top - below) * row.rate) / 100;
    if (row.upto === null || taxable <= row.upto) break;
    below = row.upto;
  }
  return Math.round(tax);
}

function slipOf(month: MockMonth, row: MockSlip): Slip | null {
  const person = payStaff().find((item) => item.id === row.staff);
  if (!person) return null;
  const { own, values } = mine(month, person);
  const score = scoreOf(own, values);
  const base = person.salary;
  const hand = row.hand ?? [];
  const after = hand
    .filter((line) => line.kind === 'advance' || line.kind === 'deduction')
    .reduce((sum, line) => sum - line.amount, 0);
  const before = hand
    .filter((line) => line.kind !== 'advance' && line.kind !== 'deduction')
    .reduce((sum, line) => sum + line.amount, 0);
  const lines = [
    ...linesOf(month, person, score).map((line) => ({ ...line, kind: 'rule' as const })),
    ...hand,
  ];
  const adjustment =
    lines.reduce((sum, line) => sum + (line.trial || line.kind !== 'rule' ? 0 : line.amount), 0) +
    before;
  const bonus =
    settings.kpi_affects_pay && score !== null
      ? Math.round((((base * settings.kpi_bonus_percent) / 100) * score) / 100)
      : 0;
  const gross = Math.max(base + bonus + row.addition + adjustment, 0);
  // Django's `taxed_of`: with an official part, insurance and tax come from it alone
  const official = person.official === null ? null : Math.min(person.official, base);
  const taxed = official === null ? gross : Math.min(official, gross);
  const insurance = person.insured ? Math.round((taxed * settings.insurance_percent) / 100) : 0;
  const tax = incomeTax(Math.max(taxed - insurance, 0));
  const net = gross - insurance - tax - row.deduction - after;
  const rewards_total =
    bonus +
    row.addition +
    lines.reduce((sum, line) => sum + (!line.trial && line.amount > 0 ? line.amount : 0), 0);
  const deductions_total = base + rewards_total - gross + insurance + tax + row.deduction + after;
  return {
    id: row.id,
    staff: { id: person.id, name: person.name, face: person.face },
    position: person.position?.name ?? null,
    personnel_code: person.personnel_code,
    insured: person.insured,
    base,
    official,
    official_net: official === null ? net : Math.max(Math.min(official - insurance - tax, net), 0),
    kpi_score: score,
    kpi_bonus: bonus,
    addition: row.addition,
    addition_note: row.addition_note,
    adjustment,
    lines,
    gross,
    insurance,
    tax,
    deduction: row.deduction,
    deduction_note: row.deduction_note,
    after_tax: after,
    rewards_total,
    deductions_total,
    net,
    seen_at: row.seen_at ?? null,
  };
}

const TOTALS: (keyof Totals)[] = [
  'base',
  'kpi_bonus',
  'addition',
  'adjustment',
  'gross',
  'insurance',
  'tax',
  'deduction',
  'after_tax',
  'rewards_total',
  'deductions_total',
  'net',
];

function payrollOf(month: PayMonth): Payroll {
  const row = months.find((item) => item.year === month.year && item.month === month.month);
  const slips = row ? row.slips.flatMap((slip) => slipOf(row, slip) ?? []) : [];
  const totals = Object.fromEntries(
    TOTALS.map((key) => [key, slips.reduce((sum, slip) => sum + (slip[key] ?? 0), 0)]),
  ) as unknown as Totals;
  return {
    id: row?.id ?? null,
    year: month.year,
    month: month.month,
    status: row?.status ?? null,
    finalized_at: row?.finalized_at ?? null,
    finalized_by: row?.status === 'final' ? 'امیر عابدی' : null,
    slips,
    seen: slips.filter((slip) => slip.seen_at).length,
    totals,
  };
}

const HAND_LABELS: Record<LineKind, string> = {
  rule: 'قاعده',
  overtime: 'اضافه‌کار',
  bonus: 'پاداش دستی',
  advance: 'مساعده',
  deduction: 'کسر دیگر',
  correction: 'اصلاح ماه قبل',
};

function findSlip(id: number) {
  const month = months.find((item) => item.slips.some((slip) => slip.id === id));
  const slip = month?.slips.find((item) => item.id === id);
  return month && slip ? { month, slip } : null;
}

function slipAnswer(month: MockMonth, slip: MockSlip, status = 200) {
  const row = slipOf(month, slip);
  return row
    ? HttpResponse.json(
        { ...row, year: month.year, month: month.month, status: month.status },
        { status },
      )
    : notFound();
}

const isFinal = (month: PayMonth) =>
  months.some(
    (row) => row.year === month.year && row.month === month.month && row.status === 'final',
  );

const isClosed = (month: PayMonth) => reviews.has(monthKey(month));

function reviewOf(month: PayMonth) {
  const review = reviews.get(monthKey(month));
  return {
    closed: review !== undefined,
    closed_at: review?.closed_at ?? null,
    closed_by: review ? 'امیر عابدی' : null,
    disputes_until: review?.disputes_until ?? null,
  };
}

const disputesOf = (month: PayMonth) =>
  disputes.filter((row) => row.year === month.year && row.month === month.month);

function disputeRow(row: (typeof disputes)[number]): Dispute {
  const person = payStaff().find((item) => item.id === row.staff);
  const kpi = kpis.find((item) => item.id === row.kpi);
  return {
    ...row,
    staff: { id: row.staff, name: person?.name ?? '', face: person?.face ?? null },
    kpi: { id: row.kpi, name: kpi?.name ?? '', unit: kpi?.unit ?? '' },
  };
}

function resultsOf(month: PayMonth): KpiResults {
  return {
    ...month,
    ...reviewOf(month),
    disputes: disputesOf(month).map(disputeRow),
    final: isFinal(month),
    kpis,
    rows: payStaff().map((person) => {
      const { own, values, details } = mine(month, person);
      return {
        staff: { id: person.id, name: person.name, face: person.face },
        position: person.position?.id ?? null,
        kpis: own.map((kpi) => kpi.id),
        results: values,
        details,
        score: scoreOf(own, values),
        missing: own.filter((kpi) => !kpi.trial && values[String(kpi.id)] === undefined).length,
      };
    }),
  };
}

const finalConflict = () =>
  HttpResponse.json({ detail: "This month's pay is final.", code: 'final' }, { status: 409 });

type KpiBody = Omit<Kpi, 'id' | 'staff' | 'params'> & {
  staff: number | null;
  share?: number;
  share_for?: number;
};

/** Django turns a share of one person's score into a weight; the mock keeps the share as the weight. */
const withWeight = ({ share, share_for: _for, ...body }: KpiBody): KpiBody =>
  share === undefined ? body : { ...body, weight: Math.max(1, Math.round(share)) };
type RuleBody = Omit<PayRule, 'id' | 'staff'> & { staff: number | null };

const withStaff = <T extends { staff: number | null }>(body: T) => ({
  ...body,
  staff:
    body.staff === null
      ? null
      : { id: body.staff, name: payStaff().find((row) => row.id === body.staff)?.name ?? '' },
});

function measure(month: PayMonth) {
  for (const person of payStaff()) {
    for (const kpi of kpis) {
      if (kpi.metric === 'manual' || !appliesTo(kpi, person)) continue;
      const key = resultKey(month, person.id, kpi.id);
      const row = results.get(key);
      if (row?.source === 'override') row.measured = MEASURED;
      else results.set(key, { value: MEASURED, measured: MEASURED, source: 'auto', note: '' });
    }
  }
}

type StaffMonth = MyMonth & CalcExtras & { payroll_slip?: Slip | null; results?: KpiResults };

export function staffPayMonth(staffId: number, month: PayMonth, keeper = false): StaffMonth {
  const me = payStaff().find((item) => item.id === staffId) ?? payStaff()[0];
  const final = isFinal(month);
  const review = reviewOf(month);
  const until = review.disputes_until;
  const base = { ...month, final, closed: review.closed, disputes_until: until };
  if (!me)
    return {
      ...base,
      worked: false,
      can_object: false,
      kpis: [],
      score: null,
      lines: [],
      slip: null,
      disputes: [],
      history: [],
    };
  const { own, values, details } = mine(month, me);
  const score = scoreOf(own, values);
  const payroll = months.find((item) => item.year === month.year && item.month === month.month);
  const saved = payroll?.slips.find((slip) => slip.staff === me.id);
  const shown = (keeper || final || review.closed) && payroll && saved;
  if (shown && !keeper) saved.seen_at ??= new Date().toISOString();
  const slip = shown ? slipOf(payroll, saved) : null;
  const lines = slip ? slip.lines : linesOf(month, me, score);
  const rewards = lines.filter((line) => line.amount > 0);
  const punishments = lines.filter((line) => line.amount < 0);
  const result: StaffMonth = {
    ...base,
    worked: true,
    can_object: !final && until !== null && until >= new Date().toISOString().slice(0, 10),
    kpis: own.map((kpi) => ({ ...kpi, detail: details[String(kpi.id)] ?? null })),
    score,
    lines,
    compensation: {
      salary: me.salary,
      has_insurance: me.insured,
      commission: '',
    },
    rewards,
    punishments,
    penalty_cap_percent: settings.penalty_cap_percent,
    penalized_tasks: [],
    team_money: {
      sales_commission: 0,
      writer_rates: {},
      writer_payout: 0,
    },
    slip: slip && {
      ...slip,
      final,
      // Django's `taxed_of` less insurance: the official part (capped at gross), else gross
      taxable: Math.max(Math.min(slip.official ?? slip.gross, slip.gross) - slip.insurance, 0),
    },
    disputes: disputesOf(month)
      .filter((row) => row.staff === me.id)
      .map(({ staff: _staff, year: _year, month: _month, resolved_by: _by, ...row }) => row),
    history: historyOf(month, me),
    rules: rules
      .filter((rule) => appliesTo(rule, me))
      .map((rule) => ({
        ...rule,
        month_amount: lines
          .filter((line) => line.label === rule.name)
          .reduce((sum, line) => sum + line.amount, 0),
      })),
    kpi_bonus_percent: settings.kpi_affects_pay ? settings.kpi_bonus_percent : null,
    insurance_percent: settings.insurance_percent,
    final_at: final ? `${toValue(firstDayOf(nextOf(month)), false)}T09:00:00+03:30` : null,
    salary_since: null,
    months: monthsOf(month, me, keeper),
    changes: [],
    next_open: keyOf(final ? nextOf(month) : month),
    tax_brackets: settings.tax_brackets,
    objection_days: settings.objection_days,
  };
  if (keeper) {
    result.payroll_slip = slip;
    const full = resultsOf(month);
    result.results = {
      ...full,
      rows: full.rows.filter((row) => row.staff.id === me.id),
    };
  }
  return result;
}

function myMonth(month: PayMonth): MyMonth {
  return staffPayMonth(payStaff()[0]?.id ?? 1, month, false);
}

const keyOf = ({ year, month }: PayMonth) => `${String(year)}-${String(month).padStart(2, '0')}`;
const nextOf = ({ year, month }: PayMonth): PayMonth =>
  month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };

/** The month and the five before, newest first, with the net where the slip may be shown (`months`). */
/** How many people a group's row reaches (`reach` in Django). */
const reachOf = (row: Pick<Kpi, 'scope' | 'position' | 'team' | 'staff'>) =>
  payStaff().filter((person) => appliesTo(row, person)).length;

function monthsOf(month: PayMonth, me: Person, keeper: boolean): CalcMonthRow[] {
  const rows: CalcMonthRow[] = [];
  const number = month.year * 12 + month.month - 1;
  for (let at = number; at > number - 6; at--) {
    const when = { year: Math.floor(at / 12), month: (at % 12) + 1 };
    const { own, values } = mine(when, me);
    const score = scoreOf(own, values);
    const payroll = months.find((item) => item.year === when.year && item.month === when.month);
    const saved = payroll?.slips.find((slip) => slip.staff === me.id);
    const shown = payroll && saved && (keeper || isFinal(when) || reviewOf(when).closed);
    const net = shown ? (slipOf(payroll, saved)?.net ?? null) : null;
    if (score === null && net === null) continue;
    rows.push({ ...when, score, net, final: isFinal(when) });
  }
  return rows;
}

/** My score in the 5 months before (`history` in Django). */
function historyOf(month: PayMonth, me: Person) {
  const rows: MyMonth['history'] = [];
  const number = month.year * 12 + month.month - 1;
  for (let earlier = number - 5; earlier < number; earlier++) {
    const at = { year: Math.floor(earlier / 12), month: (earlier % 12) + 1 };
    const { own, values } = mine(at, me);
    const score = scoreOf(own, values);
    if (score !== null) rows.push({ ...at, score });
  }
  return rows;
}

// region Score plans (lang api/hr/v1/plans.py)
const sameScope = (item: Scoped, plan: Scoped) =>
  item.scope === plan.scope &&
  item.position === plan.position &&
  item.team === plan.team &&
  (item.staff?.id ?? null) === (plan.staff?.id ?? null);

const isReward = (rule: PayRule) =>
  rule.effect === 'reward' &&
  rule.basis === 'score' &&
  rule.method === 'per_unit' &&
  rule.amount_unit === 'percent' &&
  !rule.pooled &&
  !rule.above;

/**
 * What a rule gave on last month's slips (lang sums its paid lines, every version). The mock has no
 * rule on a slip line, so it gives a steady stand-in: a reward plus, a penalty minus.
 */
const lastMonthOf = (rule: PayRule) =>
  rule.trial ? 0 : (rule.effect === 'reward' ? 1 : -1) * (300_000 + (rule.id % 7) * 150_000);

function planOf(key: string, name: string, people: number, scope: Scoped): Plan {
  // Weight 0: measured for a rule only, never a goal (lang `plans.measured_rows`)
  const goals = kpis.filter((kpi) => sameScope(kpi, scope) && kpi.weight > 0);
  const measured = kpis.filter((kpi) => sameScope(kpi, scope) && kpi.weight === 0);
  const ids = new Set(goals.map((kpi) => kpi.id));
  const own = rules.filter((rule) => sameScope(rule, scope));
  const reward = own.find(isReward) ?? null;
  const penalty =
    own.find(
      (rule) =>
        rule.effect === 'penalty' &&
        rule.basis === 'kpi' &&
        ids.has(rule.kpi ?? 0) &&
        rule.method === 'per_unit' &&
        rule.amount_unit === 'toman',
    ) ?? null;
  const commission = own.find(
    (rule) => rule.basis === 'calculator' && rule.calculator === 'sales.commission',
  );
  const team = own.find((rule) => rule.pooled && rule.basis === 'kpi' && ids.has(rule.kpi ?? 0));
  return {
    key,
    name,
    people,
    ...scope,
    goals,
    reward: reward && { ...reward, last_month: lastMonthOf(reward) },
    penalty: penalty && { ...penalty, last_month: lastMonthOf(penalty) },
    commission: commission !== undefined,
    commission_last_month: commission ? lastMonthOf(commission) : null,
    team_bonus_last_month: team ? lastMonthOf(team) : null,
    team_bonus: team
      ? {
          goal: goals.findIndex((kpi) => kpi.id === team.kpi),
          at_least: team.steps[0]?.from ?? 0,
          amount: team.steps[0]?.amount ?? 0,
        }
      : null,
    others: own
      .filter((rule) => rule !== reward && rule !== penalty && rule !== commission && rule !== team)
      .map((rule) => ({ ...rule, last_month: lastMonthOf(rule) })),
    measured,
    trial: goals.length > 0 && goals.every((kpi) => kpi.trial),
  };
}

const POSITIONS: Record<number, string> = { 1: 'مدیر', 2: 'کارشناس فروش', 3: 'سرپرست' };

function plansOf(): Plan[] {
  const people = payStaff();
  const none = { position: null, team: null, staff: null };
  const rows = [planOf('all', '', people.length, { scope: 'all', ...none })];
  const positions = new Set([
    ...people.flatMap((person) => (person.position ? [person.position.id] : [])),
    ...kpis.flatMap((kpi) => (kpi.scope === 'position' && kpi.position ? [kpi.position] : [])),
  ]);
  for (const id of [...positions].sort((a, b) => a - b)) {
    const name =
      people.find((person) => person.position?.id === id)?.position?.name ?? POSITIONS[id] ?? '';
    rows.push(
      planOf(
        `position:${String(id)}`,
        name,
        people.filter((person) => person.position?.id === id).length,
        { scope: 'position', ...none, position: id },
      ),
    );
  }
  // Teams and people with goals or rules of their own (a person's exception may be a rule alone)
  const own = [...kpis, ...rules];
  for (const team of new Set(
    own.flatMap((item) => (item.scope === 'team' && item.team ? [item.team] : [])),
  ))
    rows.push(
      planOf(`team:${team}`, '', people.filter((person) => person.team === team).length, {
        scope: 'team',
        ...none,
        team,
      }),
    );
  const persons = new Map(
    own.flatMap((item) =>
      item.scope === 'person' && item.staff ? [[item.staff.id, item.staff]] : [],
    ),
  );
  for (const staff of persons.values())
    rows.push(
      planOf(`person:${String(staff.id)}`, staff.name, 1, { scope: 'person', ...none, staff }),
    );
  return rows;
}

interface PlanBody extends Omit<PlanInput, 'goals'> {
  goals: (PlanInput['goals'][number] & { direction: Kpi['direction'] })[];
}

function savePlan(body: PlanBody) {
  const scope: Scoped = {
    scope: body.scope,
    position: body.position,
    team: body.team,
    staff: body.staff === null ? null : withStaff({ staff: body.staff }).staff,
  };
  const saved = body.goals.map(({ id, trial, ...goal }): Kpi => ({
    ...goal,
    ...scope,
    trial: trial ?? body.trial,
    id: id ?? ++nextId,
  }));
  kpis = [...kpis.filter((kpi) => !sameScope(kpi, scope) || kpi.weight === 0), ...saved];
  const before = planOf('', '', 0, scope);
  rules = rules.filter(
    (rule) => !sameScope(rule, scope) || (!isReward(rule) && rule.basis !== 'kpi'),
  );
  const base = { ...scope, calculator: '', steps: [], pooled: false, trial: body.trial };
  if (body.reward)
    rules.push({
      ...base,
      id: ++nextId,
      name: 'پاداش امتیاز',
      effect: 'reward',
      basis: 'score',
      kpi: null,
      method: 'per_unit',
      amount: body.reward.percent / 100,
      above: 0,
      minimum: body.reward.minimum,
      amount_unit: 'percent',
    });
  const goal = body.penalty ? saved[body.penalty.goal] : undefined;
  if (body.penalty && goal)
    rules.push({
      ...base,
      id: ++nextId,
      name: `جریمه‌ی ${goal.name}`,
      effect: 'penalty',
      basis: 'kpi',
      kpi: goal.id,
      method: 'per_unit',
      amount: body.penalty.amount,
      above: goal.target,
      minimum: null,
      amount_unit: 'toman',
    });
  const commission = body.commission ?? before.commission;
  rules = rules.filter(
    (rule) =>
      !sameScope(rule, scope) ||
      !(rule.basis === 'calculator' && rule.calculator === 'sales.commission'),
  );
  if (commission)
    rules.push({
      ...base,
      id: ++nextId,
      name: 'پورسانت فروش',
      effect: 'reward',
      basis: 'calculator',
      kpi: null,
      calculator: 'sales.commission',
      method: 'per_unit',
      amount: 0,
      above: 0,
      minimum: null,
      amount_unit: 'toman',
    });
  const team = body.team_bonus === undefined ? before.team_bonus : body.team_bonus;
  const teamGoal = team ? saved[team.goal] : undefined;
  if (team && teamGoal)
    rules.push({
      ...base,
      id: ++nextId,
      name: 'پاداش تیمی',
      effect: 'reward',
      basis: 'kpi',
      kpi: teamGoal.id,
      method: 'steps',
      steps: [{ from: team.at_least, to: null, amount: team.amount }],
      pooled: true,
      amount: 0,
      above: 0,
      minimum: null,
      amount_unit: 'toman',
    });
  const key = scope.scope === 'all' ? 'all' : `${scope.scope}:${String(scope.position ?? '')}`;
  return plansOf().find((plan) => plan.key === key);
}

/** Last month's values: every automatic goal measured `MEASURED`, manual ones as entered. */
function previewOf(body: PlanBody): PlanPreview {
  const now = payMonth(-1);
  const scope = { scope: body.scope, position: body.position, team: body.team, staff: null };
  const people = payStaff().filter((person) => appliesTo(scope, person));
  const goals = body.goals.map((goal, index) => ({
    ...manualKpi(index, goal.name, goal.target, goal.weight, goal.unit),
    ...goal,
    trial: goal.trial ?? body.trial,
    id: goal.id ?? -1,
  }));
  const rows = people.map((person) => {
    const values: Record<string, number> = {};
    goals.forEach((goal, index) => {
      const value =
        goal.metric === 'manual'
          ? results.get(resultKey(now, person.id, goal.id))?.value
          : MEASURED;
      if (value !== undefined) values[String(index)] = value;
    });
    let total = 0;
    let weights = 0;
    for (const [index, value] of Object.entries(values)) {
      const goal = goals[Number(index)];
      if (!goal) continue;
      total += partOf(goal, value) * goal.weight;
      weights += goal.weight;
    }
    const score = weights ? Math.round((total / weights) * 1000) / 10 : null;
    const reward =
      body.reward && score !== null && score >= (body.reward.minimum ?? 0)
        ? Math.round((person.salary * body.reward.percent * score) / 10_000)
        : 0;
    const fined = body.penalty ? values[String(body.penalty.goal)] : undefined;
    const target = body.penalty ? (goals[body.penalty.goal]?.target ?? 0) : 0;
    const penalty =
      body.penalty && fined !== undefined
        ? Math.round(Math.max(fined - target, 0) * body.penalty.amount)
        : 0;
    return { staff: { id: person.id, name: person.name }, score, reward, penalty, values };
  });
  const scored = rows.flatMap((row) => (row.score === null ? [] : [row.score]));
  return {
    ...now,
    people: rows,
    averages: goals.map((_goal, index) => {
      const found = rows.flatMap((row) => row.values[String(index)] ?? []);
      return found.length ? found.reduce((sum, value) => sum + value, 0) / found.length : null;
    }),
    score: scored.length ? scored.reduce((sum, value) => sum + value, 0) / scored.length : null,
    cost: rows.reduce((sum, row) => sum + row.reward - row.penalty, 0),
  };
}
// endregion

/** The staff users' password (MOCK_PASSWORD in src/mocks/handlers.ts). */
export const ME_PASSWORD = 'password123';
const wrongPassword = () =>
  HttpResponse.json({ password: ['The password is wrong.'] }, { status: 400 });

const staffAllowed = () => STAFF_USERS.has(storage.get() ?? 0);

/** «افزودن»'s group actions (lang `compose.ComposeView`). */
interface ComposeBody {
  kind: 'kpi' | 'reward' | 'penalty';
  scope: Scoped['scope'];
  positions: number[];
  teams: string[];
  staff: number[];
  name: string;
  trial: boolean;
  kpi?: { metric: string; target: number; weight: number };
  reward?: { percent: number; minimum: number | null };
  penalty?: { metric: string; free: number; amount: number };
  dry_run?: boolean;
}

/** A penalty's number last month in the mock: a steady stand-in per person. */
const lateOf = (person: Person) => person.id % 4;

function compose(body: ComposeBody) {
  const none = { position: null, team: null, staff: null };
  const groups: (Scoped & { label: string })[] =
    body.scope === 'all'
      ? [{ scope: 'all', ...none, label: '' }]
      : body.scope === 'position'
        ? body.positions.map((id) => ({
            scope: 'position' as const,
            ...none,
            position: id,
            label:
              payStaff().find((person) => person.position?.id === id)?.position?.name ??
              POSITIONS[id] ??
              '',
          }))
        : body.scope === 'team'
          ? body.teams.map((team) => ({ scope: 'team' as const, ...none, team, label: team }))
          : body.staff.map((id) => {
              const staff = withStaff({ staff: id }).staff;
              return { scope: 'person' as const, ...none, staff, label: staff.name };
            });
  const people = payStaff()
    .filter((person) => groups.some((group) => appliesTo(group, person)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const exists = groups
    .filter((group) => {
      const own = rules.filter((rule) => sameScope(rule, group));
      if (body.kind === 'reward') return own.some(isReward);
      if (body.kind === 'penalty')
        return own.some(
          (rule) =>
            rule.effect === 'penalty' &&
            kpis.some((kpi) => kpi.id === rule.kpi && kpi.metric === body.penalty?.metric),
        );
      return kpis.some(
        (kpi) =>
          sameScope(kpi, group) &&
          kpi.weight > 0 &&
          kpi.metric === body.kpi?.metric &&
          (kpi.metric !== 'manual' || kpi.name === body.name),
      );
    })
    .map((group) => group.label);
  const month = payMonth(-1);
  const rows = people.map((person) => {
    const row = {
      staff: { id: person.id, name: person.name },
      position: person.position?.name ?? null,
      team: person.team,
      value: null as number | null,
      share: null as number | null,
      amount: null as number | null,
    };
    if (body.kind === 'kpi') {
      const weights = mine(month, person)
        .own.filter((kpi) => !kpi.trial)
        .reduce((sum, kpi) => sum + kpi.weight, 0);
      const weight = body.kpi?.weight ?? 1;
      row.share = body.trial ? 0 : Math.round((weight / (weights + weight)) * 1000) / 10;
      row.value = body.kpi?.metric === 'manual' ? null : MEASURED;
    } else if (body.kind === 'reward') {
      const { own, values } = mine(month, person);
      const score = scoreOf(own, values);
      row.value = score;
      const minimum = body.reward?.minimum ?? 0;
      row.amount =
        score !== null && score >= minimum
          ? Math.round((person.salary * (body.reward?.percent ?? 0) * score) / 10_000)
          : 0;
    } else {
      const value = lateOf(person);
      row.value = value;
      row.amount = -Math.round(
        Math.max(value - (body.penalty?.free ?? 0), 0) * (body.penalty?.amount ?? 0),
      );
    }
    return row;
  });
  const answer = {
    kind: body.kind,
    ...month,
    starts: null,
    groups: groups.map((group) => group.label),
    people: rows,
    count: rows.length,
    cost: body.kind === 'kpi' ? null : rows.reduce((sum, row) => sum + (row.amount ?? 0), 0),
    trial: body.trial,
    exists,
    saved: !body.dry_run,
  };
  if (body.dry_run) return HttpResponse.json(answer);
  if (exists.length)
    return HttpResponse.json(
      { detail: 'This group has it already.', code: 'exists', groups: exists },
      { status: 409 },
    );
  const ruleBase = { calculator: '', steps: [], pooled: false, trial: body.trial };
  for (const group of groups) {
    const scope: Scoped = {
      scope: group.scope,
      position: group.position,
      team: group.team,
      staff: group.staff,
    };
    if (body.kind === 'kpi' && body.kpi)
      kpis.push({
        ...manualKpi(0, body.name || body.kpi.metric, body.kpi.target, body.kpi.weight, ''),
        ...scope,
        metric: body.kpi.metric,
        trial: body.trial,
        id: ++nextId,
      });
    else if (body.kind === 'reward' && body.reward)
      rules.push({
        ...scope,
        ...ruleBase,
        id: ++nextId,
        name: body.name || 'پاداش امتیاز',
        effect: 'reward',
        basis: 'score',
        kpi: null,
        method: 'per_unit',
        amount: body.reward.percent / 100,
        above: 0,
        minimum: body.reward.minimum,
        amount_unit: 'percent',
      });
    else if (body.penalty) {
      const measured = {
        ...manualKpi(0, body.penalty.metric, body.penalty.free, 0, ''),
        ...scope,
        metric: body.penalty.metric,
        direction: 'lower' as const,
        weight: 0,
        trial: false,
        id: ++nextId,
      };
      kpis.push(measured);
      rules.push({
        ...scope,
        ...ruleBase,
        id: ++nextId,
        name: body.name || `جریمه‌ی ${body.penalty.metric}`,
        effect: 'penalty',
        basis: 'kpi',
        kpi: measured.id,
        method: 'per_unit',
        amount: body.penalty.amount,
        above: body.penalty.free,
        minimum: null,
        amount_unit: 'toman',
      });
    }
  }
  return HttpResponse.json({ ...answer, exists: [] }, { status: 201 });
}

/** The last bulk lines saved (lang refuses the same again within two minutes: `just_saved`). */
let lastLines: { key: string; at: number } | null = null;

export const hrPayHandlers = [
  http.get(`${API}/writer-rates/`, () =>
    hrAllowed()
      ? HttpResponse.json({
          rates,
          writers: [
            { id: 41, name: 'مینا نویسنده' },
            { id: 42, name: 'نگار کاظمی' },
          ],
          kinds: ['sop', 'cv', 'recommendation', 'ps', 'ds', 'pl'].map((value) => ({
            value,
            label: value,
          })),
        })
      : forbidden(),
  ),
  http.post(`${API}/writer-rates/`, async ({ request }) => {
    if (!hrAllowed()) return forbidden();
    const body = (await request.json()) as {
      writer: number | null;
      kind: string;
      amount: number;
      starts: string;
    };
    if (
      rates.some(
        (rate) =>
          (rate.writer?.id ?? null) === body.writer &&
          rate.kind === body.kind &&
          rate.starts === body.starts,
      )
    )
      return HttpResponse.json({ detail: 'rate_exists', code: 'rate_exists' }, { status: 409 });
    const rate: WriterRate = {
      id: ++nextId,
      writer: body.writer
        ? { id: body.writer, name: body.writer === 41 ? 'مینا نویسنده' : 'نگار کاظمی' }
        : null,
      kind: body.kind,
      amount: body.amount,
      starts: body.starts,
      by: 'امیر',
      at: new Date().toISOString(),
    };
    rates = [rate, ...rates];
    return HttpResponse.json(rate, { status: 201 });
  }),
  http.delete<{ id: string }>(`${API}/writer-rates/:id/`, ({ params }) => {
    if (!hrAllowed()) return forbidden();
    rates = rates.filter((rate) => rate.id !== Number(params.id));
    return new HttpResponse(null, { status: 204 });
  }),

  // «اطلاعات من» (lang `api/hr/v1/myinfo.py`): the IBAN's last four only.
  http.get(`${API}/me/info/`, () => {
    if (!staffAllowed()) return forbidden();
    return HttpResponse.json(myInfo);
  }),
  http.post(`${API}/me/documents/`, async ({ request }) => {
    if (!staffAllowed()) return forbidden();
    const body = await request.formData();
    const kept = body.get('kept');
    const slot = myInfo.documents.find((row) => row.name === kept);
    if (!slot || !(body.get('file') instanceof File))
      return HttpResponse.json({ kept: ['نامعتبر'] }, { status: 400 });
    if (slot.uploaded)
      return HttpResponse.json(
        { detail: 'This document is already in your file.', code: 'uploaded' },
        { status: 409 },
      );
    Object.assign(slot, {
      uploaded: true,
      url: '/media/support-staff/mock.pdf',
      at: new Date().toISOString(),
    });
    return HttpResponse.json(myInfo, { status: 201 });
  }),
  http.post(`${API}/me/correction/`, async ({ request }) => {
    if (!staffAllowed()) return forbidden();
    const body = (await request.json()) as { text?: string };
    if (!body.text?.trim()) return HttpResponse.json({ text: ['خالی است'] }, { status: 400 });
    myInfo.correction_open = true;
    return HttpResponse.json(myInfo, { status: 201 });
  }),
  http.get(`${API}/me/summary/`, () => {
    if (!staffAllowed()) return forbidden();
    return HttpResponse.json(mySummary());
  }),
  // Read with my password, on every visit (400 when wrong).
  http.post(`${API}/me/kpis/`, async ({ request }) => {
    if (!staffAllowed()) return forbidden();
    const body = (await request.json()) as Partial<PayMonth> & { password?: string };
    if (body.password !== ME_PASSWORD) return wrongPassword();
    const now = payMonth();
    return HttpResponse.json(
      myMonth({ year: body.year ?? now.year, month: body.month ?? now.month }),
    );
  }),
  http.post(`${API}/me/disputes/`, async ({ request }) => {
    if (!staffAllowed()) return forbidden();
    const body = (await request.json()) as PayMonth & {
      kpi: number;
      text: string;
      password?: string;
    };
    if (body.password !== ME_PASSWORD) return wrongPassword();
    const state = myMonth(body);
    const me = payStaff()[0];
    if (!me || !state.can_object)
      return HttpResponse.json(
        { detail: 'Objections to this month are not open.' },
        { status: 409 },
      );
    if (state.disputes.some((row) => row.kpi === body.kpi && row.status === 'open'))
      return HttpResponse.json({ detail: 'You already have an open objection.' }, { status: 409 });
    disputes.push({
      id: ++nextId,
      year: body.year,
      month: body.month,
      staff: me.id,
      kpi: body.kpi,
      text: body.text,
      value: state.kpis.find((kpi) => kpi.id === body.kpi)?.detail?.value ?? null,
      status: 'open',
      answer: '',
      new_value: null,
      created_at: new Date().toISOString(),
      resolved_at: null,
      resolved_by: null,
    });
    return HttpResponse.json(myMonth(body), { status: 201 });
  }),
  http.post(`${API}/kpi-months/close/`, async ({ request }) => {
    if (!hrAllowed()) return forbidden();
    const body = (await request.json()) as PayMonth & { days?: number };
    if (isFinal(body)) return finalConflict();
    const days = body.days ?? settings.objection_days;
    const until = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
    reviews.set(monthKey(body), { closed_at: new Date().toISOString(), disputes_until: until });
    return HttpResponse.json(resultsOf(body));
  }),
  http.delete(`${API}/kpi-months/close/`, ({ request }) => {
    if (!hrAllowed()) return forbidden();
    const month = monthOf(request.url);
    if (isFinal(month)) return finalConflict();
    reviews.delete(monthKey(month));
    return HttpResponse.json(resultsOf(month));
  }),
  http.post(`${API}/kpi-disputes/:id/answer/`, async ({ params, request }) => {
    if (!hrAllowed()) return forbidden();
    const row = disputes.find((item) => item.id === Number(params.id) && item.status === 'open');
    if (!row) return notFound();
    if (isFinal(row)) return finalConflict();
    const body = (await request.json()) as {
      accept: boolean;
      answer: string;
      value: number | null;
    };
    row.status = body.accept ? 'accepted' : 'rejected';
    row.answer = body.answer;
    row.resolved_at = new Date().toISOString();
    row.resolved_by = 'امیر عابدی';
    if (body.accept && body.value !== null) {
      row.new_value = body.value;
      const key = resultKey(row, row.staff, row.kpi);
      const manual = kpis.find((kpi) => kpi.id === row.kpi)?.metric === 'manual';
      results.set(key, {
        value: body.value,
        measured: results.get(key)?.measured ?? null,
        source: manual ? 'manual' : 'override',
        note: body.answer.slice(0, 256),
      });
    }
    return HttpResponse.json(resultsOf(row));
  }),
  http.get(`${API}/kpi-plans/`, () =>
    hrAllowed() ? HttpResponse.json({ plans: plansOf() }) : forbidden(),
  ),
  http.put(`${API}/kpi-plans/`, async ({ request }) => {
    if (!hrAllowed()) return forbidden();
    const plan = savePlan((await request.json()) as PlanBody);
    return plan ? HttpResponse.json(plan) : notFound();
  }),
  http.post(`${API}/kpi-plans/add/`, async ({ request }) =>
    hrAllowed() ? compose((await request.json()) as ComposeBody) : forbidden(),
  ),
  http.post(`${API}/kpi-plans/preview/`, async ({ request }) =>
    hrAllowed() ? HttpResponse.json(previewOf((await request.json()) as PlanBody)) : forbidden(),
  ),
  http.get(`${API}/kpi-catalog/`, () => (hrAllowed() ? HttpResponse.json(CATALOG) : forbidden())),
  http.get(`${API}/kpis/`, () => (hrAllowed() ? HttpResponse.json({ kpis }) : forbidden())),
  http.post(`${API}/kpis/`, async ({ request }) => {
    if (!hrAllowed()) return forbidden();
    const kpi: Kpi = {
      params: {},
      ...withStaff(withWeight((await request.json()) as KpiBody)),
      id: ++nextId,
    };
    kpis.push(kpi);
    return HttpResponse.json(kpi, { status: 201 });
  }),
  http.put(`${API}/kpis/:id/`, async ({ params, request }) => {
    if (!hrAllowed()) return forbidden();
    const kpi = kpis.find((row) => row.id === Number(params.id));
    if (!kpi) return notFound();
    Object.assign(kpi, withStaff(withWeight((await request.json()) as KpiBody)));
    return HttpResponse.json(kpi);
  }),
  http.delete(`${API}/kpis/:id/`, ({ params }) => {
    if (!hrAllowed()) return forbidden();
    kpis = kpis.filter((row) => row.id !== Number(params.id));
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${API}/kpi-results/`, ({ request }) =>
    hrAllowed() ? HttpResponse.json(resultsOf(monthOf(request.url))) : forbidden(),
  ),
  http.put(`${API}/kpi-results/`, async ({ request }) => {
    if (!hrAllowed()) return forbidden();
    const body = (await request.json()) as PayMonth & { results: ResultInput[] };
    if (isFinal(body)) return finalConflict();
    for (const row of body.results) {
      const key = resultKey(body, row.staff, row.kpi);
      const manual = kpis.find((kpi) => kpi.id === row.kpi)?.metric === 'manual';
      const saved = results.get(key);
      if (manual) {
        if (row.result === null) results.delete(key);
        else results.set(key, { value: row.result, measured: null, source: 'manual', note: '' });
      } else if (row.result === null) {
        if (saved?.measured != null)
          results.set(key, {
            value: saved.measured,
            measured: saved.measured,
            source: 'auto',
            note: '',
          });
      } else {
        if (!row.note?.trim()) return HttpResponse.json({ note: ['Say why.'] }, { status: 400 });
        results.set(key, {
          value: row.result,
          measured: saved?.measured ?? null,
          source: 'override',
          note: row.note.trim(),
        });
      }
    }
    return HttpResponse.json(resultsOf(body));
  }),
  http.post(`${API}/kpi-results/refresh/`, async ({ request }) => {
    if (!hrAllowed()) return forbidden();
    const month = (await request.json()) as PayMonth;
    if (isFinal(month)) return finalConflict();
    if (!isClosed(month)) measure(month);
    return HttpResponse.json(resultsOf(month));
  }),
  http.get(`${API}/pay-rules/`, () => (hrAllowed() ? HttpResponse.json({ rules }) : forbidden())),
  http.post(`${API}/pay-rules/`, async ({ request }) => {
    if (!hrAllowed()) return forbidden();
    const rule: PayRule = { ...withStaff((await request.json()) as RuleBody), id: ++nextId };
    rules.push(rule);
    return HttpResponse.json(rule, { status: 201 });
  }),
  http.put(`${API}/pay-rules/:id/`, async ({ params, request }) => {
    if (!hrAllowed()) return forbidden();
    const rule = rules.find((row) => row.id === Number(params.id));
    if (!rule) return notFound();
    Object.assign(rule, withStaff((await request.json()) as RuleBody));
    return HttpResponse.json(rule);
  }),
  http.delete(`${API}/pay-rules/:id/`, ({ params }) => {
    if (!hrAllowed()) return forbidden();
    rules = rules.filter((row) => row.id !== Number(params.id));
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(`${API}/pay-settings/`, () => (hrAllowed() ? HttpResponse.json(settings) : forbidden())),
  http.put(`${API}/pay-settings/`, async ({ request }) => {
    if (!hrAllowed()) return forbidden();
    settings = (await request.json()) as PaySettings;
    return HttpResponse.json(settings);
  }),
  http.get(`${API}/payroll/`, ({ request }) =>
    hrAllowed() ? HttpResponse.json(payrollOf(monthOf(request.url))) : forbidden(),
  ),
  http.post(`${API}/payroll/`, async ({ request }) => {
    if (!hrAllowed()) return forbidden();
    const month = (await request.json()) as PayMonth;
    if (isFinal(month)) return finalConflict();
    let row = months.find((item) => item.year === month.year && item.month === month.month);
    if (!row) {
      row = { ...month, id: ++nextId, status: 'draft', finalized_at: null, slips: [] };
      months.push(row);
    }
    const kept = new Map(row.slips.map((slip) => [slip.staff, slip]));
    row.slips = payStaff().map(
      (person) =>
        kept.get(person.id) ?? {
          id: ++nextId,
          staff: person.id,
          addition: 0,
          addition_note: '',
          deduction: 0,
          deduction_note: '',
        },
    );
    return HttpResponse.json(payrollOf(month));
  }),
  http.post(`${API}/payroll/:id/final/`, ({ params }) => {
    if (!hrAllowed()) return forbidden();
    const row = months.find((item) => item.id === Number(params.id));
    if (!row) return notFound();
    if (row.status === 'final') return finalConflict();
    if (disputesOf(row).some((item) => item.status === 'open'))
      return HttpResponse.json(
        { detail: 'Answer the open objections to KPI values first.', code: 'open_disputes' },
        { status: 409 },
      );
    row.status = 'final';
    row.finalized_at = new Date().toISOString();
    return HttpResponse.json(payrollOf(row));
  }),
  http.post(`${API}/payslips/:id/lines/`, async ({ params, request }) => {
    if (!hrAllowed()) return forbidden();
    const found = findSlip(Number(params.id));
    if (!found) return notFound();
    if (found.month.status === 'final') return finalConflict();
    const body = (await request.json()) as {
      kind: LineKind;
      amount: number;
      note: string;
      label?: string;
    };
    const off = body.kind === 'advance' || body.kind === 'deduction';
    (found.slip.hand ??= []).push({
      id: ++nextId,
      kind: body.kind,
      label: body.label || HAND_LABELS[body.kind],
      amount: off ? -Math.abs(body.amount) : Math.abs(body.amount),
      detail: body.note,
      trial: false,
    });
    return slipAnswer(found.month, found.slip, 201);
  }),
  // Django's `glance.BulkLinesView`: one hand line on many slips of a month that isn't final
  http.post(`${API}/payslip-lines/bulk/`, async ({ request }) => {
    if (!hrAllowed()) return forbidden();
    const body = (await request.json()) as PayMonth & {
      staff: number[];
      kind: LineKind;
      amount: number;
      note: string;
      label?: string;
      instalments?: number;
      dry_run?: boolean;
    };
    if (isFinal(body)) return finalConflict();
    const people = payStaff()
      .filter((person) => body.staff.includes(person.id))
      .sort((a, b) => a.name.localeCompare(b.name));
    let row = months.find((item) => item.year === body.year && item.month === body.month);
    const instalments = body.instalments ?? 1;
    const loan = instalments > 1;
    const next =
      body.month === 12
        ? { year: body.year + 1, month: 1 }
        : { year: body.year, month: body.month + 1 };
    const extra = {
      state: row ? 'draft' : 'new',
      instalments,
      instalment: loan ? Math.ceil(body.amount / instalments) : null,
      loan_from: loan ? toValue(firstDayOf(next), false) : null,
    };
    if (!body.dry_run) {
      const key = JSON.stringify({ ...body, dry_run: false });
      if (lastLines && lastLines.key === key && Date.now() - lastLines.at < 120_000)
        return HttpResponse.json(
          { detail: 'These lines were just added.', code: 'just_saved' },
          { status: 409 },
        );
      lastLines = { key, at: Date.now() };
    }
    if (!body.dry_run && !loan) {
      if (!row) {
        row = {
          year: body.year,
          month: body.month,
          id: ++nextId,
          status: 'draft',
          finalized_at: null,
          slips: [],
        };
        months.push(row);
      }
      for (const person of people) {
        if (row.slips.some((slip) => slip.staff === person.id)) continue;
        row.slips.push({
          id: ++nextId,
          staff: person.id,
          addition: 0,
          addition_note: '',
          deduction: 0,
          deduction_note: '',
        });
      }
      const off = body.kind === 'advance' || body.kind === 'deduction';
      for (const slip of row.slips.filter((item) => body.staff.includes(item.staff)))
        (slip.hand ??= []).push({
          id: ++nextId,
          kind: body.kind,
          label: body.label || HAND_LABELS[body.kind],
          amount: off ? -Math.abs(body.amount) : Math.abs(body.amount),
          detail: body.note,
          trial: false,
        });
    }
    return HttpResponse.json(
      {
        rows: people.map((person) => ({
          staff: { id: person.id, name: person.name },
          found: true,
        })),
        ...extra,
        saved: !body.dry_run,
      },
      { status: body.dry_run ? 200 : 201 },
    );
  }),
  // Django's `change.ChangePreviewView`: a stand-in before and after (the mock has no pay engine)
  http.post(`${API}/staff/:id/change-preview/`, async ({ params, request }) => {
    if (!hrAllowed()) return forbidden();
    const person = payStaff().find((item) => item.id === Number(params.id));
    if (!person) return notFound();
    const body = (await request.json()) as {
      kind: 'kpi' | 'rule';
      id: number | null;
      body: { amount?: number; starts?: string };
    };
    const month = payMonth(0);
    const { own, values } = mine(month, person);
    const score = scoreOf(own, values);
    const old = body.id === null ? undefined : rules.find((rule) => rule.id === body.id);
    const before = old ? -Math.abs(old.amount) : -150_000;
    const after = body.body.amount === undefined ? before : -Math.abs(body.body.amount);
    const answer: ChangePreview = {
      kind: body.kind,
      ...month,
      starts: body.body.starts ?? keyOf(month),
      measured_to: toValue(new Date(), false),
      people: [
        {
          staff: { id: person.id, name: person.name },
          value: 3,
          line_before: body.kind === 'rule' ? before : null,
          line_after: body.kind === 'rule' ? after : null,
          score_before: score,
          score_after: score,
          money_before: before,
          money_after: after,
        },
      ],
      count: 1,
      money_before: before,
      money_after: after,
    };
    return HttpResponse.json(answer);
  }),
  // Django's `glance.PersonPayView`: one person's salary, KPIs and rules in a month
  http.get(`${API}/staff/:id/pay/`, ({ params, request }) => {
    if (!hrAllowed()) return forbidden();
    const person = payStaff().find((item) => item.id === Number(params.id));
    if (!person) return notFound();
    const month = monthOf(request.url);
    const { own, values } = mine(month, person);
    const score = scoreOf(own, values);
    const weights = own.reduce((sum, kpi) => sum + (kpi.trial ? 0 : kpi.weight), 0) || 1;
    const row = months.find((item) => item.year === month.year && item.month === month.month);
    const mock = row?.slips.find((slip) => slip.staff === person.id);
    const slip = row && mock ? slipOf(row, mock) : null;
    const amountOf = (rule: PayRule) =>
      slip
        ? slip.lines
            .filter((line) => line.kind === 'rule' && line.label === rule.name)
            .reduce((sum, line) => sum + line.amount, 0)
        : null;
    return HttpResponse.json({
      staff: { id: person.id, name: person.name, position: person.position, team: person.team },
      year: month.year,
      month: month.month,
      salary: {
        total: person.salary,
        official: person.official,
        has_insurance: person.insured,
        next: null,
      },
      score,
      kpis: own.map((kpi) => {
        const value = values[String(kpi.id)];
        return {
          ...kpi,
          value: value ?? null,
          part: value === undefined ? null : Math.round(partOf(kpi, value) * 1000) / 10,
          share: kpi.trial ? 0 : Math.round((kpi.weight / weights) * 1000) / 10,
          reach: reachOf(kpi),
        };
      }),
      rules: rules
        .filter((rule) => appliesTo(rule, person))
        .map((rule) => ({ ...rule, month_amount: amountOf(rule), reach: reachOf(rule) })),
      everyone: payStaff().length,
      first_open: keyOf(isFinal(payMonth(0)) ? nextOf(payMonth(0)) : payMonth(0)),
      kpi_bonus:
        settings.kpi_affects_pay && settings.kpi_bonus_percent
          ? { percent: settings.kpi_bonus_percent, amount: slip ? slip.kpi_bonus : null }
          : null,
      penalty_cap_percent: settings.penalty_cap_percent,
      slip: slip && row ? { ...slip, status: row.status } : null,
    });
  }),
  http.delete(`${API}/payslip-lines/:id/`, ({ params }) => {
    if (!hrAllowed()) return forbidden();
    const id = Number(params.id);
    const month = months.find((item) =>
      item.slips.some((slip) => slip.hand?.some((line) => line.id === id)),
    );
    const slip = month?.slips.find((item) => item.hand?.some((line) => line.id === id));
    if (!month || !slip) return notFound();
    if (month.status === 'final') return finalConflict();
    slip.hand = slip.hand?.filter((line) => line.id !== id) ?? [];
    return slipAnswer(month, slip);
  }),
  http.post(`${API}/payslips/:id/correction/`, async ({ params, request }) => {
    if (!hrAllowed()) return forbidden();
    const found = findSlip(Number(params.id));
    if (!found) return notFound();
    if (found.month.status !== 'final')
      return HttpResponse.json({ detail: 'Not final.', code: 'draft' }, { status: 409 });
    const body = (await request.json()) as { amount: number; note: string };
    const next =
      found.month.month === 12
        ? { year: found.month.year + 1, month: 1 }
        : { year: found.month.year, month: found.month.month + 1 };
    let row = months.find((item) => item.year === next.year && item.month === next.month);
    if (!row) {
      row = { ...next, id: ++nextId, status: 'draft', finalized_at: null, slips: [] };
      months.push(row);
    }
    let target = row.slips.find((slip) => slip.staff === found.slip.staff);
    if (!target) {
      target = {
        id: ++nextId,
        staff: found.slip.staff,
        addition: 0,
        addition_note: '',
        deduction: 0,
        deduction_note: '',
      };
      row.slips.push(target);
    }
    (target.hand ??= []).push({
      id: ++nextId,
      kind: 'correction',
      label: 'اصلاح ماه قبل',
      amount: body.amount,
      detail: body.note,
      trial: false,
    });
    return slipAnswer(row, target, 201);
  }),
  http.get(`${API}/payroll/:id/export/`, ({ params }) => {
    if (!hrAllowed()) return forbidden();
    const row = months.find((item) => item.id === Number(params.id));
    if (!row) return notFound();
    const lines = payrollOf(row).slips.map((slip) => `${slip.staff.name},${String(slip.net)}`);
    return new HttpResponse(['نام,خالص پرداختی', ...lines].join('\n'), {
      headers: { 'Content-Type': 'text/csv; charset=utf-8' },
    });
  }),
  http.patch(`${API}/payslips/:id/`, async ({ params, request }) => {
    if (!hrAllowed()) return forbidden();
    const month = months.find((item) => item.slips.some((slip) => slip.id === Number(params.id)));
    const slip = month?.slips.find((item) => item.id === Number(params.id));
    if (!month || !slip) return notFound();
    if (month.status === 'final') return finalConflict();
    Object.assign(slip, (await request.json()) as Partial<MockSlip>);
    const row = slipOf(month, slip);
    return row
      ? HttpResponse.json({ ...row, year: month.year, month: month.month, status: month.status })
      : notFound();
  }),
  http.get(`${API}/pulse/`, () => {
    if (!hrAllowed()) return forbidden();
    const todayStr = new Date().toISOString().slice(0, 10);
    const firstStr = new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10);
    const people = payStaff();
    const peopleTasks = Object.fromEntries(
      people.map((person, index) => [
        String(person.id),
        {
          open: 4 + index,
          overdue: index === 0 ? 2 : 0,
          today: 1,
          done: 6,
          on_time: 85,
          on_time_before: 80,
        },
      ]),
    );
    return HttpResponse.json({
      first: firstStr,
      last: todayStr,
      headcount: {
        active: people.length,
        trial: 1,
        joining: 1,
        leaving: 0,
        forms_to_review: formsToReview(),
        ending_soon: 1,
      },
      tasks: { open: 16, overdue: 4, today: 3, done: 18, on_time: 85, on_time_before: 80 },
      people_tasks: peopleTasks,
      attendance: { worked_hours: 120, late_days: 1, absent_days: 0, present_today: people.length },
      alerts: [{ kind: 'overdue_team', team: 'sales', count: 2 }],
      ending: [],
      birthdays: [],
    });
  }),
  // The period (`week`, or a month's first to last day) and, when asked, my tasks.
  http.get(`${API}/me/overview/`, ({ request }) => {
    const userId = storage.get();
    if (!userId || userId === 1) return forbidden();
    const person = payStaff()[0];
    const url = new URL(request.url);
    const isMonth = url.searchParams.get('period') === 'month';
    const range = isMonth ? monthRange(url) : null;
    const todayStr = range?.last ?? new Date().toISOString().slice(0, 10);
    const firstStr =
      range?.first ?? new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10);
    return HttpResponse.json({
      first: firstStr,
      last: todayStr,
      work: {
        id: person?.id ?? 1,
        name: person?.name ?? 'علی رضایی',
        face: person?.face ?? null,
        position: person?.position ?? { id: 2, name: 'کارشناس فروش' },
        manager: { id: 10, name: 'امیر عابدی' },
        personnel_code: person?.personnel_code ?? '101',
        entry_date: firstStr,
        teams: ['sales'],
        work_email: 'ali@scorize.com',
        internal_number: null,
        office_extension: '101',
        mobile_extension: null,
        devices: [101],
        contract: { id: 1, kind: 'permanent', start: firstStr, end: null, file: null },
      },
      tasks: {
        open: 4,
        overdue: 1,
        today: 1,
        done: isMonth ? 24 : 6,
        on_time: 85,
        on_time_before: 80,
        eligible: isMonth ? 28 : 7,
        late: isMonth ? 3 : 1,
      },
      reports: {
        sales: {
          leads: 12,
          calls: 45,
          consultations: 5,
          contracts_won: 2,
          conversion: 16.7,
          ratings: 4,
          rating: 4.8,
        },
      },
      attendance: {
        worked_hours: isMonth ? 96 : 40,
        late_days: 1,
        absent_days: isMonth ? 1 : 0,
        present_today: 1,
        target_hours: isMonth ? 104 : 40,
        days: attendanceDays(firstStr, todayStr),
      },
      ...(url.searchParams.get('include_tasks') === '1' ? { task_items: MY_TASKS } : {}),
    });
  }),
  http.get(`${API}/staff/:id/overview/`, ({ params, request }) => {
    if (!hrAllowed()) return forbidden();
    const id = Number(params.id);
    const person = payStaff().find((item) => item.id === id);
    if (!person) return notFound();
    const url = new URL(request.url);
    const payYear = Number(url.searchParams.get('pay_year'));
    const payMonthParam = Number(url.searchParams.get('pay_month'));
    const targetMonth: PayMonth =
      payYear && payMonthParam ? { year: payYear, month: payMonthParam } : payMonth(0);
    const todayStr = new Date().toISOString().slice(0, 10);
    const firstStr = new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10);
    const team = person.team ?? 'sales';
    return HttpResponse.json({
      first: firstStr,
      last: todayStr,
      work: {
        id: person.id,
        name: person.name,
        face: person.face,
        position: person.position,
        manager: { id: 10, name: 'امیر عابدی' },
        personnel_code: person.personnel_code,
        entry_date: firstStr,
        teams: [team],
        work_email: '',
        internal_number: null,
        office_extension: null,
        mobile_extension: null,
        devices: [100 + person.id],
        contract: { id: 1, kind: 'permanent', start: firstStr, end: null, file: null },
      },
      tasks: { open: 4, overdue: 1, today: 1, done: 6, on_time: 85, on_time_before: 80 },
      reports:
        team === 'sales'
          ? {
              sales: {
                leads: 12,
                calls: 45,
                consultations: 5,
                contracts_won: 2,
                conversion: 16.7,
                ratings: 4,
                rating: 4.8,
              },
            }
          : {},
      attendance: {
        worked_hours: 40,
        late_days: 1,
        absent_days: 0,
        present_today: 1,
        // The last 7 days: one late, Friday off (left out), today in.
        days: Array.from({ length: 7 }, (_, back) => new Date(Date.now() - (6 - back) * 86_400_000))
          .filter((day) => day.getDay() !== 5)
          .map((day, index) => ({
            date: `${String(day.getFullYear())}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`,
            status: index === 1 ? 'late' : 'present',
            hours: 8,
          })),
      },
      task_items: [{ id: 1, text: 'پیگیری لید', due: todayStr, done: false }],
      pay:
        url.searchParams.get('include_pay') === '0'
          ? undefined
          : staffPayMonth(person.id, targetMonth, true),
    });
  }),
];

/** A month's first and last day from `?year&month` (Jalali), as Gregorian ISO dates. */
function monthRange(url: URL) {
  const now = payMonth();
  const month = {
    year: Number(url.searchParams.get('year')) || now.year,
    month: Number(url.searchParams.get('month')) || now.month,
  };
  const first = firstDayOf(month);
  const next = firstDayOf(
    month.month === 12 ? { year: month.year + 1, month: 1 } : { ...month, month: month.month + 1 },
  );
  const iso = (day: Date) =>
    `${String(day.getFullYear())}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  return { first: iso(first), last: iso(new Date(next.getTime() - 86_400_000)) };
}

/** Each workday up to today: on time, with one late and one absent day; Fridays off. */
function attendanceDays(first: string, last: string) {
  const days: { date: string; status: 'present' | 'late' | 'absent' | 'pending'; hours: number }[] =
    [];
  const today = new Date().toISOString().slice(0, 10);
  for (let day = new Date(`${first}T12:00:00`); ; day = new Date(day.getTime() + 86_400_000)) {
    const date = `${String(day.getFullYear())}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    if (date > last || date > today) break;
    if (day.getDay() === 5) continue;
    const status = days.length === 2 ? 'late' : days.length === 5 ? 'absent' : 'present';
    days.push({ date, status, hours: status === 'absent' ? 0 : 8 });
  }
  return days;
}

const MY_TASKS = [
  {
    id: 901,
    text: 'تماس پیگیری با سارا احمدی',
    due: new Date(Date.now() - 86_400_000).toISOString(),
    done: false,
  },
  { id: 902, text: 'ارسال پیش‌فاکتور آلمان', due: new Date().toISOString(), done: false },
  { id: 903, text: 'جلسه‌ی تیم', due: new Date().toISOString(), done: true },
];

/** «اطلاعات من» (lang `me/info/`): kept across requests so an upload or a request shows. */
const myInfo: MyInfo = {
  name: 'مریم کریمی',
  birth_date: '1993-02-10',
  internal_email: 'maryam@in.scorize.com',
  personal: {
    iban_end: '4821',
    bank_name: 'سامان',
    emergency_name: 'زهرا کریمی',
    emergency_relation: 'مادر',
  },
  documents: [
    { name: 'قرارداد امضاشده', uploaded: true, url: '/media/support-staff/contract.pdf', at: null },
    { name: 'کارت ملی', uploaded: true, url: '/media/support-staff/card.pdf', at: null },
    { name: 'مدرک تحصیلی', uploaded: false, url: null, at: null },
    { name: 'گواهی سوء پیشینه', uploaded: false, url: null, at: null },
  ],
  correction_open: false,
};

/** «این ماه» without a password (lang `me/summary/`). */
function mySummary() {
  const now = payMonth();
  return {
    ...now,
    days_left: 15,
    score: 88,
    measured_at: new Date().toISOString(),
    kpis: [
      {
        id: 1,
        name: 'تماس موفق',
        unit: 'تماس',
        direction: 'higher',
        target: 300,
        worst: 0,
        value: 342,
        part: 100,
        reached: true,
        trial: false,
        measured_only: false,
        share: 33,
      },
      {
        id: 2,
        name: 'قرارداد',
        unit: 'قرارداد',
        direction: 'higher',
        target: 8,
        worst: 0,
        value: 6,
        part: 75,
        reached: false,
        trial: false,
        measured_only: false,
        share: 50,
      },
      {
        id: 3,
        name: 'رضایت مشتری',
        unit: '',
        direction: 'higher',
        target: 4.5,
        worst: 0,
        value: 4.6,
        part: 100,
        reached: true,
        trial: false,
        measured_only: false,
        share: 17,
      },
    ],
    goals: { reached: 2, total: 3 },
    lines: [
      { name: 'امتیاز بالای ۸۵', amount: 3_000_000, trial: false },
      { name: 'تأخیر بیش از ۳ بار', amount: -500_000, trial: false },
    ],
    estimate: 2_500_000,
    kpi_affects_pay: true,
    raise: {
      kpi: 2,
      name: 'قرارداد',
      unit: 'قرارداد',
      direction: 'higher',
      value: 6,
      target: 8,
      needed: 2,
      per_unit: { points: 6, money: 150_000 },
      score_at_target: 100,
      money_at_target: 300_000,
    },
    last_slip: { ...payMonth(-1), final: true },
  };
}
