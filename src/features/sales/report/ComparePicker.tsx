import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { LazyDatePicker } from '@/components/ui/LazyDatePicker';
import { Sheet } from '@/components/ui/Sheet';
import { monthRange } from '@/lib/calendar';
import {
  COMPARES,
  MAX_RANGE_DAYS,
  compareProblem,
  daysIn,
  type Compare,
  type ReportFilter,
} from './api';
import { today, useReportFormat } from './format';

const DateRangeDialog = lazy(() => import('@/components/ui/DateRangeDialog'));
const CHOICES: readonly Compare[] = ['', ...COMPARES];
type CompareChoice = Pick<ReportFilter, 'compare' | 'cfrom' | 'cto'>;

const shift = (day: string, count: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
};

/** The days lang compares with for `previous` (`compare_days`): last month's month before, else as
 * many days right before. Null until the range's days are known. */
function previousDays(filter: ReportFilter, from: string, to: string) {
  if (!from || !to) return null;
  if (filter.period === 'last') {
    const month = monthRange('persian', -2);
    return { from: month.from, to: month.to };
  }
  const length = daysIn(from, to);
  return { from: shift(from, -length), to: shift(from, -1) };
}

/** Each choice's name and its one-line hint (the days, where they are known here). */
function useChoiceText(filter: ReportFilter, from: string, to: string) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const previous = previousDays(filter, from, to);
  return {
    name: (choice: Compare) => t(`report.compare.choices.${choice || 'none'}`),
    hint: (choice: Compare) => {
      if (choice === 'previous' && previous)
        return t('report.compare.hints.previousDays', {
          range: format.range(previous.from, previous.to),
        });
      if (choice === 'range' && filter.compare === 'range' && filter.cfrom && filter.cto)
        return format.range(filter.cfrom, filter.cto);
      return t(`report.compare.hints.${choice || 'none'}`);
    },
  };
}

/**
 * «مقایسه با» beside the report's range (boards R2Compare, R2ComparePhone): none, the range right
 * before, the same days a year back, or two chosen days. A popover from `sm` up, whose «بازهٔ دیگر»
 * opens the range calendar; on a phone, a sheet with the same choices and two day fields.
 */
