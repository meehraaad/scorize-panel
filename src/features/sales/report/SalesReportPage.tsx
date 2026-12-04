import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageStack } from '@/components/ui/PageColumns';
import { PeriodFilter } from '@/components/ui/PeriodFilter';
import {
  compareProblem,
  isBuildFailed,
  isRefused,
  MAX_RANGE_DAYS,
  REPORT_PERIODS,
  reportFilterOf,
  reportSearchOf,
  rangeProblem,
  ReportBuilding,
  salesReportQuery,
  type ReportFilter,
} from './api';
import { useReportExport } from './reportExport';
import { stalePoll, stillUpdating } from './staleReport';
import { ApiError } from '@/lib/api/client';
import { toast } from '@/lib/toast';
import { MANAGER_KEY } from '../api/manager';
import { useComparison } from './compare';
import { ComparePicker } from './ComparePicker';
import { today, useReportFormat } from './format';
import { Funnel } from './Funnel';
import { JourneySection } from './Journey';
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
  const problem = rangeProblem(filter);
  const otherProblem = compareProblem(filter);
  // A range lang would refuse isn't asked. Only this view's own answer is shown: no other view's
  // numbers stand in while it loads (its sections wait instead).
  const options = salesReportQuery(filter);
  const query = useQuery({ ...options, refetchInterval: stalePoll });
  // lang refused the reader (a key taken away since): nothing loaded before stays on screen.
  const refused = isRefused(query.error);
  const data = problem || otherProblem || refused ? undefined : query.data;
  const client = useQueryClient();
  const { queryKey } = options;
  const kept = query.dataUpdatedAt > 0;
  useEffect(() => {
    if (!refused) return;
    // Dropped from the cache too: this view's numbers (kept, not refetched in a loop) and every
    // other view's that nothing shows, so going back can't show them either.
    client.getQueryCache().find({ queryKey, exact: true })?.setState({
      data: undefined,
      dataUpdatedAt: 0,
    });
    client.removeQueries({
      queryKey: [...MANAGER_KEY, 'report'],
      predicate: (cached) => cached.getObserversCount() === 0,
    });
    // `kept`: once dropped, nothing is left to drop (the key is a new array on each render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refused, kept, client]);
  // lang is building this view's first numbers, or newer ones than those shown (BACKEND.md).
  const building = !data && query.failureReason instanceof ReportBuilding && !query.isError;
  const updating = stillUpdating(options.queryKey, data);
  const format = useReportFormat();
  // A refused download refetches the page's numbers, so a key taken away drops them (above).
  const exported = useReportExport(filter, () => void query.refetch());
  useEffect(() => {
    if (exported.state === 'failed' || exported.state === 'busy') {
      toast.error(t(`report.exportState.${exported.state}`));
      exported.dismiss();
    }
  }, [exported, t]);
  const comparison = useComparison(data, filter.compare);
  const [picking, setPicking] = useState(false);

  const periodLabel =
    filter.period === 'range' ? t('report.phone.other') : t(`report.periods.${filter.period}`);
  // The days loaded, else a custom range's own days; a fixed period not loaded yet has its name only.
  const days = data
    ? format.range(data.from, data.to)
    : filter.period === 'range' && problem !== 'invalid'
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
        subtitle={
          data
            ? data.compare
              ? t('report.compare.against', {
                  range: format.rangeText(data, filter.period),
                  other: format.range(data.compare.from, data.compare.to),
                })
              : format.rangeText(data, filter.period)
            : undefined
        }
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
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
                max={today()}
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
            <ComparePicker
              filter={filter}
              from={data?.from ?? ''}
              to={data?.to ?? ''}
              onPick={change}
            />
            {data && (
              <ExportButton
                working={exported.state === 'working'}
                onClick={() => void exported.start()}
              />
            )}
          </div>
        }
      />
      {data?.compare && (
        <p className="-mt-3 mb-0 flex flex-wrap items-center gap-2 text-label text-text-2">
          <span className="rounded-full bg-good-tint px-2 text-caption font-bold text-good">
            {t('report.compare.better')}
          </span>
          <span className="rounded-full bg-danger-tint px-2 text-caption font-bold text-danger">
            {t('report.compare.worse')}
          </span>
          {t('report.compare.meaning')}
        </p>
      )}
      {problem ? (
        <Notice tone="error">
          {problem === 'tooLong'
            ? t('report.tooLong', { n: format.number(MAX_RANGE_DAYS) })
            : t(`report.rangeProblem.${problem}`)}
        </Notice>
      ) : otherProblem ? (
        <Notice tone="error">
          {t(`report.compare.problems.${otherProblem}`, { n: format.number(MAX_RANGE_DAYS) })}
        </Notice>
      ) : refused || (!data && query.isError) ? (
        <LoadFailed error={query.error} retry={() => void query.refetch()} />
      ) : !data ? (
        <>
          {building && (
            <BuildState>{t('report.building', { range: days || periodLabel })}</BuildState>
          )}
          <ReportSkeleton />
        </>
      ) : (
        <>
          {updating && (
            <BuildState tone="tint">
              {t('report.updating')}
              <span className="font-normal text-text-2">
                {t('report.updatedAt', { time: format.time(data.built_at) })}
              </span>
            </BuildState>
          )}
          {(query.isError || (data.stale && !updating)) && (
            <Notice tone="warn">
              <span className="flex flex-wrap items-center justify-between gap-2">
                {t('report.error.stale')}
                <Button variant="outline" onClick={() => void query.refetch()}>
                  {t('report.error.retry')}
                </Button>
              </span>
            </Notice>
          )}
          {/* Stale numbers stay readable but quieter until the new ones come; the controls still work. */}
          <div
            className={`flex flex-col gap-7 transition-opacity lg:gap-10 ${updating ? 'opacity-60' : ''}`}
          >
            <Funnel filter={filter} report={data} onChange={change} comparison={comparison} />
            <ActivitySection report={data} comparison={comparison} />
            <JourneySection report={data} comparison={comparison} />
            <SalesSection report={data} comparison={comparison} />
          </div>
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

/** The Excel file: a download icon, a spinner while lang prepares it (polled, `reportExport.ts`). */
function ExportButton({ working, onClick }: { working: boolean; onClick: () => void }) {
  const { t } = useTranslation('sales');
  if (!working)
    return <IconButton icon="download" aria-label={t('report.export')} onClick={onClick} />;
  return (
    <span
      role="status"
      aria-label={t('report.exportState.working')}
      data-tip={t('report.exportState.working')}
      className="tip flex size-11 flex-none items-center justify-center"
    >
      <span
        aria-hidden="true"
        className="size-5 animate-spin rounded-full border-2 border-track border-t-primary motion-reduce:animate-none"
      />
    </span>
  );
}

/** lang is building the numbers: a quiet pill (the approved «Building» board), above the skeleton or the stale numbers. */
function BuildState({
  children,
  tone = 'surface',
}: {
  children: ReactNode;
  tone?: 'surface' | 'tint';
}) {
  return (
    <div
      role="status"
      className={`inline-flex min-h-10 items-center gap-2.5 self-start rounded-full px-3.5 text-sm ${
        tone === 'tint' ? 'bg-tint font-semibold text-primary-text' : 'bg-surface shadow-panel'
      }`}
    >
      <span
        aria-hidden="true"
        className={`size-4 flex-none animate-spin rounded-full border-2 motion-reduce:animate-none ${
          tone === 'tint' ? 'border-current/25 border-t-current' : 'border-track border-t-primary'
        }`}
      />
      {children}
    </div>
  );
}

/** The report couldn't load: why in a few words, the support code for a server error, a retry. */
function LoadFailed({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useTranslation('sales');
  const status = error instanceof ApiError ? error.status : null;
  const reason = isBuildFailed(error)
    ? 'buildFailed'
    : error instanceof ReportBuilding || status === 503
      ? 'busy'
      : status === 403
        ? 'forbidden'
        : status === 400
          ? 'refused'
          : 'failed';
  const code = error instanceof ApiError && error.status >= 500 ? error.requestId : null;
  let hint: ReactNode = t(`report.error.${reason}`);
  if (code)
    hint = (
      <>
        {hint} {t('report.error.code')}{' '}
        <span dir="ltr" className="font-mono tabular-nums">
          {code}
        </span>
      </>
    );
  return (
    <EmptyState
      title={t('report.error.title')}
      icon="alert"
      action={
        reason === 'forbidden' ? undefined : (
          <Button variant="primary" onClick={retry}>
            {t('report.error.retry')}
          </Button>
        )
      }
    >
      {hint}
    </EmptyState>
  );
}
