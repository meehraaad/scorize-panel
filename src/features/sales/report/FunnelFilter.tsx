import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import type { ConsultationKind, ReportFilter, SalesReport, SourceGroup } from './api';
import { useReportFormat } from './format';

const GROUPS: readonly SourceGroup[] = ['campaign', 'ads', 'site'];
const STARTS: readonly ReportFilter['start'][] = ['lead', 'consultation'];

/**
 * The funnel's title is its filter: «از [لیدهای ▾] [همهٔ منابع ▾] تا قرارداد». Each pill opens a
 * listbox; a pick closes it and writes the address.
 */
export function FunnelFilter({
  filter,
  report,
  onChange,
  headingId,
}: {
  filter: ReportFilter;
  report: SalesReport;
  onChange: (next: Partial<ReportFilter>) => void;
  headingId: string;
}) {
  const { t } = useTranslation('sales');
  const source = report.sources.find((row) => row.code === filter.source);
  const second =
    filter.start === 'lead'
      ? (source?.name ?? t('report.funnel.allSources'))
      : t(`report.funnel.kinds.${filter.kind || 'both'}`);
  return (
    <h2
      id={headingId}
      className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 font-display text-[19px] leading-[2] font-semibold sm:text-[28px] sm:leading-[1.9]"
    >
      <span>{t('report.funnel.from')}</span>
      <Choice label={t('report.funnel.startLabel')} text={t(`report.funnel.start.${filter.start}`)}>
        <StartOptions
          value={filter.start}
          onPick={(start) => {
            if (start !== filter.start) onChange({ start, source: '', kind: '' });
          }}
        />
      </Choice>
      <Choice
        label={t(filter.start === 'lead' ? 'report.funnel.sourceLabel' : 'report.funnel.kindLabel')}
        text={second}
        wide={filter.start === 'lead'}
      >
        {filter.start === 'lead' ? (
          <SourceOptions
            report={report}
            value={filter.source}
            onPick={(code) => onChange({ source: code })}
          />
        ) : (
          <KindOptions report={report} value={filter.kind} onPick={(kind) => onChange({ kind })} />
        )}
      </Choice>
      <span>{t('report.funnel.to')}</span>
    </h2>
  );
}

/** A pill in the sentence and its popover, which closes on a pick (any option), Escape or a tap outside. */
function Choice({
  label,
  text,
  wide = false,
  children,
}: {
  label: string;
  text: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = (focus = true) => {
    setOpen(false);
    if (focus) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    // The picked option (or the search field) takes the keyboard.
    const first =
      panel.current?.querySelector<HTMLElement>('input, [aria-selected="true"]') ??
      panel.current?.querySelector<HTMLElement>('[role="option"]');
    first?.focus();
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const keys = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const options = [...(panel.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const at = options.findIndex((option) => option === document.activeElement);
    const next =
      options[
        event.key === 'ArrowDown' ? Math.min(at + 1, options.length - 1) : Math.max(at - 1, 0)
      ];
    if (next) {
      event.preventDefault();
      next.focus();
    }
  };

  return (
    <span className="relative inline-flex">
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`${label}: ${text}`}
        onClick={() => setOpen((value) => !value)}
        className={`mx-0.5 inline-flex min-h-11 items-center gap-1.5 rounded-[14px] px-2 pt-0.5 pb-1 leading-normal font-bold text-on-hero shadow-[inset_0_-2px_0_var(--funnel-accent)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-hero sm:ps-2.5 sm:pe-3.5 sm:pb-1.5 ${
          open ? 'bg-on-hero/20' : 'bg-on-hero/10 hover:bg-on-hero/15'
        }`}
      >
        {text}
        <Icon name="chevronDown" size={18} />
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          onKeyDown={keys}
          onClick={(event) => {
            if ((event.target as HTMLElement).closest('[role="option"]')) close();
          }}
          className={`absolute start-0 top-[calc(100%+10px)] z-20 flex max-w-[calc(100vw-48px)] flex-col gap-0.5 rounded-[20px] bg-surface p-2 font-sans text-[15px] leading-normal font-medium text-text shadow-float ${
            wide ? 'w-[320px] gap-1 p-2.5 sm:w-[380px]' : 'w-[280px] sm:w-[300px]'
          }`}
        >
          {children}
        </div>
      )}
    </span>
  );
}

const optionClass = (selected: boolean) =>
  `flex min-h-12 w-full items-center justify-between gap-3 rounded-xl py-1.5 ps-3.5 pe-3 text-start transition-colors focus-visible:outline-2 focus-visible:outline-focus ${
    selected ? 'bg-tint font-semibold' : 'hover:bg-canvas'
  }`;

