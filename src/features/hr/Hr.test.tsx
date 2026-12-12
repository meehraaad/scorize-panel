import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { api } from '@/lib/api/client';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';

const AMIR = 6; // superuser: holds can_manage_support_staff (src/mocks/hr.ts)
const NIMA = 3; // seller: no key

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('HR panel', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('redirects /hr to the unified staff page with pulse and overdue team alerts', async () => {
    loginAs(AMIR);
    const router = renderApp('/hr');
    expect(await screen.findByRole('heading', { name: 'کارکنان', level: 1 })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/hr/staff');
    const pulse = await screen.findByRole('region', { name: 'وضعیت کلی تیم' });
    expect(within(pulse).getByText('۱۶')).toBeInTheDocument();
    expect(
      within(pulse).getByRole('link', { name: /تیم فروش ۲ کار عقب‌افتاده دارد/ }),
    ).toHaveAttribute('href', '/hr/staff/teams/sales');
  });

  it('shows each team’s state on the staff page and opens a team’s people', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/staff');
    await user.click(await screen.findByRole('button', { name: 'تیم‌ها' }));
    const teams = await screen.findByRole('list', { name: 'تیم‌ها' });
    const sales = within(teams).getByRole('link', { name: 'باز کردن تیم فروش' });
    expect(within(sales).getByText('عقب مانده')).toBeInTheDocument();
    await user.click(sales);
    expect(await screen.findByRole('heading', { name: 'تیم فروش', level: 1 })).toBeInTheDocument();
    const people = screen.getByRole('list', { name: 'افراد تیم' });
    const [first] = within(people).getAllByRole('listitem');
    if (!first) throw new Error('no people in the team');
    expect(within(first).getByRole('link', { name: /علی رضایی/ })).toBeInTheDocument();
    expect(within(first).getByText('۳ کار عقب')).toBeInTheDocument();
    const overdue = screen.getByRole('region', { name: 'کارهای عقب‌افتاده‌ی تیم' });
    expect(within(overdue).getAllByText('پیگیری مدارک سفارت')).toHaveLength(2);
    await user.click(screen.getByRole('link', { name: /تیم‌ها/ }));
    expect(await screen.findByRole('list', { name: 'تیم‌ها' })).toBeInTheDocument();
  });

  const openSalesTeam = async (user: ReturnType<typeof userEvent.setup>) => {
    loginAs(AMIR);
    renderApp('/hr/staff/teams/sales');
    return user.click(
      await screen.findByRole('button', { name: 'دیدن ۳ کار عقب‌افتاده‌ی علی رضایی' }),
    );
  };

  it('opens a person’s overdue tasks from their number, then their open ones', async () => {
    const user = userEvent.setup();
    await openSalesTeam(user);
    const panel = await screen.findByRole('dialog', { name: 'کارهای علی رضایی' });
    expect(within(panel).getByRole('button', { name: /عقب‌افتاده/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await within(panel).findAllByRole('listitem')).toHaveLength(3);
    expect(within(panel).getByText('۹ روز عقب')).toBeInTheDocument();
    // A customer's task: only its kind.
    expect(within(panel).getByText('پیگیری لید')).toBeInTheDocument();
    expect(within(panel).getAllByText('درباره‌ی یک مشتری').length).toBeGreaterThan(0);

    await user.click(within(panel).getByRole('button', { name: /کارهای باز/ }));
    await waitFor(() => {
      expect(within(panel).getAllByRole('listitem')).toHaveLength(9);
    });
    await user.click(within(panel).getByRole('button', { name: 'بستن' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'تیم فروش', level: 1 })).toBeInTheDocument();
  });

  it('loads a person’s next page of tasks', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/hr/v1/staff/:id/tasks/', ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get('page'));
        const row = (id: number) => ({
          id,
          title: `کار شماره‌ی ${String(id)}`,
          about_customer: false,
          kind: 'mine',
          status: 'open',
          due_at: '2026-11-20T10:00:00Z',
          timed: true,
          panel: 'sales',
          automatic: false,
          days_late: 3,
        });
        return HttpResponse.json({
          count: 3,
          page_size: 2,
          results: page === 1 ? [row(1), row(2)] : [row(3)],
        });
      }),
    );
    await openSalesTeam(user);
    const panel = await screen.findByRole('dialog', { name: 'کارهای علی رضایی' });
    await user.click(await within(panel).findByRole('button', { name: '۱ کار دیگر' }));
    expect(await within(panel).findByText('کار شماره‌ی 3')).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: /کار دیگر/ })).not.toBeInTheDocument();
  });

  it('says when nothing is overdue and when the list didn’t load', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/hr/v1/staff/:id/tasks/', ({ request }) =>
        new URL(request.url).searchParams.get('filter') === 'overdue'
          ? HttpResponse.json({ count: 0, page_size: 15, results: [] })
          : HttpResponse.json(
              { detail: 'boom' },
              { status: 500, headers: { 'X-Request-ID': 'abc123' } },
            ),
      ),
    );
    await openSalesTeam(user);
    const panel = await screen.findByRole('dialog', { name: 'کارهای علی رضایی' });
    expect(await within(panel).findByText('کار عقب‌افتاده‌ای ندارد')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'دیدن کارهای باز' }));
    expect(
      await within(panel).findByText('فهرست کارها نیامد', undefined, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(within(panel).getByText('abc123')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'دوباره امتحان کنید' })).toBeInTheDocument();
  });

  /** AMIR as a plain staff member holding only these keys (the hours mock lets user 6 in). */
  const amirWith = async (...codenames: string[]) => {
    loginAs(AMIR);
    const me = await api<Record<string, unknown>>('/profile/auth/v1/whoami/');
    server.use(
      http.get('/api/profile/auth/v1/whoami/', () =>
        HttpResponse.json({
          ...me,
          is_superuser: false,
          permissions: codenames.map((codename) => ({ codename })),
          group_permissions: [],
        }),
      ),
    );
  };

  it('sets the office line’s hours from «تلفن», through the same save as Sales', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    const router = renderApp('/hr');
    const [settings] = await screen.findAllByRole('link', { name: 'تنظیمات' });
    if (!settings) throw new Error('no «تنظیمات» link');
    await user.click(settings);
    expect(await screen.findByRole('heading', { name: 'ساعت کاری تلفن' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/hr/settings/phone-hours');
    const week = screen.getByRole('region', { name: 'ساعت پاسخ‌گویی' });
    await user.click(within(week).getByRole('switch', { name: /^شنبه/ }));
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی ساعت‌ها' }));
    expect(await toasts().findByText(/^ذخیره شد/)).toBeInTheDocument();
    const saved = await api<{ week: { day: string }[] }>('/sales/v1/calls/hours/');
    expect(saved.week.map((row) => row.day)).toContain('sat');
  });

  it('hides «تنظیمات» from HR without the hours or access key', async () => {
    await amirWith('can_manage_support_staff');
    renderApp('/hr');
    expect(await screen.findByRole('heading', { name: 'کارکنان', level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'تنظیمات' })).not.toBeInTheDocument();
  });

  it('opens just the hours page for the hours key alone', async () => {
    await amirWith('can_manage_office_hours');
    const router = renderApp('/hr');
    expect(await screen.findByRole('heading', { name: 'ساعت کاری تلفن' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/hr/settings/phone-hours');
    // On a phone its one section is a tab of the bottom bar, not a lone «بیشتر».
    const links = screen.getAllByRole('link', { name: 'تنظیمات' });
    expect(links.some((link) => link.closest('nav')?.classList.contains('glass-bar'))).toBe(true);
  });

  it('keeps people without the key out', async () => {
    loginAs(NIMA);
    renderApp('/hr/staff');
    await waitFor(() => {
      expect(window.location.pathname).not.toMatch(/^\/hr/);
    });
  });

  it('adds a staff member from their mobile and contract and opens the joining checklist', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/staff');
    const table = await screen.findByRole('table', { name: 'کارکنان' });
    const body = table.querySelector('tbody');
    if (!body) throw new Error('no staff table body');
    expect(within(body).getAllByRole('row')).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: 'کارمند جدید' }));
    const dialog = await screen.findByRole('dialog', { name: 'کارمند جدید' });
    // HR gives the names (the invite greets them); the ID card number is the hire's to type.
    expect(within(dialog).queryByLabelText('شماره شناسنامه')).toBeNull();
    await user.type(within(dialog).getByLabelText('نام'), 'سارا');
    await user.type(within(dialog).getByLabelText('نام خانوادگی'), 'رضایی');
    // Typed with Persian digits: the field holds Latin ones.
    const mobile = within(dialog).getByLabelText('موبایل کارمند');
    await user.type(mobile, '۰۹۱۲۱۱۱۲۲۳۳');
    expect(mobile).toHaveValue('09121112233');
    await user.type(within(dialog).getByLabelText('حقوق پایه‌ی ماهانه (تومان)'), '20000000');
    await user.click(within(dialog).getByRole('button', { name: 'ساخت پرونده' }));
    expect(
      await toasts().findByText('پرونده ساخته شد؛ پیام دعوت را برای کارمند بفرستید.'),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'سارا رضایی', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('در انتظار فرم')).toBeInTheDocument();
    // With the new-hire form on, the file opens on the invite: the checklist is its own tab.
    await user.click(screen.getByRole('button', { name: 'تاریخچه' }));
    expect(
      await screen.findByRole('progressbar', { name: '۰ از ۹ انجام شده' }),
    ).toBeInTheDocument();
  });

  it('asks for the missing fields before saving', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/staff');
    await user.click(await screen.findByRole('button', { name: 'کارمند جدید' }));
    const dialog = await screen.findByRole('dialog', { name: 'کارمند جدید' });
    await user.type(within(dialog).getByLabelText('موبایل کارمند'), '123');
    await user.type(within(dialog).getByLabelText('نام'), 'Sara');
    await user.type(within(dialog).getByLabelText('ایمیل کاری'), 'sara@');
    await user.type(within(dialog).getByLabelText('حقوق پایه‌ی ماهانه (تومان)'), '0');
    await user.click(within(dialog).getByRole('button', { name: 'ساخت پرونده' }));
    expect(within(dialog).getByText('شماره‌ی موبایل درست نیست')).toBeInTheDocument();
    expect(within(dialog).getByText('با حروف فارسی بنویسید')).toBeInTheDocument();
    // The last name is missing.
    expect(within(dialog).getByText('این را پر کنید')).toBeInTheDocument();
    expect(within(dialog).getByText('ایمیل درست نیست')).toBeInTheDocument();
    expect(within(dialog).getByText('حقوق باید بیشتر از صفر باشد')).toBeInTheDocument();
  });

  it('ticks a checklist step', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/staff/3');
    const step = await screen.findByRole('checkbox', { name: /ایمیل شرکتی/ });
    await user.click(step);
    await waitFor(() => {
      expect(screen.getByRole('progressbar', { name: '۱ از ۹ انجام شده' })).toBeInTheDocument();
    });
  });

  it('opens a file whose desk and mobile extensions Django sends as numbers', async () => {
    loginAs(AMIR);
    const file = await api<{ info: Record<string, unknown> }>('/hr/v1/staff/1/');
    server.use(
      http.get('/api/hr/v1/staff/:id/', () =>
        HttpResponse.json({
          ...file,
          info: {
            ...file.info,
            office_extension: 108,
            mobile_extension: 304,
            internal_number: 236,
          },
        }),
      ),
    );
    renderApp('/hr/staff/1');
    expect(await screen.findByText('۱۰۸')).toBeInTheDocument();
  });

  it('starts someone’s leaving with its checklist', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/staff/1');
    await user.click(await screen.findByRole('button', { name: 'شروع جدایی' }));
    const dialog = await screen.findByRole('dialog', { name: 'شروع جدایی' });
    await user.click(within(dialog).getByRole('button', { name: /^شروع جدایی / }));
    expect(await toasts().findByText('چک‌لیست جدایی باز شد')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'تاریخچه' }));
    expect(
      await screen.findByRole('progressbar', { name: '۰ از ۷ انجام شده' }),
    ).toBeInTheDocument();
  });

  it('starts a joining or a leaving from the moves page, the colleague found by name', async () => {
    const NAME = 'علی رضایی';
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/moves');
    await user.click(await screen.findByRole('button', { name: 'شروع جدایی' }));
    const dialog = await screen.findByRole('dialog', { name: 'شروع جدایی' });
    const save = within(dialog).getByRole('button', { name: 'شروع جدایی' });
    expect(save).toBeDisabled();
    const people = within(dialog).getByRole('combobox', { name: 'همکار' });
    await user.type(people, NAME.slice(0, 3));
    await user.click(await within(dialog).findByRole('option', { name: new RegExp(NAME) }));
    await user.click(within(dialog).getByRole('button', { name: `شروع جدایی ${NAME}` }));
    expect(await toasts().findByText('چک‌لیست جدایی باز شد')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'کارمند جدید' }));
    expect(await screen.findByRole('dialog', { name: 'کارمند جدید' })).toBeInTheDocument();
  });

  it('ends someone’s work and brings them back with a reason', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/staff/1');
    await user.click(await screen.findByRole('button', { name: 'شروع جدایی' }));
    const exit = await screen.findByRole('dialog', { name: 'شروع جدایی' });
    await user.click(within(exit).getByRole('button', { name: /^شروع جدایی / }));
    await user.click(await screen.findByRole('button', { name: 'تاریخچه' }));
    await user.click(await screen.findByRole('button', { name: 'پایان همکاری' }));
    const confirm = await screen.findByRole('group', { name: /همکاری تمام شود/ });
    await user.click(within(confirm).getByRole('button', { name: 'پایان همکاری' }));
    expect(await toasts().findByText('همکاری تمام شد')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'بازگرداندن همکاری' }));
    const back = await screen.findByRole('dialog', { name: 'بازگرداندن همکاری' });
    const save = within(back).getByRole('button', { name: 'بازگرداندن همکاری' });
    expect(save).toBeDisabled();
    await user.type(within(back).getByLabelText('دلیل برگشت'), 'برگشت از سفر');
    await user.click(save);
    expect(await toasts().findByText('همکاری دوباره شروع شد')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'شروع جدایی' })).toBeInTheDocument();
  });

  it('changes a salary from today', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/staff/1');
    await user.click(await screen.findByRole('button', { name: 'پرونده' }));
    await user.click(await screen.findByRole('button', { name: 'تغییر حقوق' }));
    const dialog = await screen.findByRole('dialog', { name: 'تغییر حقوق' });
    await user.type(within(dialog).getByLabelText('حقوق پایه‌ی ماهانه (تومان)'), '36000000');
    await user.click(within(dialog).getByRole('button', { name: 'ثبت حقوق' }));
    expect(await toasts().findByText('حقوق ثبت شد')).toBeInTheDocument();
    const pay = screen.getByRole('region', { name: 'حقوق و مزایا' });
    expect(within(pay).getAllByText('۳۶٬۰۰۰٬۰۰۰ تومان').length).toBeGreaterThan(0);
  });

  it('shows the staff’s days on the calendar beside my tasks', async () => {
    loginAs(AMIR);
    renderApp('/hr/calendar');
    expect(await screen.findByRole('heading', { name: 'تقویم', level: 1 })).toBeInTheDocument();
    expect(await screen.findAllByRole('link', { name: /استخدام بهار نیکو/ })).not.toHaveLength(0);
  });

  it('lists my tasks with no hour on the calendar’s day row and adds one for a day', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/calendar');
    const row = await screen.findByRole('group', { name: 'روزهای کارکنان و کارها' });
    // An open move's steps are due today with no hour: chips, never at an hour.
    await waitFor(() =>
      expect(
        within(row)
          .getAllByRole('link')
          .filter((link) => /\/tasks\?view=mine&day=/.test(link.getAttribute('href') ?? '')),
      ).not.toHaveLength(0),
    );
    const add = within(row).getAllByRole('button', {
      name: /^کار بدون ساعت برای /,
    })[0] as HTMLElement;
    await user.click(add);
    const dialog = await screen.findByRole('dialog', { name: 'کار تازه' });
    expect(within(dialog).getByRole('radio', { name: 'فقط روز (بدون ساعت)' })).toBeChecked();
    expect(within(dialog).getByRole('button', { name: 'از تقویم' })).toBeInTheDocument();
  });

  it('shows the org chart: each position under the one it reports to', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/staff');
    await user.click(await screen.findByRole('button', { name: 'چارت سازمانی' }));
    const manager = await screen.findByRole('region', { name: 'مدیر فروش' });
    expect(within(manager).getByText('خالی')).toBeInTheDocument();
    const sellers = screen.getByRole('region', { name: 'کارشناس فروش' });
    expect(within(sellers).getByRole('link', { name: /علی رضایی/ })).toBeInTheDocument();
    expect(within(sellers).getByRole('link', { name: /مریم کریمی/ })).toBeInTheDocument();
    expect(screen.getByText('بدون سمت (۱)')).toBeInTheDocument();
  });

  it('shows company pulse on staff list and opens work overview and pay tabs on a profile', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/staff');
    const pulse = await screen.findByRole('region', { name: 'وضعیت کلی تیم' });
    expect(within(pulse).getByText('۱۶')).toBeInTheDocument();
    // A row opens the person beside the list; their file is one link away
    await user.click(screen.getByRole('button', { name: 'باز کردن علی رضایی' }));
    await user.click(await screen.findByRole('link', { name: /پرونده‌ی کامل/ }));
    expect(await screen.findByRole('heading', { name: 'علی رضایی', level: 1 })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'نمای کلی' }));
    expect(await screen.findByRole('region', { name: 'گزارش فروش' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'حقوق و محاسبه' }));
    expect(await screen.findByRole('region', { name: 'حقوق و مزایا' })).toBeInTheDocument();
  });

  it('lets a pay-only user view staff list and profile overview/pay without HR-only actions', async () => {
    const user = userEvent.setup();
    await amirWith('manage_pay');
    renderApp('/hr/staff');
    expect(await screen.findByRole('region', { name: 'وضعیت کلی تیم' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'کارمند جدید' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'قاعده‌های حقوق و KPI' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'تیم‌ها' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'باز کردن علی رضایی' }));
    await user.click(await screen.findByRole('link', { name: /پرونده‌ی کامل/ }));
    expect(await screen.findByRole('heading', { name: 'علی رضایی', level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'ویرایش مشخصات' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'نمای کلی' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'حقوق و محاسبه' })).toBeInTheDocument();
  });
  it('keeps the list in the address: filters, the pay columns and the open person', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    const router = renderApp('/hr/staff');
    await user.click(await screen.findByRole('button', { name: /^حقوق و عملکرد/ }));
    await user.type(screen.getByLabelText('جستجو در کارکنان'), 'علی');
    // Each change is a navigation of the search: wait for the list to follow it
    await user.click(
      await screen.findByRole('button', { name: 'باز کردن علی رضایی' }, { timeout: 3000 }),
    );
    await screen.findByRole('dialog', { name: 'علی رضایی' });
    // The search reaches the address once typing pauses
    await waitFor(() =>
      expect(new URLSearchParams(router.state.location.search).get('q')).toBe('علی'),
    );
    const params = new URLSearchParams(router.state.location.search);
    expect(params.get('cols')).toBe('pay');
    expect(params.get('open')).not.toBeNull();
    // The pay columns: a slip's figures, «—» where there is none
    const table = screen.getByRole('table', { name: 'کارکنان' });
    expect(within(table).getByRole('columnheader', { name: 'جریمه و کسر' })).toBeInTheDocument();
  });

  it('shows HR without the pay key only the file side of a person', async () => {
    const user = userEvent.setup();
    await amirWith('can_manage_support_staff');
    renderApp('/hr/staff');
    await screen.findByRole('heading', { name: 'کارکنان', level: 1 });
    expect(screen.queryByRole('button', { name: /^حقوق و عملکرد/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'قاعده‌های حقوق و KPI' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'باز کردن علی رضایی' }));
    const pane = await screen.findByRole('dialog', { name: 'علی رضایی' });
    expect(within(pane).queryByRole('group', { name: 'بخش‌های پنل' })).not.toBeInTheDocument();
    expect(await within(pane).findByText('تاریخچه‌ی حقوق')).toBeInTheDocument();
    expect(within(pane).getByRole('link', { name: /پرونده‌ی کامل/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/hr\/staff\/\d+$/),
    );
  });

  it('sends the old rules and pay settings pages to the staff page’s rules view', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    const router = renderApp('/hr/settings/plans');
    expect(
      await screen.findByRole('heading', { name: 'همه‌ی کارکنان', level: 2 }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/hr/staff');
    expect(router.state.location.search).toBe('?view=rules');
    expect(screen.getByRole('region', { name: 'تنظیمات همه' })).toBeInTheDocument();
    // A group, then its editor and back to the same group
    await user.click(screen.getByRole('button', { name: /^کارشناس فروش/ }));
    await screen.findByRole('heading', { name: 'کارشناس فروش', level: 2 });
    expect(router.state.location.search).toContain('plan=position');
    await user.click(screen.getByRole('link', { name: 'ویرایش' }));
    expect(
      await screen.findByRole('heading', { name: 'قاعده‌ی کارشناس فروش' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toMatch(/^\/hr\/staff\/rules\//);
    await user.click(screen.getByRole('link', { name: 'همه‌ی قاعده‌ها' }));
    expect(
      await screen.findByRole('heading', { name: 'کارشناس فروش', level: 2 }),
    ).toBeInTheDocument();
  });

  it('opens the pay settings from their old address', async () => {
    loginAs(AMIR);
    renderApp('/hr/settings/pay');
    expect(await screen.findByRole('dialog', { name: 'تنظیمات حقوق' })).toBeInTheDocument();
  });
});
