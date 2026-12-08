import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { lastMove } from '@/mocks/leadSources';
import '@/test/server';
import { BulkBar } from './BulkBar';

const REZA = 4; // sales manager

describe('BulkBar: a sales manager moves leads to a source', () => {
  beforeEach(async () => {
    localStorage.setItem('scorize.mock.session', String(REZA));
    await i18n.changeLanguage('fa');
    await i18n.loadNamespaces('sales');
  });

  it('puts the selected leads under the picked source', async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <BulkBar
          ids={[7, 9]}
          tags={[]}
          sources={[
            { value: '', label: 'منبع سیستمی خودشان' },
            { value: 'c1', label: 'اینستاگرام' },
          ]}
          onDone={done}
        />
      </QueryClientProvider>,
    );
    const bar = screen.getByRole('region', { name: 'کار روی لیدهای انتخاب‌شده' });
    await user.selectOptions(
      within(bar).getByRole('combobox', { name: 'کار روی لیدهای انتخاب‌شده' }),
      'source',
    );
    await user.selectOptions(within(bar).getByRole('combobox', { name: 'منبع تازه' }), 'c1');
    await user.click(within(bar).getByRole('button', { name: 'اعمال' }));
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(lastMove).toEqual({ ids: [7, 9], source: 'c1' });
  });

  it('offers no source change without sources (a seller)', () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <BulkBar ids={[7]} tags={[]} onDone={() => undefined} />
      </QueryClientProvider>,
    );
    expect(screen.queryByRole('option', { name: 'تغییر منبع' })).toBeNull();
  });
});
