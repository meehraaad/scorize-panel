import { useTranslation } from 'react-i18next';
import { useFormat } from '@/lib/i18n/useFormat';
import type { ReportPeriod, SalesReport } from './api';

/** Today on this device's calendar, `YYYY-MM-DD`. */
export const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** The report's numbers as people read them: Persian digits, «۲۹٪», «۸٫۴۲ میلیارد», «۴:۱۲». */
export function useReportFormat() {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const round1 = (value: number) => Math.round(value * 10) / 10;

  /** «۱ آذر تا ۱۲ آذر ۱۴۰۵». */
  const range = (from: string, to: string) =>
    from === to ? f.date(to) : t('report.range', { from: f.dateShort(from), to: f.date(to) });

  return {
    number: (value: number) => f.number(value),
    /** A share (0–1) as «۲۹٪», one decimal under 10%; null («—») when there was nothing to divide. */
    percent: (share: number | null) => {
      if (share === null) return t('report.noRate');
      const value = share * 100;
      return t('report.percent', { n: f.number(value < 10 ? round1(value) : Math.round(value)) });
    },
    range,
    /** The header's line: the days, and «تا امروز» while the range is still running. */
    rangeText: (report: Pick<SalesReport, 'from' | 'to'>, period: ReportPeriod) => {
      const text = range(report.from, report.to);
      return period !== 'last' && period !== 'range' && report.to === today()
        ? t('report.untilToday', { range: text })
        : text;
    },
    /** «۸٫۴۲ میلیارد» / «۹۵ میلیون» (the unit, «تومان», is shown beside it). */
    money: (toman: number) =>
      toman >= 1_000_000_000
        ? t('report.billions', { n: f.number(Math.round(toman / 10_000_000) / 100) })
        : t('report.millions', { n: f.number(round1(toman / 1_000_000)) }),
    /** A total time: «۷۴ ساعت و ۲۰ دقیقه». */
    duration: (seconds: number) => {
      const minutes = Math.round(seconds / 60);
      const hours = Math.floor(minutes / 60);
      return hours
        ? t('report.calls.hours', { hours: f.number(hours), minutes: f.number(minutes % 60) })
        : t('report.calls.minutes', { minutes: f.number(minutes) });
    },
    /** One call's average as a clock: «۴:۱۲»; «—» without calls. */
    clock: (seconds: number, count: number) => {
      if (!count) return t('report.noRate');
      const each = Math.round(seconds / count);
      return t('report.clock', {
        minutes: f.number(Math.floor(each / 60)),
        seconds: f.digits(String(each % 60).padStart(2, '0')),
      });
    },
    /** A day's number for an axis: «۱۲». */
    dayNumber: (day: string) => f.dayMonth(day).day,
    dayShort: (day: string) => f.dateShort(day),
  };
}

export type ReportFormat = ReturnType<typeof useReportFormat>;
