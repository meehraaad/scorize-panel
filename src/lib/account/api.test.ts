import { InfiniteQueryObserver, QueryClient } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { notificationsQuery, unreadQuery } from './api';

it('shares the first notification request and reads the count from the newest page', async () => {
  const client = new QueryClient();
  const fetch = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(Response.json({ results: [{ id: 2 }], unread: 3, has_more: true }))
    .mockResolvedValueOnce(Response.json({ results: [], unread: 1, has_more: false }));
  try {
    const bell = new InfiniteQueryObserver(client, unreadQuery);
    const list = new InfiniteQueryObserver(client, notificationsQuery);
    const [badge] = await Promise.all([bell.refetch(), list.refetch()]);
    expect(badge.data).toBe(3);
    expect(fetch).toHaveBeenCalledTimes(1);
    const unsubscribe = bell.subscribe(() => {});
    await list.fetchNextPage();
    expect(bell.getCurrentResult().data).toBe(3);
    unsubscribe();
  } finally {
    fetch.mockRestore();
    client.clear();
  }
});
