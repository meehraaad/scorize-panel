import { API_BASE, ApiError, request } from '@/lib/api/client';
import { queryClient } from '@/lib/api/queryClient';
import { sessionQuery, type SessionUser } from '@/lib/auth/session';
import i18n from '@/lib/i18n';
import type { useFormat } from '@/lib/i18n/useFormat';
import {
  dropJobs,
  startJob,
  type Job,
  type JobSpec,
  type JobStep,
  type JobText,
} from '@/lib/jobs/jobs';
import { toast } from '@/lib/toast';
import {
  BUILD_WAIT_MS,
  EXPORT_JOB,
  REPORT_API,
  REPORT_JOB,
  REPORT_KEY,
  reportJobKey,
  reportQueryKey,
  reportViewOf,
  type ReportFilter,
  type SalesReport,
} from './api';

/*
 * The report's background jobs (lang docs/sales-report/ROUND-3.md, phase 3): building one view's
 * numbers, and writing its Excel file. Both run in `lib/jobs`, so they finish whatever page the
 * person goes to, and the tray in the corner says when. One job per user, language, type and
 * view (the server's filters, the comparison included; the consultation kind is the page's own).
 */

type Format = ReturnType<typeof useFormat>;

const ownerOf = () =>
  queryClient.getQueryData<SessionUser | null>(sessionQuery.queryKey)?.id ?? null;

const asError = (
  status: number,
  data: unknown,
  requestId: string | null,
  retryAfter: number | null,
) => new ApiError(status, data, requestId, retryAfter);

/**
 * lang refused the reader (401/403) for the report or its file: every view's numbers go and its
 * queries show the refusal, other report jobs and files kept in memory are dropped. The refused job
 * itself stays to say so.
 */
function refuseReports(error: ApiError, except: string) {
  const reports = { queryKey: REPORT_KEY };
  void queryClient.cancelQueries(reports, { revert: false });
  for (const cached of queryClient.getQueryCache().findAll(reports))
    cached.setState({
      data: undefined,
      dataUpdatedAt: 0,
      status: 'error',
      error,
      fetchStatus: 'idle',
    });
  dropJobs((job) => (job.type === REPORT_JOB || job.type === EXPORT_JOB) && job.key !== except);
}

const isRefusal = (error: unknown): error is ApiError =>
  error instanceof ApiError && (error.status === 401 || error.status === 403);

/** «گزارش ۱ تا ۱۲ آذر»'s days: the built ones, else a custom range's, else the period's name. */
function rangeOf(filter: ReportFilter, f: Format, report?: Pick<SalesReport, 'from' | 'to'>) {
  const days = (from: string, to: string) =>
    from === to
      ? f.date(to)
      : i18n.t('sales:report.range', { from: f.dateShort(from), to: f.date(to) });
  if (report) return days(report.from, report.to);
  if (filter.period === 'range') return days(filter.from, filter.to);
  return i18n.t(`sales:report.periods.${filter.period}`);
}

/** The tooltip's second line: «۱ تا ۱۲ آذر، در برابر دورهٔ قبل», and the support code of a server error. */
function detailOf(filter: ReportFilter, range: string, error?: unknown) {
  const parts = [range];
  if (filter.compare)
    parts.push(
      i18n.t('sales:report.job.against', {
        other: i18n.t(`sales:report.compare.name.${filter.compare}`),
      }),
    );
  const code = error instanceof ApiError && error.status >= 500 ? error.requestId : null;
  if (code) parts.push(i18n.t('sales:report.job.code', { code }));
  return parts.join('، ');
}

/** Why lang said no: the reader's access, a range over a year, or another filter. */
function refusedTitle(error: unknown) {
  if (isRefusal(error)) return i18n.t('sales:report.job.forbidden');
  const code = error instanceof ApiError ? (error.body as { code?: unknown } | null)?.code : null;
  return code === 'range_too_long'
    ? i18n.t('sales:report.job.tooLong', { n: i18n.t('sales:report.job.maxDays') })
    : i18n.t('sales:report.job.refused');
}

