import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { attendanceSyncCount, setAttendanceSilent } from '@/mocks/attendance';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';

const AMIR = 6; // superuser: holds the attendance key (src/mocks/attendance.ts)
const NIMA = 3; // seller: no key

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('attendance section', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows today: who came when, the hours, late people and the unmapped number', async () => {
    // A workday in Tehran: on Fridays and Saturdays (and after 20:30 UTC on Thursdays) nobody comes.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-16T08:00:00Z')); // Monday 11:30 in Tehran
    loginAs(AMIR);
    renderApp('/attendance');
    // The old address opens the HR panel's attendance section.
    expect(
      await screen.findByRole('heading', { name: 'حضور و غیاب', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'روزانه' })).toHaveAttribute('aria-current', 'page');
    const table = await screen.findByRole('table');
    const maryam = within(table).getByRole('row', { name: /مریم کریمی/ });
    expect(within(maryam).getByText('تأخیر')).toBeInTheDocument();
    const guest = within(table).getByRole('row', { name: /شماره‌ی دستگاه ۷۷/ });
    expect(within(guest).getByText('بدون کارمند')).toBeInTheDocument();
    expect(within(guest).getByText('خروج ثبت نشده')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'خروجی اکسل' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/api\/attendance\/v1\/export\/\?from=.*&file=xlsx$/),
    );
  });

  it('totals a month per person and opens a person’s days', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/attendance/month');
    const list = await screen.findByRole('region', { name: 'حضور و غیاب یک ماه' });
    const row = await within(list).findByRole('button', { name: /مریم کریمی/ });
    expect(row).toHaveTextContent('۶ روز تأخیر');
    await user.click(row);
    const days = await screen.findByRole('list', { name: 'روزهای ماه' });
    expect(within(days).getAllByRole('listitem').length).toBeGreaterThan(10);
    expect(within(days).getAllByText('تأخیر').length).toBeGreaterThan(10);
    // The next month is not offered from the current one.
    expect(screen.getByRole('button', { name: 'ماه بعد' })).toBeDisabled();
  });

  it('highlights numbers nobody is mapped to and maps one', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/attendance/settings');
    const week = await screen.findByRole('list', { name: 'هفته‌ی کاری' });
    expect(within(week).getByText('یکشنبه')).toBeInTheDocument();
    expect(within(week).getAllByText('تعطیل')).toHaveLength(2);
    expect(
      await screen.findByText('۱ شماره هنوز به کارمندی وصل نیست', { exact: false }),
    ).toBeInTheDocument();
    const select = await screen.findByLabelText('کارمند شماره‌ی دستگاه ۷۷');
    await user.selectOptions(select, 'علی رضایی');
    expect(await toasts().findByText('ذخیره شد')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('۱ شماره هنوز به کارمندی وصل نیست', { exact: false })).toBeNull();
    });

    await user.click(screen.getByRole('button', { name: 'خواندن نام‌ها از دستگاه' }));
    expect(await toasts().findByText(/درخواست ثبت شد/)).toBeInTheDocument();
    expect(attendanceSyncCount()).toBe(1);
  });

  it('fetches the terminal’s punches again and shows the request waiting', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/attendance/settings');
    const fetchAgain = await screen.findByRole('button', { name: 'دریافت دوباره‌ی ثبت‌ها' });
    expect(screen.queryByText('ارتباط قطع است')).toBeNull();
    await user.click(fetchAgain);
    expect(await toasts().findByText(/با اتصال بعدی دستگاه، همه‌ی ثبت‌هایش/)).toBeInTheDocument();
    expect(
      await screen.findByText('در صف: با اتصال بعدی دستگاه خوانده می‌شود'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'دریافت دوباره‌ی ثبت‌ها' })).toBeDisabled();
    expect(attendanceSyncCount()).toBe(0); // Not the names request
  });

  it('flags a terminal that went quiet and says when fetching fails', async () => {
    const user = userEvent.setup();
    setAttendanceSilent(true);
    server.use(http.post('/api/attendance/v1/sync/', () => HttpResponse.json({}, { status: 500 })));
    loginAs(AMIR);
    renderApp('/hr/attendance/settings');
    expect(await screen.findByText('ارتباط قطع است')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'دریافت دوباره‌ی ثبت‌ها' }));
    expect(await toasts().findByText('انجام نشد. دوباره امتحان کنید.')).toBeInTheDocument();
  });

  it('is only for key holders: no menu entry, no page', async () => {
    loginAs(NIMA);
    renderApp('/hr/attendance');
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'حضور و غیاب', level: 1 })).toBeNull();
    });
    expect(screen.queryByRole('link', { name: 'حضور و غیاب' })).toBeNull();
  });
});
