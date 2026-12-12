import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { queryClient } from '@/lib/api/queryClient';
import { server } from '@/test/server';
import { useStartWriting } from './writingOffers';

it.each([201, 200])('opens a writing order on an empty %i', async (status) => {
  server.use(
    http.post('/api/applicant/v1/writing/sop/start/', () => new HttpResponse(null, { status })),
  );
  const { result } = renderHook(useStartWriting, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
  await act(async () => {
    await expect(result.current.mutateAsync('sop')).resolves.toBeNull();
  });
});
