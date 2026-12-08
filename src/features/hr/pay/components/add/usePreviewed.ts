import { useQuery, type QueryFunction, type QueryKey } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { ApiError } from '@/lib/api/client';

/** `value`, held back until it has stopped changing for `delay` ms (the preview asks once). */
function useSettled<T>(value: T, delay = 400) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

/**
 * Django's preview of `body` once the form stops changing. Save sends `settled`, the very body the
 * preview shows, and waits while `stale` (the form changed since, or the preview is still coming):
 * nothing is saved that wasn't previewed.
 */
export function usePreviewed<B, R, K extends QueryKey>(
  body: B,
  ready: (body: B) => boolean,
  options: (body: B) => { queryKey: K; queryFn?: QueryFunction<R, K> },
) {
  const key = JSON.stringify(body);
  const settledKey = useSettled(key);
  const settled = useMemo(() => JSON.parse(settledKey) as B, [settledKey]);
  const enabled = ready(settled);
  const preview = useQuery({ ...options(settled), enabled, retry: false });
  return {
    settled,
    preview,
    /** Something to preview and save (as typed now). */
    ready: ready(body),
    stale: settledKey !== key || preview.isFetching,
  };
}

/** The 409s «افزودن» answers in words. */
export const CONFLICTS = ['final', 'just_saved', 'exists', 'changed'] as const;
export type ConflictCode = (typeof CONFLICTS)[number];

export function conflictOf(error: unknown): ConflictCode | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const code = (error.body as { code?: unknown } | null)?.code;
  return (CONFLICTS as readonly unknown[]).includes(code) ? (code as ConflictCode) : null;
}

/** The groups a 409 `exists` names. */
export function groupsOf(error: unknown): string[] {
  if (!(error instanceof ApiError)) return [];
  const groups = (error.body as { groups?: unknown } | null)?.groups;
  return Array.isArray(groups)
    ? groups.filter((row): row is string => typeof row === 'string')
    : [];
}
