import { payMonth } from '../pay/api';
import { myOverviewQuery, type ReportPeriod } from '../profileApi';

/** The period and month shift in the address (`?period=month&shift=-1`). */
export function workInput(params: URLSearchParams) {
  const period: ReportPeriod = params.get('period') === 'month' ? 'month' : 'week';
  const shift = Math.min(Number(params.get('shift')) || 0, 0);
  const month = payMonth(shift);
  return {
    period,
    shift,
    month,
    query: myOverviewQuery({
      period,
      includeTasks: true,
      ...(period === 'month' ? { year: month.year, month: month.month } : {}),
    }),
  };
}
