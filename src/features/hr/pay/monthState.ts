import { useEffect, useRef } from 'react';
import {
  MANUAL,
  type Kpi,
  type KpiResults,
  type PayMonth,
  type Payroll,
  type ResultRow,
  type Slip,
} from './api';
import { useStartPayroll } from './mutations';

/** The month's pay worked out from its results and slips (the staff page and its pay band). */

export interface Missing {
  row: ResultRow;
  kpi: Kpi;
}

/** The month's hand-entered KPI values nobody has entered yet (trial KPIs don't count). */
export function missingValues(results: KpiResults): Missing[] {
  const kpis = new Map(results.kpis.map((kpi) => [kpi.id, kpi]));
  return results.rows.flatMap((row) =>
    row.kpis.flatMap((id) => {
      const kpi = kpis.get(id);
      return kpi && kpi.metric === MANUAL && !kpi.trial && row.results[String(id)] === undefined
        ? [{ row, kpi }]
        : [];
    }),
  );
}

/** What came on top of the base (a slip, or a month's totals). */
export const slipRewards = (slip: Pick<Slip, 'rewards_total' | 'gross' | 'base'>) =>
  slip.rewards_total ?? Math.max(slip.gross - slip.base, 0);
/** What was taken off: deductions, insurance and tax (a slip, or a month's totals). */
export const slipDeductions = (
  slip: Pick<Slip, 'deductions_total' | 'insurance' | 'tax' | 'deduction' | 'after_tax'>,
) => slip.deductions_total ?? slip.insurance + slip.tax + slip.deduction + slip.after_tax;

/**
 * Works a month's pay out as a draft once, when it has none yet: this month or last only (looking at
 * an older month never starts its pay), for pay's key. A failed start is tried again on the next
 * visit to that month.
 */
export function useDraftPay(
  month: PayMonth,
  shift: number,
  results: KpiResults | undefined,
  payroll: Payroll | undefined,
  enabled: boolean,
) {
  const start = useStartPayroll();
  const asked = useRef(new Set<string>());
  const key = `${String(month.year)}-${String(month.month)}`;
  const needed =
    enabled &&
    shift <= 0 &&
    shift >= -1 &&
    !!results &&
    !!payroll &&
    payroll.id === null &&
    !results.final;
  useEffect(() => {
    if (!needed || asked.current.has(key)) return;
    asked.current.add(key);
    start.mutate(month, { onError: () => asked.current.delete(key) });
  }, [needed, key, month, start]);
}
