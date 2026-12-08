import { useTranslation } from 'react-i18next';
import { useFormat } from '@/lib/i18n/useFormat';
import type { MyMonth } from '../me/api';
import { firstDayOf } from '../pay/api';
import type { Calc, CalcExtras } from './model';

/** The slip as printed: one plain table of the month's lines and totals, hidden on screen. */
export function PrintSlip({
  data,
  calc,
  name,
}: {
  data: MyMonth & CalcExtras;
  calc: Calc;
  name: string;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const totals = calc.totals;
  if (!totals) return null;
  const signed = (amount: number) =>
    amount === 0 ? f.number(0) : `${amount > 0 ? '+' : '−'}${f.number(Math.abs(amount))}`;
  const rows: [string, string][] = [];
  if (totals.official !== null) {
    rows.push([t('calc.official'), f.number(totals.official)]);
    rows.push([t('calc.extra'), f.number(totals.base - totals.official)]);
  }
  rows.push([t('calc.fixedTotal'), f.number(totals.base)]);
  if (totals.kpiBonus) rows.push([t('calc.kpiBonus'), signed(totals.kpiBonus)]);
  for (const row of [...calc.rewards, ...calc.penalties])
    if (row.amount && !row.trial) rows.push([row.name, signed(row.amount)]);
  for (const line of calc.handBefore) if (line.amount) rows.push([line.label, signed(line.amount)]);
  rows.push([t('calc.gross'), f.number(totals.gross)]);
  rows.push([t('calc.insurance'), signed(-totals.insurance)]);
  rows.push([t('calc.tax'), signed(-totals.tax)]);
  for (const line of calc.handAfter) rows.push([line.label, signed(-Math.abs(line.amount))]);

  return (
    <section data-print-slip className="hidden text-black print:block">
      <h1 className="m-0 mb-1 text-title font-bold">
        {t('calc.print.title', { month: f.monthYear(firstDayOf(data)) })}
      </h1>
      <p className="m-0 mb-4 text-body">
        {name}
        {data.final &&
          data.final_at &&
          ` · ${t('calc.state.final', { date: f.date(data.final_at) })}`}
      </p>
      <table className="w-full border-collapse text-body">
        <tbody>
          {rows.map(([label, amount], index) => (
            <tr key={index} className="border-b border-black/20">
              <th scope="row" className="py-1.5 text-start font-normal">
                {label}
              </th>
              <td className="py-1.5 text-end tabular-nums" dir="ltr">
                {amount}
              </td>
            </tr>
          ))}
          <tr>
            <th scope="row" className="pt-3 text-start font-bold">
              {t('calc.netPaid')}
            </th>
            <td className="pt-3 text-end font-bold tabular-nums">
              {t('toman', { amount: f.number(totals.net) })}
            </td>
          </tr>
        </tbody>
      </table>
      {calc.score !== null && (
        <p className="m-0 mt-4 text-small">
          {t('calc.scoreIs', { n: t('calc.percent', { n: f.number(calc.score) }) })}
        </p>
      )}
    </section>
  );
}
