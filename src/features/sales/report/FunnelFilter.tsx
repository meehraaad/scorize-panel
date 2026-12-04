import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoiceOption, ChoiceOptions, ChoicePopover } from '@/components/ui/ChoicePopover';
import { Icon } from '@/components/ui/Icon';
import {
  FUNNEL_ENDS,
  type KindChoice,
  type ReportFilter,
  type SalesReport,
  type SourceGroup,
} from './api';
import { useReportFormat } from './format';
import { sourceName } from './sourceName';

const GROUPS: readonly SourceGroup[] = ['campaign', 'ads', 'site'];
const STARTS: readonly ReportFilter['start'][] = ['lead', 'consultation'];

/**
 * The funnel's title is its filter: «از [لیدهای ▾] [همهٔ منابع ▾] تا [قرارداد ▾]». Each pill opens a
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
  const second =
    filter.start === 'lead'
      ? sourceName(report, filter.source, t)
      : t(`report.funnel.kinds.${filter.kind || 'all'}`);
  return (
    <h2
      id={headingId}
      className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 font-display text-[19px] leading-loose font-semibold sm:text-[28px] sm:leading-loose"
    >
      <span>{t('report.funnel.from')}</span>
      <ChoicePopover
        label={t('report.funnel.startLabel')}
        text={t(`report.funnel.start.${filter.start}`)}
      >
        <ChoiceOptions
          label={t('report.funnel.startLabel')}
          options={STARTS}
          value={filter.start}
          name={(start) => t(`report.funnel.startOption.${start}`)}
          hint={(start) => t(`report.funnel.startHint.${start}`)}
          onPick={(start) => {
            if (start !== filter.start) onChange({ start, source: '', kind: '' });
          }}
        />
      </ChoicePopover>
      <ChoicePopover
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
      </ChoicePopover>
      <span>{t('report.funnel.to')}</span>
      <ChoicePopover
        label={t('report.funnel.endLabel')}
        text={t(`report.funnel.end.${filter.end}`)}
      >
        <ChoiceOptions
          label={t('report.funnel.endLabel')}
          options={FUNNEL_ENDS}
          value={filter.end}
          name={(end) => t(`report.funnel.end.${end}`)}
          hint={(end) => t(`report.funnel.endHint.${end}`)}
          onPick={(end) => onChange({ end })}
        />
      </ChoicePopover>
    </h2>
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
          <ChoiceOption selected={!value} onPick={() => onPick('')}>
            <span>{t('report.funnel.allSources')}</span>
            <span className="text-label font-normal text-text-2">{count(total)}</span>
          </ChoiceOption>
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
              <span aria-hidden="true" className="px-3 py-1 text-caption font-semibold text-text-2">
                {t(`report.funnel.groups.${group}`)}
              </span>
              {items.map((row) => (
                <ChoiceOption
                  key={row.code}
                  selected={value === row.code}
                  onPick={() => onPick(row.code)}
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
                    <span className="min-w-12 text-end text-label font-normal text-text-2">
                      {count(row.leads)}
                    </span>
                  </span>
                </ChoiceOption>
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
  value: KindChoice;
  onPick: (value: KindChoice) => void;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const { in_person: inPerson, online } = report.consultations;
  const options: { kind: KindChoice; count: number | null; dot: string }[] = [
    // All: one flow, a ring in the hero's own colour.
    { kind: '', count: inPerson + online, dot: 'bg-on-hero ring-[1.5px] ring-text-2 ring-inset' },
    { kind: 'in_person', count: inPerson, dot: 'bg-hero-series-1' },
    { kind: 'online', count: online, dot: 'bg-hero-series-2' },
    // Side by side: half of each kind's colour.
    { kind: 'split', count: null, dot: 'border-s-[5px] border-hero-series-1 bg-hero-series-2' },
  ];
  return (
    <div role="listbox" aria-label={t('report.funnel.kindLabel')} className="flex flex-col gap-0.5">
      {options.map((option) => (
        <ChoiceOption
          key={option.kind || 'all'}
          selected={value === option.kind}
          onPick={() => onPick(option.kind)}
        >
          <span className="flex items-center gap-2.5">
            <span aria-hidden="true" className={`size-2.5 flex-none rounded-sm ${option.dot}`} />
            <span className="flex flex-col text-start">
              <b className="font-semibold">{t(`report.funnel.kinds.${option.kind || 'all'}`)}</b>
              {option.kind === 'split' && (
                <span className="text-label font-normal text-text-2">
                  {t('report.funnel.kindHint.split')}
                </span>
              )}
            </span>
          </span>
          {option.count !== null && (
            <span className="text-label font-normal text-text-2">
              {format.number(option.count)}
            </span>
          )}
        </ChoiceOption>
      ))}
    </div>
  );
}