export function ComparePicker({
  filter,
  from,
  to,
  onPick,
}: {
  filter: ReportFilter;
  /** The report's own days, once loaded ('' before). */
  from: string;
  to: string;
  onPick: (next: CompareChoice) => void;
}) {
  const { t } = useTranslation('sales');
  const text = useChoiceText(filter, from, to);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const [sheet, setSheet] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const on = filter.compare !== '';
  const label =
    filter.compare === 'range' && filter.cfrom && filter.cto
      ? text.hint('range')
      : t(`report.compare.short.${filter.compare || 'none'}`);

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const pick = (choice: Compare) => {
    setOpen(false);
    if (choice === 'range') setCalendar(true);
    else onPick({ compare: choice, cfrom: '', cto: '' });
  };
  const trigger = `flex min-h-12 items-center gap-2 rounded-2xl px-3.5 text-[14.5px] font-semibold whitespace-nowrap ${
    on ? 'border-[1.5px] border-primary bg-tint' : 'border border-line-2 bg-surface'
  }`;

  return (
    <>
      <span className="relative inline-flex max-sm:hidden">
        <button
          ref={button}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setOpen((value) => !value)}
          className={trigger}
        >
          <Icon name="compare" size={18} />
          <span>
            {on ? (
              <>
                <span className="font-medium text-text-2">{t('report.compare.with')} </span>
                {label}
              </>
            ) : (
              t('report.compare.off')
            )}
          </span>
          <Icon name="chevronDown" size={16} />
        </button>
        {open && (
          <div
            ref={panel}
            id={id}
            role="listbox"
            aria-label={t('report.compare.title')}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                setOpen(false);
                button.current?.focus();
              }
            }}
            className="absolute end-0 top-[calc(100%+8px)] z-20 flex w-[360px] max-w-[85vw] flex-col gap-0.5 rounded-card-sm bg-surface p-2 shadow-float"
          >
            {CHOICES.map((choice) => {
              const selected = filter.compare === choice;
              return (
                <button
                  key={choice || 'none'}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => pick(choice)}
                  className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl py-1.5 ps-3.5 pe-3 text-start transition-colors focus-visible:outline-2 focus-visible:outline-focus ${
                    selected ? 'bg-tint' : 'hover:bg-canvas'
                  }`}
                >
                  <span className="flex flex-col gap-0.5">
                    <b className="text-[15px] font-semibold">{text.name(choice)}</b>
                    <span className="text-label text-text-2">{text.hint(choice)}</span>
                  </span>
                  {selected && <Icon name="check" size={18} />}
                </button>
              );
            })}
          </div>
        )}
        {calendar && (
          <Suspense fallback={null}>
            <DateRangeDialog
              from={filter.cfrom}
              to={filter.cto}
              max={today()}
              onPick={(cfrom, cto) => onPick({ compare: 'range', cfrom, cto })}
              onClose={() => setCalendar(false)}
            />
          </Suspense>
        )}
      </span>
      {/* A phone: one button, opening the sheet. */}
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setSheet(true)}
        className={`${trigger} min-w-0 basis-full max-sm:order-last sm:hidden`}
      >
        <Icon name="compare" size={18} />
        <span className="min-w-0 flex-1 truncate text-start">
          {on ? (
            <>
              <span className="font-medium text-text-2">{t('report.compare.with')} </span>
              {label}
            </>
          ) : (
            t('report.compare.off')
          )}
        </span>
        <Icon name="chevronDown" size={16} />
      </button>
      <Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        title={t('report.compare.title')}
        closeLabel={t('report.phone.close')}
      >
        {/* Mounted per opening, so it starts from the page's current choice. */}
        {sheet && (
          <CompareForm
            filter={filter}
            from={from}
            to={to}
            onPick={(next) => {
              onPick(next);
              setSheet(false);
            }}
          />
        )}
      </Sheet>
    </>
  );
}

/** The phone's sheet (board R2ComparePhone): nothing changes until «نمایش مقایسه». */
function CompareForm({
  filter,
  from,
  to,
  onPick,
}: {
  filter: ReportFilter;
  from: string;
  to: string;
  onPick: (next: CompareChoice) => void;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const text = useChoiceText(filter, from, to);
  const [compare, setCompare] = useState<Compare>(filter.compare);
  const [cfrom, setFrom] = useState(filter.cfrom);
  const [cto, setTo] = useState(filter.cto);
  const ranged = compare === 'range';
  const problem = compareProblem({ compare, cfrom, cto });
  const row = (on: boolean) =>
    `flex min-h-row cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 px-4 text-[15px] ${
      on ? 'border-primary bg-row-highlight' : 'border-hair'
    }`;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!problem) onPick(ranged ? { compare, cfrom, cto } : { compare, cfrom: '', cto: '' });
      }}
    >
      {from && to && (
        <span className="-mt-2 text-label text-text-2">
          {t('report.compare.thisRange', { range: format.range(from, to) })}
        </span>
      )}
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="sr-only">{t('report.compare.title')}</legend>
        {CHOICES.filter((choice) => choice !== 'range').map((choice) => (
          <label key={choice || 'none'} className={row(compare === choice)}>
            <span>
              <b className="font-semibold">{text.name(choice)}</b>
              <span className="text-text-2">
                {t('report.phone.days', { range: text.hint(choice) })}
              </span>
            </span>
            <input
              type="radio"
              name="compare"
              checked={compare === choice}
              onChange={() => setCompare(choice)}
              className="size-5 accent-primary"
            />
          </label>
        ))}
        <div className={`${row(ranged)} flex-col items-stretch gap-3 py-1.5 pb-4`}>
          <label className="flex min-h-11 cursor-pointer items-center justify-between">
            <b className="font-semibold">{text.name('range')}</b>
            <input
              type="radio"
              name="compare"
              checked={ranged}
              onChange={() => setCompare('range')}
              className="size-5 accent-primary"
            />
          </label>
          {ranged && (
            <div className="grid grid-cols-2 gap-2.5">
              <LazyDatePicker
                label={t('report.phone.from')}
                value={cfrom}
                onChange={setFrom}
                max={cto || today()}
                error={
                  problem === 'tooLong'
                    ? t('report.phone.tooLong', { n: format.number(MAX_RANGE_DAYS) })
                    : undefined
                }
              />
              <LazyDatePicker
                label={t('report.phone.to')}
                value={cto}
                onChange={setTo}
                min={cfrom || undefined}
                max={today()}
              />
            </div>
          )}
          {ranged && (
            <span className="text-caption text-text-2">
              {t('report.compare.rangeNote', { n: format.number(MAX_RANGE_DAYS) })}
            </span>
          )}
        </div>
      </fieldset>
      <Button type="submit" size="lg" shape="pill" disabled={Boolean(problem)}>
        {t('report.compare.show')}
      </Button>
    </form>
  );
}
