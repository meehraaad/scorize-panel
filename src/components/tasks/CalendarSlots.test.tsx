import { QueryClient, QueryClientProvider, queryOptions } from '@tanstack/react-query';
import { Suspense } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toValue } from '@/lib/calendar';
import i18n from '@/lib/i18n';
import { CalendarSlots, WEEKS_AHEAD } from './CalendarSlots';

/** Today is Monday 9 Azar 1405 (30 Nov 2026); this week starts Saturday 7 Azar. */
describe('CalendarSlots: how far ahead the weeks go', () => {
  let asked: string[] = [];

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date(2026, 10, 30, 12, 0), toFake: ['Date'] });
    await i18n.changeLanguage('fa');
    asked = [];
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function renderSlots(value = '', onChange = vi.fn()) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Suspense>
          <CalendarSlots
            value={value}
            onChange={onChange}
            query={(week: Date) =>
              queryOptions({
                queryKey: ['slots-test', toValue(week, false)],
                queryFn: () => {
                  asked.push(toValue(week, false));
                  return Promise.resolve(null);
                },
              })
            }
            busyOf={() => []}
            label="هفته"
            hint="روی یک ساعت بزنید"
            pickedTitle="پیگیری تازه"
            pickedAria={() => 'پیگیری تازه'}
            past="گذشته"
            minutes={15}
          />
        </Suspense>
      </QueryClientProvider>,
    );
    return onChange;
  }

  it('goes a year ahead: next week is on through week 51 and off at week 52', async () => {
    expect(WEEKS_AHEAD).toBe(52);
    const user = userEvent.setup();
    renderSlots();
    const next = await screen.findByRole('button', { name: 'هفته‌ی بعد' });
    for (let week = 1; week < WEEKS_AHEAD; week += 1) await user.click(next);
    // Week 51 (past the old eight-week stop at Bahman 1405) can still go on.
    expect(next).toBeEnabled();
    await user.click(next);
    expect(next).toBeDisabled();
    // The 52nd week: Saturday 6 Azar 1406, asked for by its Gregorian day.
    expect(asked.at(-1)).toBe('2027-11-27');
    expect(screen.getByRole('heading', { name: /۱۴۰۶$/ })).toHaveTextContent('۶');
  });

  it('opens on a picked time in Farvardin 1406, across the Persian new year', async () => {
    renderSlots('2027-03-22T10:00');
    const next = await screen.findByRole('button', { name: 'هفته‌ی بعد' });
    // The week of 2 Farvardin 1406 starts Saturday 29 Esfand 1405 (20 Mar 2027).
    expect(asked).toEqual(['2027-03-20']);
    // Each side of the new year says its own year.
    expect(screen.getByRole('heading')).toHaveTextContent('۲۹ اسفند ۱۴۰۵ تا ۶ فروردین ۱۴۰۶');
    expect(next).toBeEnabled();
  });
});
