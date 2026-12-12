import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { ACCOUNT_KEY, BASE, notificationsQuery, type NotificationPage } from './api';

const cursor = (page: NotificationPage) => (page.has_more ? page.results.at(-1)?.id : undefined);

export function useNotifications() {
  const latest = useQuery(notificationsQuery);
  const before = latest.data && cursor(latest.data);
  const history = useInfiniteQuery({
    queryKey: [...ACCOUNT_KEY, 'notifications', 'older', before],
    // The first click starts history. Keep it current only while a list is mounted.
    enabled: (query) => before !== undefined && query.state.data !== undefined,
    initialPageParam: before,
    queryFn: ({ pageParam, signal }) =>
      api<NotificationPage>(`${BASE}/notifications/?before=${String(pageParam)}`, { signal }),
    getNextPageParam: cursor,
    staleTime: 30_000,
  });
  return {
    items: [
      ...(latest.data?.results ?? []),
      ...(history.data?.pages.flatMap((page) => page.results) ?? []),
    ],
    unread: latest.data?.unread ?? 0,
    isPending: latest.isPending,
    isError: latest.isError || history.isError,
    hasNextPage: history.data ? history.hasNextPage : before !== undefined,
    isFetchingNextPage: history.isFetching,
    fetchNextPage: history.fetchNextPage,
  };
}
