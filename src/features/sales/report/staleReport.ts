import { hashKey, type Query } from '@tanstack/react-query';
import type { SalesReport } from './api';

/*
 * Stale numbers (lang BACKEND.md, round 2 phase 4): lang answers its last copy while it builds a
 * newer one, and the page asks again every 3 s for a minute. Only the page polls, so this stays
 * out of the routes' first load.
 */

/** How long a view waits for numbers newer than the stale ones shown. */
export const REPORT_WAIT_MS = 60_000;
const STALE_POLL_MS = 3000;
// When each view's numbers turned stale, so their polling stops after REPORT_WAIT_MS.
const staleSince = new Map<string, number>();

/** The report query's `refetchInterval`: every 3 s while its numbers are stale, for a minute. */
export function stalePoll<Key extends readonly unknown[]>(
  query: Query<SalesReport, Error, SalesReport, Key>,
) {
  const key = query.queryHash;
  if (!query.state.data?.stale) {
    staleSince.delete(key);
    return false;
  }
  const since = staleSince.get(key) ?? Date.now();
  staleSince.set(key, since);
  return Date.now() - since < REPORT_WAIT_MS ? STALE_POLL_MS : false;
}

/** Whether a view's stale numbers are still being replaced (polled), not given up on. */
export function stillUpdating(queryKey: readonly unknown[], report: SalesReport | undefined) {
  if (!report?.stale) return false;
  const since = staleSince.get(hashKey(queryKey));
  return since === undefined || Date.now() - since < REPORT_WAIT_MS;
}