function StartOptions({
  value,
  onPick,
}: {
  value: ReportFilter['start'];
  onPick: (value: ReportFilter['start']) => void;
}) {
  const { t } = useTranslation('sales');
  return (
    <div
      role="listbox"
      aria-label={t('report.funnel.startLabel')}
      className="flex flex-col gap-0.5"
    >
      {STARTS.map((start) => (
        <button
          key={start}
          type="button"
          role="option"
          aria-selected={value === start}
          onClick={() => onPick(start)}
          className={optionClass(value === start)}
        >
          <span className="flex flex-col gap-0.5">
            <b className="font-semibold">{t(`report.funnel.startOption.${start}`)}</b>
            <span className="text-[13px] font-normal text-text-2">
              {t(`report.funnel.startHint.${start}`)}
            </span>
          </span>
          {value === start && <Icon name="check" size={18} />}
        </button>
      ))}
    </div>
  );
}

function SourceOptions({
  report,
  value,
  onPick,
}: {
  report: SalesReport;
  value: string;
  onPick: (code: string) => void;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const [query, setQuery] = useState('');
  const asked = query.trim();
  const rows = report.sources.filter((row) => !asked || row.name.includes(asked));
  const largest = Math.max(1, ...report.sources.map((row) => row.leads));
  const total = report.sources.reduce((sum, row) => sum + row.leads, 0);
  const count = (leads: number) => t('report.funnel.leads', { n: format.number(leads) });
  return (
    <>
      <label className="flex h-11 items-center gap-2 rounded-xl bg-track px-3 text-text-2">
        <Icon name="search" size={17} />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('report.funnel.search')}
          aria-label={t('report.funnel.search')}
          className="min-w-0 flex-1 border-0 bg-transparent text-base text-text outline-none sm:text-sm"
        />
      </label>
      <div
        role="listbox"
        aria-label={t('report.funnel.sourceLabel')}
        className="flex max-h-[min(420px,60vh)] flex-col gap-0.5 overflow-y-auto"
      >
        {!asked && (
          <button
            type="button"
            role="option"
            aria-selected={!value}
            onClick={() => onPick('')}
            className={optionClass(!value)}
          >
            <span>{t('report.funnel.allSources')}</span>
            <span className="text-[13px] font-normal text-text-2">{count(total)}</span>
          </button>
        )}
        {GROUPS.map((group) => {
          const items = rows.filter((row) => row.group === group);
          if (!items.length) return null;
          return (
            <div
              key={group}
              role="group"
              aria-label={t(`report.funnel.groups.${group}`)}
              className="flex flex-col gap-0.5 pt-1"
            >
              <span
                aria-hidden="true"
                className="px-3 py-1 text-[12.5px] font-semibold text-text-2"
              >
                {t(`report.funnel.groups.${group}`)}
              </span>
              {items.map((row) => (
                <button
                  key={row.code}
                  type="button"
                  role="option"
                  aria-selected={value === row.code}
                  onClick={() => onPick(row.code)}
                  className={optionClass(value === row.code)}
                >
                  <span className="min-w-0 truncate">{row.name}</span>
                  <span className="flex flex-none items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="flex h-1.5 w-[54px] overflow-hidden rounded-full bg-track"
                    >
                      <span
                        className="rounded-full bg-primary"
                        style={{ width: `${String(Math.round((row.leads / largest) * 100))}%` }}
                      />
                    </span>
                    <span className="min-w-12 text-end text-[13px] font-normal text-text-2">
                      {count(row.leads)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          );
        })}
        {!rows.length && (
          <p className="m-0 px-3 py-2 text-sm text-text-2">{t('report.funnel.noMatch')}</p>
        )}
      </div>
    </>
  );
}

function KindOptions({
  report,
  value,
  onPick,
}: {
  report: SalesReport;
  value: ConsultationKind | '';
  onPick: (value: ConsultationKind | '') => void;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const { in_person: inPerson, online } = report.consultations;
  const options: { kind: ConsultationKind | ''; count: number; dot: string }[] = [
    {
      kind: '',
      count: inPerson + online,
      dot: 'bg-[linear-gradient(90deg,var(--hero-series-1)_50%,var(--hero-series-2)_50%)]',
    },
    { kind: 'in_person', count: inPerson, dot: 'bg-hero-series-1' },
    { kind: 'online', count: online, dot: 'bg-hero-series-2' },
  ];
  return (
    <div role="listbox" aria-label={t('report.funnel.kindLabel')} className="flex flex-col gap-0.5">
      {options.map((option) => (
        <button
          key={option.kind || 'both'}
          type="button"
          role="option"
          aria-selected={value === option.kind}
          onClick={() => onPick(option.kind)}
          className={optionClass(value === option.kind)}
        >
          <span className="flex items-center gap-2.5">
            <span aria-hidden="true" className={`size-2.5 flex-none rounded-[3px] ${option.dot}`} />
            <b className="font-semibold">{t(`report.funnel.kinds.${option.kind || 'both'}`)}</b>
          </span>
          <span className="text-[13px] font-normal text-text-2">{format.number(option.count)}</span>
        </button>
      ))}
    </div>
  );
}
