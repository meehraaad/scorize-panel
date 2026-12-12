import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { PropsWithChildren } from 'react';
import { expect, it } from 'vitest';
import { queryClient } from '@/lib/api/queryClient';
import { server } from '@/test/server';
import { settled } from '@/test/settled';
import { unreadQuery } from './api';
import { useNotifications } from './useNotifications';

function wrapper({ children }: PropsWithChildren) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

it('shares page one and refreshes the bell without reloading four older pages', async () => {
  queryClient.clear();
  const requests: (string | null)[] = [];
  server.use(
    http.get('/api/profile/v1/notifications/', ({ request }) => {
      const before = new URL(request.url).searchParams.get('before');
      requests.push(before);
      const id = Number(before ?? 6) - 1;
      return HttpResponse.json({ results: [{ id }], unread: before ? 1 : 3, has_more: id > 1 });
    }),
  );
  const bell = renderHook(() => useQuery(unreadQuery), { wrapper });
  const list = renderHook(useNotifications, { wrapper });
  await waitFor(() => expect(list.result.current.items).toHaveLength(1));
  await settled();
  expect(requests).toEqual([null]);
  for (let count = 2; count <= 5; count++) {
    await act(async () => {
      await list.result.current.fetchNextPage();
    });
    await waitFor(() => expect(list.result.current.items).toHaveLength(count));
  }
  expect(bell.result.current.data).toBe(3);
  list.unmount();
  await act(async () => {
    await queryClient.invalidateQueries({ queryKey: ['account'] });
  });
  await settled();
  expect(requests).toEqual([null, '5', '4', '3', '2', null]);
});
