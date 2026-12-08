import type { MyMonth } from '../me/api';
import type { Kpi, PayMonth, PayRule, SlipLine } from '../pay/api';

/**
 * One month's pay worked out step by step («حقوق و محاسبه»), from the same month Django sends to
 * «من» and to the staff page (lang `api/hr/v1/me.py` `my_month`). The panel decides nothing: every
 * amount is Django's; this only groups them so the five steps add up to the net on the page.
 */
export interface CalcKpi {
  id: number;
  name: string;
  direction: 'higher' | 'lower';
  target: number;
  worst: number | null;
  unit: string;
  trial: boolean;
  value: number | null;
  /** This KPI's score for the month (0–100+), Django's. */
  part: number | null;
  /** Its share of the month's score, in percent (0 for a trial KPI). */
  share: number;
  /** What it adds to the score: part × share. */
  adds: number | null;
}

export interface CalcRule {
  key: string;
  name: string;
  effect: 'reward' | 'penalty';
  /** The rule itself, when Django sends it (then its sentence and a 0 month are shown too). */
  rule: (PayRule & { month_amount?: number | null }) | null;
  /** The month's amount: + reward, − penalty. null: not worked out yet. */
  amount: number | null;
  /** The value the rule read this month («۹۳٫۸»), or a calculator's note. */
  detail: string;
  trial: boolean;
}

export interface Calc {
  kpis: CalcKpi[];
  score: number | null;
  rewards: CalcRule[];
  penalties: CalcRule[];
  /** Lines added by hand: before tax (overtime, a bonus, a correction) and after (an advance…). */
  handBefore: SlipLine[];
  handAfter: SlipLine[];
  /** null until the month's slip is shown. */
  totals: {
    base: number;
    official: number | null;
    kpiBonus: number;
    plus: number;
    minus: number;
    gross: number;
    insurance: number;
    tax: number;
    after: number;
    net: number;
  } | null;
}

const AFTER_TAX = new Set(['advance', 'deduction', 'loan']);

/** One of the «ماه‌ها» list: the score, and the net where the slip may be shown to this viewer. */
export interface CalcMonthRow extends PayMonth {
  score: number | null;
  net: number | null;
  final: boolean;
}

/** A KPI or rule of the month with a later version («… از آذر عوض شده»). */
export interface CalcChange {
  kind: 'kpi' | 'rule';
  id: number;
  name: string;
  /** `YYYY-MM`. */
  starts: string;
  before: Kpi & PayRule;
  after: Kpi & PayRule;
}

/** The extra fields a newer Django adds to the month (optional until it ships). */
export interface CalcExtras {
  rules?: (PayRule & { month_amount: number | null })[];
  /** The KPI bonus: this share of the base pay, times the month's score. */
  kpi_bonus_percent?: number | null;
  insurance_percent?: number | null;
  /** When the month was made final (lang `PayrollMonth.finalized_at`). */
  final_at?: string | null;
  /** The day the fixed pay in force was set from; null: the file's salary. */
  salary_since?: string | null;
  /** This month and the five before, newest first. */
  months?: CalcMonthRow[];
  changes?: CalcChange[];
  /** `YYYY-MM`: the month a one-off for this month goes in (this one, or the first after it not final). */
  next_open?: string;
  tax_brackets?: { upto: number | null; rate: number }[];
  objection_days?: number;
}

/** The penalty cap's refund: a rule line with no rule that gives back what penalties take over the cap. */
const isRefund = (line: SlipLine) =>
  (line.kind ?? 'rule') === 'rule' && line.rule === null && line.amount > 0;

export function workOut(data: MyMonth & CalcExtras): Calc {
  const counted = data.kpis.filter((kpi) => !kpi.trial);
  const weights = counted.reduce((sum, kpi) => sum + kpi.weight, 0) || 1;
  const kpis: CalcKpi[] = data.kpis.map((kpi) => {
    const share = kpi.trial ? 0 : (kpi.weight / weights) * 100;
    const part = kpi.detail?.part ?? null;
    return {
      id: kpi.id,
      name: kpi.name,
      direction: kpi.direction,
      target: kpi.target,
      worst: kpi.worst,
      unit: kpi.unit,
      trial: kpi.trial,
      value: kpi.detail?.value ?? null,
      part,
      share,
      adds: part === null || kpi.trial ? null : (part * share) / 100,
    };
  });

  const ruleLines = data.lines.filter((line) => (line.kind ?? 'rule') === 'rule');
  const used = new Set<SlipLine>();
  const fromRule = (rule: PayRule & { month_amount?: number | null }): CalcRule => {
    // By the rule's id (two rules may share a name); by name only for an answer without ids
    const line = ruleLines.find(
      (row) =>
        !used.has(row) && (row.rule === undefined ? row.label === rule.name : row.rule === rule.id),
    );
    if (line) used.add(line);
    return {
      key: `rule-${String(rule.id)}`,
      name: rule.name,
      effect: rule.effect,
      rule,
      amount: line ? line.amount : (rule.month_amount ?? (data.slip ? 0 : null)),
      detail: line?.detail ?? '',
      trial: rule.trial,
    };
  };
  const listed = (data.rules ?? []).map(fromRule);
  // Lines no listed rule explains (every line, until Django sends the rules; the penalty cap).
  const rest: CalcRule[] = ruleLines
    .filter((line) => !used.has(line))
    .map((line, index) => ({
      key: `line-${String(index)}`,
      name: line.label,
      // The cap's refund sits with the penalties it lowers
      effect: line.amount < 0 || isRefund(line) ? 'penalty' : 'reward',
      rule: null,
      amount: line.amount,
      detail: line.detail,
      trial: line.trial,
    }));
  const all = [...listed, ...rest];

  const handBefore = data.lines.filter(
    (line) => (line.kind ?? 'rule') !== 'rule' && !AFTER_TAX.has(line.kind ?? ''),
  );
  const handAfter = data.lines.filter((line) => AFTER_TAX.has(line.kind ?? ''));

  let totals: Calc['totals'] = null;
  if (data.slip) {
    const slip = data.slip;
    const paidLines = [...ruleLines, ...handBefore].filter((line) => !line.trial);
    // The penalty cap gives back what penalties take over it: a rule line with no rule. It lowers the penalties
    // (as Django's `deductions_total` does), it isn't a reward. `+ 0` turns −0 into 0, which would print «−۰»
    const minus =
      -paidLines
        .filter((line) => line.amount < 0 || isRefund(line))
        .reduce((s, l) => s + l.amount, 0) + 0;
    const plus = slip.gross - slip.base + minus;
    totals = {
      base: slip.base,
      official: (slip as { official?: number | null }).official ?? null,
      kpiBonus: slip.kpi_bonus,
      plus,
      minus,
      gross: slip.gross,
      insurance: slip.insurance,
      tax: slip.tax,
      after: slip.after_tax + slip.deduction,
      net: slip.net,
    };
  }

  return {
    kpis,
    score: data.score,
    rewards: all.filter((row) => row.effect === 'reward'),
    penalties: all.filter((row) => row.effect === 'penalty'),
    handBefore,
    handAfter,
    totals,
  };
}

/** A `YYYY-MM` month (Django's `starts`, `ends`, `next_open`) and back. */
export const monthKey = ({ year, month }: PayMonth) =>
  `${String(year)}-${String(month).padStart(2, '0')}`;
export const monthOfKey = (key: string): PayMonth => {
  const [year = '0', month = '1'] = key.split('-');
  return { year: Number(year), month: Number(month) };
};
