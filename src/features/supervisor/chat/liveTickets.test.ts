import { QueryClient } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { messagesOf, messagesQuery, type TicketMessage } from '@/lib/tickets/api';
import { liveTicketsQuery, mergeLatest } from './liveTickets';

const page = (...ids: number[]) => ({
  has_more: true,
  messages: ids.map((id) => ({ id, text: String(id) }) as TicketMessage),
});

it('refreshes five cached pages in one overview request without dropping or duplicating rows', async () => {
  const client = new QueryClient();
  const endpoint = { api: '/case/tickets', queryKey: ['case', 7] };
  const key = messagesQuery(endpoint, 'service/1').queryKey;
  client.setQueryData(key, {
    pages: [page(9, 10), page(7, 8), page(5, 6), page(3, 4), page(1, 2)],
    pageParams: [null, 9, 7, 5, 3],
  });
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json({
      threads: [],
      faqs: [],
      messages: { thread: 'service/1', ...page(10, 11) },
    }),
  );
  try {
    await client.query(liveTicketsQuery(endpoint, 'service/1'));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toBe('/api/case/tickets/?thread=service%2F1');
    expect(messagesOf(client.getQueryData(key)?.pages ?? []).map((row) => row.id)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
  } finally {
    fetch.mockRestore();
    client.clear();
  }
});

it('keeps the pagination boundary visible after a burst with no overlap', () => {
  expect(mergeLatest({ pages: [page(1, 2)], pageParams: [null] }, page(7, 8))).toEqual({
    pages: [page(7, 8)],
    pageParams: [null],
  });
});
