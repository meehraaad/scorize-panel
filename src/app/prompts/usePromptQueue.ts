import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import type { sessionFlag } from './sessionFlag';

interface Page<T> {
  count: number;
  results: T[];
}

/**
 * One item at a time from a "waiting for you" list (the finance popups). An item answered is never
 * shown again, even while the list still holds it; one someone else answered first (`stale`)
 * refetches the list. It closes itself for the session when nothing is left or the list fails (the
 * bell keeps the tasks), and `close` is «بعداً».
 */
export function usePromptQueue<T extends { id: number }, K extends readonly unknown[]>(
  query: UseQueryOptions<Page<T>, Error, Page<T>, K>,
  flag: ReturnType<typeof sessionFlag>,
  owner: number,
  onClosed: () => void,
) {
  const { data, isError, refetch } = useQuery(query);
  const [closed, setClosed] = useState(false);
  const [done, setDone] = useState<readonly number[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  if (data && total === null && data.count > 0) setTotal(data.count);

  const item = data?.results.find((row) => !done.includes(row.id));
  const left = data ? Math.max(data.count - done.length, 0) : 0;
  const close = useCallback(() => {
    flag.remember(owner);
    setClosed(true);
    onClosed();
  }, [flag, owner, onClosed]);
  // Nothing left (or the list failed): closed for the session too, without a «بعداً».
  const finished = isError || (data !== undefined && item === undefined);
  useEffect(() => {
    if (closed || !finished) return;
    flag.remember(owner);
    onClosed();
  }, [closed, finished, flag, owner, onClosed]);

  return {
    item: closed || finished ? undefined : item,
    step: { n: done.length + 1, count: Math.max(total ?? left, done.length + 1) },
    /** This was the last one waiting. */
    last: left <= 1,
    answer(id: number, stale = false) {
      setDone((ids) => [...ids, id]);
      if (stale) void refetch();
    },
    close,
  };
}