/** The pill's words (approved board «R3Indicator»): a short title; the rest in its tooltip. */
function words(
  kind: 'report' | 'file',
  state: Job['state'],
  filter: ReportFilter,
  range: string,
  error: unknown,
  stale = false,
): JobText {
  const name = i18n.t(kind === 'report' ? 'sales:report.title' : 'sales:report.job.fileName');
  const detail = [detailOf(filter, range, error), stale && i18n.t('sales:report.job.fileStale')]
    .filter(Boolean)
    .join('، ');
  switch (state) {
    case 'preparing':
      return { title: i18n.t(`sales:report.job.${kind}.preparing`), name, detail };
    case 'ready':
      return {
        title: i18n.t(`sales:report.job.${kind}.ready`),
        name,
        detail,
        open: i18n.t(kind === 'report' ? 'sales:report.job.open' : 'sales:report.job.download'),
      };
    case 'failed':
      return { title: i18n.t(`sales:report.job.${kind}.failed`), name, detail };
    case 'timed_out':
      return { title: i18n.t('sales:report.job.timedOut'), name, detail };
    case 'refused':
      return { title: refusedTitle(error), name, detail };
  }
}

export interface ReportJobOptions {
  /** Ask for numbers built from now on (lang's `refresh=1`, then its `since`). */
  refresh?: boolean;
  /** The address that shows this view («مشاهده گزارش» goes back to it). */
  returnTo: string;
}

/** Numbers that are the last copy (`stale`) start a refresh, so newer ones replace them. */
function reportSpec(filter: ReportFilter, { refresh = false, returnTo }: ReportJobOptions) {
  const view = reportViewOf(filter);
  const key = reportJobKey(REPORT_JOB, filter);
  const queryKey = reportQueryKey(filter);
  const spec: JobSpec<SalesReport> = {
    key,
    type: REPORT_JOB,
    owner: ownerOf(),
    at: returnTo,
    deadlineMs: BUILD_WAIT_MS,
    step: async ({ signal, since }): Promise<JobStep<SalesReport>> => {
      // A refresh asks `refresh=1` until lang names its `since` (a first ask lost on the way
      // included): a plain read then would end it on the last copy (AUDIT-R3 R3-1).
      const extra = since ? `&since=${encodeURIComponent(since)}` : refresh ? '&refresh=1' : '';
      const { ok, status, data, requestId, retryAfter } = await request(
        `${API_BASE}${REPORT_API}?${view}${extra}`,
        { signal },
      );
      const echoed = (data as { since?: unknown } | null)?.since;
      const target = typeof echoed === 'string' ? echoed : null;
      if (status === 202) return { next: 'wait', retryAfter, since: target };
      if (ok) return { next: 'done', value: data as SalesReport };
      const error = asError(status, data, requestId, retryAfter);
      // The broker or cache is down: lang says when to ask again.
      if (status === 503) return { next: 'wait', retryAfter: retryAfter ?? 5, since: target };
      if (status === 400 || status === 401 || status === 403) return { next: 'refused', error };
      if (status === 500 && (data as { code?: unknown } | null)?.code === 'report_failed')
        return { next: 'failed', error };
      // Anything else (a passing server error): the job tries twice more before it fails.
      throw error;
    },
    describe: (job, format) =>
      words('report', job.state, filter, rangeOf(filter, format, job.value), job.error),
    onDone: (report) => {
      queryClient.setQueryData(queryKey, report);
      // Shown dimmed; a refresh brings the newer numbers (after this job has ended).
      // Unless the numbers were dropped meanwhile (a logout, a refusal).
      if (report.stale && !refresh)
        queueMicrotask(() => {
          if (queryClient.getQueryData(queryKey) === report)
            void startReportJob(filter, { refresh: true, returnTo }).catch(() => undefined);
        });
    },
    onEnd: (job) => {
      if (job.state === 'refused' && isRefusal(job.error)) refuseReports(job.error, key);
    },
    open: (_report, navigate) => navigate(returnTo),
  };
  return spec;
}

