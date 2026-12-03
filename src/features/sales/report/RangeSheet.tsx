import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { LazyDatePicker } from '@/components/ui/LazyDatePicker';
import { Sheet } from '@/components/ui/Sheet';
import { monthRange } from '@/lib/calendar';
import { calendarKind } from '@/lib/i18n/useCalendar';
import {
  MAX_RANGE_DAYS,
  REPORT_PERIODS,
  tooLong,
  type ReportFilter,
  type ReportPeriod,
} from './api';
import { today, useReportFormat } from './format';

/** The days each fixed period covers, as the radio rows show them («این ماه، ۱ تا ۱۲ آذر»). */
function periodDays(period: Exclude<ReportPeriod, 'range'>, language: string) {
  const kind = calendarKind(language);
  if (period === 'last') return monthRange(kind, -1);
  return { from: monthRange(kind, period === 'quarter' ? -2 : 0).from, to: today() };
}

/**
 * The phone's range picker (board `PhoneRange`): the fixed periods with their days, and «بازهٔ
 * دیگر» with its two days. Nothing changes until «نمایش گزارش».
 */
export function RangeSheet({
  open,
  onClose,
  filter,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  filter: ReportFilter;
  onPick: (next: Pick<ReportFilter, 'period' | 'from' | 'to'>) => void;
}) {
  const { t } = useTranslation('sales');
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('report.period')}
      closeLabel={t('report.phone.close')}
    >
      {/* Mounted per opening, so it starts from the page's current range. */}
      <RangeForm
        filter={filter}
        onPick={(next) => {
          onPick(next);
          onClose();
        }}
      />
    </Sheet>
  );
}

function RangeForm({
  filter,
  onPick,
}: {
  filter: ReportFilter;
  onPick: (next: Pick<ReportFilter, 'period' | 'from' | 'to'>) => void;
}) {
  const { t, i18n } = useTranslation('sales');
  const format = useReportFormat();
  const [period, setPeriod] = useState<ReportPeriod>(filter.period);
  const [from, setFrom] = useState(filter.from);
  const [to, setTo] = useState(filter.to);
  const ranged = period === 'range';
  const chosen = from !== '' && to !== '' && from <= to;
  const long = ranged && chosen && tooLong({ period, from, to });
  const ready = !ranged || (chosen && !long);
  const row = (on: boolean) =>
    `flex min-h-row cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 px-4 text-[15px] ${
      on ? 'border-primary bg-row-highlight' : 'border-hair'
    }`;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onPick(ranged ? { period, from, to } : { period, from: '', to: '' });
      }}
    >
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="sr-only">{t('report.period')}</legend>
        {REPORT_PERIODS.map((value) => {
          const days = periodDays(value, i18n.language);
          return (
            <label key={value} className={row(period === value)}>
              <span>
                <b className="font-semibold">{t(`report.periods.${value}`)}</b>
                <span className="text-text-2">
                  {t('report.phone.days', { range: format.range(days.from, days.to) })}
                </span>
              </span>
              <input
                type="radio"
                name="period"
                checked={period === value}
                onChange={() => setPeriod(value)}
                className="size-5 accent-primary"
              />
            </label>
          );
        })}
        <div className={`${row(ranged)} flex-col items-stretch gap-3 py-1.5 pb-4`}>
          <label className="flex min-h-11 cursor-pointer items-center justify-between">
            <b className="font-semibold">{t('report.phone.other')}</b>
            <input
              type="radio"
              name="period"
              checked={ranged}
              onChange={() => setPeriod('range')}
              className="size-5 accent-primary"
            />
          </label>
          {ranged && (
            <div className="grid grid-cols-2 gap-2.5">
              <LazyDatePicker
                label={t('report.phone.from')}
                value={from}
                onChange={setFrom}
                max={to || today()}
                error={
                  long ? t('report.phone.tooLong', { n: format.number(MAX_RANGE_DAYS) }) : undefined
                }
              />
              <LazyDatePicker
                label={t('report.phone.to')}
                value={to}
                onChange={setTo}
                min={from || undefined}
                max={today()}
              />
            </div>
          )}
        </div>
      </fieldset>
      <Button type="submit" size="lg" shape="pill" disabled={!ready}>
        {t('report.phone.show')}
      </Button>
    </form>
  );
}
