import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Icon } from '@/components/ui/Icon';
import { IconLink } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageStack } from '@/components/ui/PageColumns';
import { PeriodFilter } from '@/components/ui/PeriodFilter';
import {
  MAX_RANGE_DAYS,
  REPORT_PERIODS,
  reportExportHref,
  reportFilterOf,
  reportSearchOf,
  salesReportQuery,
  tooLong,
  type ReportFilter,
} from './api';
import { useReportFormat } from './format';
import { Funnel } from './Funnel';
import { ActivitySection, SalesSection } from './ReportCards';
import { RangeSheet } from './RangeSheet';
import { ReportSkeleton } from './ReportSkeleton';

/**
 * «گزارش فروش» (lang docs/sales-report/PLAN.md): the conversion funnel, the team's activity and
 * its sales over one range. The same page opens from the sales manager's tabs and the founders'
 * menu; everything it shows lives in the address, so a copied link opens the same view.
 */
export default function SalesReportPage() {
  const { t } = useTranslation('sales');
  const [params, setParams] = useSearchParams();
  const filter = reportFilterOf(params);
  const refused = tooLong(filter);
  // A range lang refuses isn't asked; the last view's numbers don't stand in for it.
  const loaded = useQuery(salesReportQuery(filter)).data;
  const data = refused ? undefined : loaded;
  const format = useReportFormat();
  const [picking, setPicking] = useState(false);

  const periodLabel =
    filter.period === 'range' ? t('report.phone.other') : t(`report.periods.${filter.period}`);
  // The days loaded, else a custom range's own days; a fixed period not loaded yet has its name only.
  const days = data
    ? format.range(data.from, data.to)
    : filter.period === 'range'
      ? format.range(filter.from, filter.to)
      : '';
  const phoneLabel = days
    ? t('report.phone.button', { label: periodLabel, range: days })
    : periodLabel;

  const change = (next: Partial<ReportFilter>) => {
    const search = reportSearchOf({ ...filter, ...next });
    setParams(
      (current) => {
        for (const [key, value] of Object.entries(search))
          if (value === null) current.delete(key);
          else current.set(key, value);
        return current;
      },
      { replace: true },
    );
  };

  return (
    <PageStack spacing="wide">
      <PageHeader
        title={t('report.title')}
        subtitle={data ? format.rangeText(data, filter.period) : undefined}
        actions={
          <div className="flex w-full items-center gap-2 sm:w-auto sm:flex-wrap">
            <div className="max-sm:hidden">
              <PeriodFilter
                label={t('report.period')}
                value={filter.period}
                options={REPORT_PERIODS.map((value) => ({
                  value,
                  label: t(`report.periods.${value}`),
                }))}
                onChange={(period) => change({ period, from: '', to: '' })}
                from={filter.from}
                to={filter.to}
                onRange={(from, to) => change({ period: 'range', from, to })}
              />
            </div>
            {/* A phone: one button with the range, opening the range sheet. */}
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setPicking(true)}
              className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-2 rounded-2xl bg-surface px-4 text-[15px] font-semibold shadow-panel sm:hidden"
            >
              <span className="truncate">{phoneLabel}</span>
              <Icon name="chevronDown" size={18} />
            </button>
            {!refused && (
              <IconLink
                icon="download"
                href={reportExportHref(filter)}
                aria-label={t('report.export')}
              />
            )}
          </div>
        }
      />
      {refused ? (
        <Notice tone="error">{t('report.tooLong', { n: format.number(MAX_RANGE_DAYS) })}</Notice>
      ) : !data ? (
        <ReportSkeleton />
      ) : (
        <>
          <Funnel filter={filter} report={data} onChange={change} />
          <ActivitySection report={data} />
          <SalesSection report={data} />
        </>
      )}
      <RangeSheet
        open={picking}
        onClose={() => setPicking(false)}
        filter={filter}
        onPick={(next) => change(next)}
      />
    </PageStack>
  );
}