/** Builds (or joins the build of) one view's numbers; they land in that view's query. */
export function startReportJob(filter: ReportFilter, options: ReportJobOptions) {
  return startJob(reportSpec(filter, options));
}

export interface ReportFile {
  blob: Blob;
  name: string;
  /** lang served an older readable workbook (`X-Report-Stale`) while its dependencies were down. */
  stale: boolean;
}

/** The file's name as lang gives it (`Content-Disposition`). */
function fileNameOf(response: Response) {
  const named = /filename="?([^";]+)"?/.exec(response.headers.get('Content-Disposition') ?? '');
  return named?.[1] ?? 'sales-report.xlsx';
}

/** Saves the file kept in memory; its object URL lives a second, only for the click. */
export function saveReportFile({ blob, name, stale }: ReportFile) {
  if (stale) toast.error(i18n.t('sales:report.exportState.stale'));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The same view as a spreadsheet (lang `manager/report/export/`), from the parsed filter only. */
export const reportExportHref = (filter: ReportFilter) =>
  `${API_BASE}${REPORT_API}export/?${reportViewOf(filter)}`;

/**
 * Asks for the file and polls while lang writes it, sending lang's `since` back so identical
 * downloads share one workbook. Saved at once while its page is open; otherwise kept in memory
 * until «دانلود» or ×.
 */
export function startExportJob(filter: ReportFilter, returnTo: string) {
  const key = reportJobKey(EXPORT_JOB, filter);
  const spec: JobSpec<ReportFile> = {
    key,
    type: EXPORT_JOB,
    owner: ownerOf(),
    at: returnTo,
    deadlineMs: BUILD_WAIT_MS,
    step: async ({ signal, since }) => {
      const url = reportExportHref(filter) + (since ? `&since=${encodeURIComponent(since)}` : '');
      const response = await fetch(url, {
        credentials: 'same-origin',
        headers: { 'Accept-Language': i18n.language },
        signal,
      });
      const requestId = response.headers.get('X-Request-ID');
      const retryAfter = Number(response.headers.get('Retry-After')) || null;
      const targetOf = (body: unknown) => {
        const echoed = (body as { since?: unknown } | null)?.since;
        return typeof echoed === 'string' ? echoed : null;
      };
      if (response.status === 202) {
        const body: unknown = await response.json().catch(() => null);
        return { next: 'wait', retryAfter, since: targetOf(body) };
      }
      if (response.ok)
        return {
          next: 'done',
          value: {
            blob: await response.blob(),
            name: fileNameOf(response),
            stale: response.headers.get('X-Report-Stale') === '1',
          },
        };
      const body: unknown = await response.json().catch(() => null);
      const error = asError(response.status, body, requestId, retryAfter);
      // Busy: lang says when to ask again and names the freshness target the first ask set.
      if (response.status === 503)
        return { next: 'wait', retryAfter: retryAfter ?? 5, since: targetOf(body) };
      if (response.status === 400 || isRefusal(error)) return { next: 'refused', error };
      return { next: 'failed', error };
    },
    describe: (job, format) =>
      words('file', job.state, filter, rangeOf(filter, format), job.error, job.value?.stale),
    onDone: (file, watched) => {
      if (watched) saveReportFile(file);
    },
    onEnd: (job, watched) => {
      if (job.state === 'refused' && isRefusal(job.error)) refuseReports(job.error, key);
      // On its page: a toast there, as before; elsewhere the tray says it.
      else if (watched && (job.state === 'failed' || job.state === 'timed_out'))
        toast.error(
          i18n.t(`sales:report.exportState.${job.state === 'failed' ? 'failed' : 'busy'}`),
        );
    },
    open: (file) => saveReportFile(file),
  };
  return startJob(spec);
}

export type ReportJob = Job<SalesReport>;

// A build still running in the old language would get its answers in the new one: drop it (its page
// asks again in the new language). A file already made stays.
i18n.on('languageChanged', (language: string) => {
  dropJobs(
    (job) =>
      (job.type === REPORT_JOB || job.type === EXPORT_JOB) &&
      job.state === 'preparing' &&
      !job.key.startsWith(`${job.type}:${language}:`),
  );
});
