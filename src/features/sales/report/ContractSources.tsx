import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ribbons } from '@/components/charts/Ribbons';
import { PHONE_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { rate, type ContractSourceGroup, type ReportFilter, type SalesReport } from './api';
import type { Comparison } from './compare';
import { useReportFormat } from './format';
import { useRtl } from './useRtl';

/** Each group's colour on the hero (board R3Report); the unknown is a dashed outline. */
const TONES: Record<ContractSourceGroup, string> = {
  campaign: 'var(--funnel-accent)',
  ads: 'var(--funnel-gold)',
  site: 'var(--hero-branch-visit)',
  unknown: 'var(--on-hero-3)',
};
const GROUPS: readonly ContractSourceGroup[] = ['campaign', 'ads', 'site', 'unknown'];
const VIEWS = ['chart', 'list'] as const;
/** The total's tile: gold on the hero (board R3Report). */
const TOTAL_TILE = {
  borderRadius: 20,
  background: 'rgb(227 184 108 / 0.14)',
  boxShadow: 'inset 0 0 0 1px rgb(227 184 108 / 0.4)',
};
/** The chart's rows: the ribbons end on them, so both use these sizes (px). */
const ROW = 56;
const GAP = 8;

interface Row {
  code: string;
  name: string;
  group: ContractSourceGroup;
  count: number;
  /** In the compared range; null without a comparison. */
  before: number | null;
}

/**
 * «منابع قراردادها» (board R3Report), the reverse funnel: every contract won in the range, back to
 * the source of its credited lead (lang `contract_sources`). Rooted at all the range's wins, so the
 * funnel's source and end don't change it. A chart (total → ribbons → rows) or a table; on phones a
 * sorted list with bars. Shares come from the raw counts and are only rounded on screen.
 */
export function ContractSources({
  report,
  filter,
  comparison,
}: {
  report: SalesReport;
  filter: ReportFilter;
  comparison: Comparison;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const rtl = useRtl();
  const phone = useMediaQuery(PHONE_QUERY);
  const headingId = useId();
  const [view, setView] = useState<'chart' | 'list'>('chart');
  const data = report.contract_sources;
  const other = comparison.other?.contract_sources ?? null;
  const range = format.rangeText(report, filter.period);

  const rows: Row[] = data.sources.map((row) => ({
    ...row,
    before: other ? (other.sources.find((found) => found.code === row.code)?.count ?? 0) : null,
  }));
  // A source with wins only in the compared range keeps its row, at 0.
  for (const row of other?.sources ?? []) {
    if (!rows.some((found) => found.code === row.code))
      rows.push({ ...row, count: 0, before: row.count });
  }
  const nameOf = (row: Row) =>
    row.group === 'unknown'
      ? t('report.contractSources.unknownName')
      : row.name || t('report.funnel.unknownSourceName');
  const groupOf = (row: Row) => t(`report.contractSources.groups.${row.group}`);
  const shareOf = (row: Row) => format.percent(rate(row.count, data.total));
  const change = (row: Row) => {
    if (row.before === null) return null;
    if (row.before === 0 && row.count > 0)
      return (
        <span
          role="img"
          aria-label={t('report.contractSources.newAria', { other: comparison.name })}
          className="inline-flex items-center rounded-full border px-2 text-caption font-bold whitespace-nowrap text-on-hero-2"
        >
          {t('report.contractSources.new')}
        </span>
      );
    return comparison.difference(row.count, row.before, 'plain', 'up', true);
  };

  const shown = phone ? 'bars' : data.total === 0 ? 'empty' : view;
  return (
    <section
      aria-labelledby={headingId}
      className="relative isolate flex flex-col gap-4 overflow-hidden rounded-3xl bg-money-hero px-4 py-5 text-on-hero shadow-hero sm:gap-5 sm:rounded-4xl sm:px-7 sm:pt-6 sm:pb-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background: `radial-gradient(50% 70% at ${rtl ? '100%' : '0%'} 0%, rgb(212 166 92 / 0.16), transparent 70%)`,
        }}
      />
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1.5" style={{ maxWidth: '64ch' }}>
          <h2 id={headingId} className="m-0 font-display text-section font-semibold">
            {t('report.contractSources.title')}
          </h2>
          <p className="m-0 text-small leading-relaxed text-on-hero-2">
            {t('report.contractSources.rule')}
          </p>
        </div>
        {phone ? (
          <span className="text-small text-on-hero-2">
            <b className="font-display text-[22px] text-funnel-gold">{format.number(data.total)}</b>{' '}
            {t('report.contractSources.contracts')}
          </span>
        ) : (
          data.total > 0 && (
            <div
              role="group"
              aria-label={t('report.contractSources.view')}
              className="grid grid-flow-col gap-1 rounded-xl bg-hero-raised p-1"
            >
              {VIEWS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={view === value}
                  onClick={() => setView(value)}
                  className="min-h-9 cursor-pointer rounded-lg px-3.5 text-small font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  style={
                    view === value
                      ? { background: 'var(--on-hero)', color: 'var(--hero)' }
                      : { color: 'var(--on-hero-2)' }
                  }
                >
                  {t(`report.contractSources.${value}`)}
                </button>
              ))}
            </div>
          )
        )}
      </div>

      {data.total === 0 && (
        <div className="flex items-center gap-5 py-2 sm:gap-6">
          <span
            className="flex flex-none flex-col items-center justify-center rounded-3xl bg-hero-raised"
            style={{ width: phone ? 96 : 128, height: phone ? 96 : 128 }}
          >
            <b className="font-display" style={{ fontSize: 40, lineHeight: 1.1 }}>
              {format.number(0)}
            </b>
            <span className="text-label text-on-hero-2">
              {t('report.contractSources.contracts')}
            </span>
          </span>
          <span className="flex flex-col gap-1.5">
            <b className="text-base font-semibold">
              {t('report.contractSources.empty.title', { range })}
            </b>
            <span className="text-small text-on-hero-2">
              {t('report.contractSources.empty.text')}
            </span>
          </span>
        </div>
      )}

      {data.total > 0 && shown === 'chart' && (
        <div
          className="grid"
          style={{ gridTemplateColumns: '150px minmax(120px, 220px) minmax(0, 1fr)' }}
        >
          <div
            className="flex flex-col items-center justify-center gap-0.5 p-3 text-center"
            style={TOTAL_TILE}
          >
            <b className="font-display leading-[1.15] text-funnel-gold" style={{ fontSize: 44 }}>
              {format.number(data.total)}
            </b>
            <span className="text-small">{t('report.contractSources.contracts')}</span>
            {other && (
              <span className="flex flex-col items-center gap-1 text-caption text-on-hero-2">
                {comparison.before(format.number(other.total))}
                {comparison.count(data.total, other.total, 'up', true)}
              </span>
            )}
          </div>
          <Ribbons
            parts={rows.map((row) => ({
              key: row.code,
              value: row.count,
              tone: TONES[row.group],
              dashed: row.group === 'unknown',
            }))}
            rowHeight={ROW}
            gap={GAP}
            rtl={rtl}
            inset={TOTAL_TILE.borderRadius}
          />
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {rows.map((row) => (
              <li
                key={row.code}
                className="flex h-14 items-center gap-3 rounded-[14px] bg-hero-raised px-3.5"
              >
                <Swatch group={row.group} tall />
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="truncate text-sm font-semibold">{nameOf(row)}</b>
                  <span className="text-caption text-on-hero-2">{groupOf(row)}</span>
                </span>
                {row.before !== null && (
                  <span className="flex items-center justify-end gap-2 text-caption text-on-hero-2">
                    {comparison.before(format.number(row.before))}
                    {change(row)}
                  </span>
                )}
                <b className="w-11 text-end font-display text-[19px] font-bold">
                  {format.number(row.count)}
                </b>
                <span className="w-14 text-end text-small text-on-hero-2">{shareOf(row)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {data.total > 0 && shown === 'list' && (
        <table className="w-full border-collapse text-sm">
          <caption className="pb-2 text-start text-label text-on-hero-2">
            {t('report.contractSources.caption', { n: format.number(data.total), range })}
          </caption>
          <thead>
            <tr className="text-caption text-on-hero-2">
              <th scope="col" className="px-1.5 py-2 text-start font-medium">
                {t('report.contractSources.columns.source')}
              </th>
              <th scope="col" className="px-1.5 py-2 text-start font-medium">
                {t('report.contractSources.columns.group')}
              </th>
              <th scope="col" className="px-1.5 py-2 text-end font-medium">
                {t('report.contractSources.columns.count')}
              </th>
              <th scope="col" className="px-1.5 py-2 text-end font-medium">
                {t('report.contractSources.columns.share')}
              </th>
              {other && (
                <th scope="col" className="px-1.5 py-2 text-end font-medium">
                  {comparison.name}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.code} className="border-t border-hero-line">
                <th scope="row" className="px-1.5 py-2.5 text-start font-semibold">
                  {nameOf(row)}
                </th>
                <td className="px-1.5 py-2.5 text-on-hero-2">{groupOf(row)}</td>
                <td className="px-1.5 py-2.5 text-end font-bold">{format.number(row.count)}</td>
                <td className="px-1.5 py-2.5 text-end text-on-hero-2">{shareOf(row)}</td>
                {row.before !== null && (
                  <td className="px-1.5 py-2.5 text-end text-on-hero-2">
                    <span className="inline-flex items-center gap-2">
                      {format.number(row.before)}
                      {change(row)}
                    </span>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {data.total > 0 && shown === 'bars' && (
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {rows.map((row) => (
            <li
              key={row.code}
              aria-label={t('report.contractSources.row', {
                name: nameOf(row),
                group: groupOf(row),
                count: format.number(row.count),
                share: shareOf(row),
              })}
              className="flex flex-col gap-1.5"
            >
              <span className="flex items-baseline gap-2" aria-hidden="true">
                <b className="min-w-0 flex-1 truncate text-sm font-semibold">{nameOf(row)}</b>
                <b className="text-[15px]">{format.number(row.count)}</b>
                <span className="w-12 text-end text-caption text-on-hero-2">{shareOf(row)}</span>
              </span>
              <span aria-hidden="true" className="block h-2 overflow-hidden rounded bg-hero-raised">
                <span
                  className="block h-full rounded"
                  style={{
                    width: `${String((row.count / data.total) * 100)}%`,
                    background: row.group === 'unknown' ? 'transparent' : TONES[row.group],
                    border: row.group === 'unknown' ? `1.5px dashed ${TONES.unknown}` : undefined,
                  }}
                />
              </span>
              <span className="flex flex-wrap items-center gap-2 text-caption text-on-hero-2">
                {groupOf(row)}
                {row.before !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    {comparison.before(format.number(row.before))}
                    {change(row)}
                  </>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}

      {data.total > 0 && (
        <p className="m-0 flex flex-wrap gap-x-4 gap-y-1.5 text-caption text-on-hero-2">
          {GROUPS.map((group) => (
            <span key={group} className="inline-flex items-center gap-1.5">
              <Swatch group={group} />
              {group === 'unknown'
                ? t('report.contractSources.legendUnknown')
                : t(`report.contractSources.groups.${group}`)}
            </span>
          ))}
          <span>{t('report.contractSources.rounding')}</span>
        </p>
      )}
    </section>
  );
}

function Swatch({ group, tall = false }: { group: ContractSourceGroup; tall?: boolean }) {
  const unknown = group === 'unknown';
  return (
    <span
      aria-hidden="true"
      className={`flex-none rounded ${tall ? 'h-7 w-3' : 'size-3'}`}
      style={{
        background: unknown ? 'transparent' : TONES[group],
        border: unknown ? `1.5px dashed ${TONES.unknown}` : undefined,
        boxSizing: 'border-box',
      }}
    />
  );
}
