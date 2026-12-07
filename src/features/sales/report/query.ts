import { queryOptions } from '@tanstack/react-query';
import {
  compareProblem,
  rangeProblem,
  reportFilterOf,
  reportQueryKey,
  reportViewOf,
  type ReportFilter,
  type SalesReport,
} from './api';

/**
 * One view's report, a snapshot (ROUND-3.md decision 1): once it is here, time, focus, a reconnect,
 * coming back to the page and sales changes never replace it; only «به‌روزرسانی گزارش» does
 * (`startReportJob` with `refresh`). Opening a view not seen yet, or another filter lang uses, asks.
 * The request is a job (`reportJobs.ts`): a 202 waits in it, so the build carries on, and shows in
 * the corner, when the page is left. No placeholder: another view's numbers never stand in.
 */
export const salesReportQuery = (filter: ReportFilter, pathname: string) =>
  queryOptions({
    queryKey: reportQueryKey(filter),
    // The jobs' code loads with the first ask, not with every panel's routes.
    queryFn: async (): Promise<SalesReport> =>
      (await import('./reportJobs')).startReportJob(filter, {
        returnTo: `${pathname}?${reportViewOf(filter)}`,
      }),
    enabled: !rangeProblem(filter) && !compareProblem(filter),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    // The job polls; a failure it gave up on is shown with a retry.
    retry: false,
    // Its key names its language: a language change asks for that language's key, never this one.
    meta: { languageKeyed: true },
  });

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** A loader's path as the router names it: without the app's base (`/panel`), like `useLocation`. */
export const routerPath = (pathname: string, base = BASE) =>
  base && pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : pathname;

/** The routes' data: the address's view, none for a range lang refuses. */
export function reportPageQuery(url: URL) {
  const filter = reportFilterOf(url.searchParams);
  return (
    !rangeProblem(filter) &&
    !compareProblem(filter) &&
    salesReportQuery(filter, routerPath(url.pathname))
  );
}
