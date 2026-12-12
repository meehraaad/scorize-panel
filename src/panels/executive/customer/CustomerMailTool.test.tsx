import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { queryClient } from '@/lib/api/queryClient';
import i18n from '@/lib/i18n';
import { server } from '@/test/server';
import { settled } from '@/test/settled';
import { CustomerMailTool } from './CustomerMailTool';

it('clears the draft after Django queues one email with an empty 202', async () => {
  await i18n.changeLanguage('en');
  const user = userEvent.setup();
  const path = '/api/executive/v1/customers/1/services/2/mail/';
  let sends = 0;
  server.use(
    http.get(path, () =>
      HttpResponse.json({ count: 0, page_size: 10, results: [], can_send: true }),
    ),
    http.post(path, () => {
      sends++;
      return new HttpResponse(null, { status: 202 });
    }),
  );
  render(
    <QueryClientProvider client={queryClient}>
      <CustomerMailTool address={{ customer: 1, service: 2 }} />
    </QueryClientProvider>,
  );
  await user.click(await screen.findByRole('button', { name: 'New email' }));
  await user.type(screen.getByRole('textbox', { name: /Recipient/ }), 'a@example.test');
  await user.type(screen.getByRole('textbox', { name: /Subject/ }), 'Hello');
  await user.type(screen.getByRole('textbox', { name: /Message/ }), 'Hello again');
  await user.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(screen.queryByRole('textbox', { name: /Recipient/ })).toBeNull());
  await settled();
  expect(sends).toBe(1);
});
