import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { SYSTEM_TASKS } from '@/mocks/systemTasks';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';

const AMIR = 6; // superuser: the automatic messages' key (src/mocks/messages.ts)
const NIMA = 3; // seller: no key

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

const list = () => screen.getByRole('region', { name: 'فهرست تسک‌های سیستمی' });

async function open() {
  loginAs(AMIR);
  renderApp('/founders/messages/tasks');
  await screen.findByRole('heading', { name: 'تسک‌های سیستمی', level: 1 });
}

describe('system tasks in messages', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('lists both kinds of task, each its own list by panel, and filters them', async () => {
    const user = userEvent.setup();
    await open();
    expect(screen.getByRole('link', { name: 'تسک‌های سیستمی' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    // «همه»: the staff tasks and the applicant's, never merged into one list
    expect(
      within(list()).getByRole('heading', { name: 'تسک‌های کارکنان', level: 2 }),
    ).toBeVisible();
    expect(within(list()).getByRole('heading', { name: 'تسک‌های متقاضی', level: 2 })).toBeVisible();
    expect(within(list()).getByRole('heading', { name: 'فروش', level: 3 })).toBeInTheDocument();
    expect(within(list()).getByText('۹ قاعده')).toBeInTheDocument();
    const receipt = within(list()).getByRole('button', {
      name: 'باز کردن تسک بررسی رسید کارت‌به‌کارت (فروشنده‌ی مسئول)',
    });
    expect(within(receipt).getByText('مهلت: ۳ ساعت بعد از بارگذاری رسید')).toBeInTheDocument();
    expect(within(receipt).getByText('جریمه: مشروط')).toBeInTheDocument();

    // One audience: the switch sits in the list's card, as another filter
    const audience = within(list()).getByRole('group', { name: 'برای چه کسی' });
    await user.click(within(audience).getByRole('button', { name: /تسک‌های متقاضی/ }));
    expect(within(list()).getByText('۲ قاعده')).toBeInTheDocument();
    expect(within(list()).getAllByText('جریمه: ندارد')).toHaveLength(2);
    await user.click(within(audience).getByRole('button', { name: /تسک‌های کارکنان/ }));

    // The penalty filter, then the panel filter
    await user.selectOptions(screen.getByRole('combobox', { name: 'جریمه' }), 'none');
    expect(within(list()).queryByRole('button', { name: /فروشنده‌ی مسئول/ })).toBeNull();
    expect(
      within(list()).getByRole('button', { name: 'باز کردن تسک قطع دستگاه حضور و غیاب' }),
    ).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'پنل' }), 'marketing');
    expect(within(list()).getByText('تسکی با این جست‌وجو و فیلترها پیدا نشد.')).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'جریمه' }), '');
    expect(
      within(list()).getByRole('button', { name: 'باز کردن تسک کار مرحله‌ی بورد محتوا' }),
    ).toBeInTheDocument();
  });

  it('opens a rule, with the technical details only when they are on', async () => {
    const user = userEvent.setup();
    await open();
    await user.type(screen.getByRole('searchbox', { name: 'جست‌وجو در تسک‌ها' }), 'FOLLOWUP');
    expect(within(list()).getByText('۱ قاعده')).toBeInTheDocument();
    const row = () =>
      within(list()).getByRole('button', { name: 'باز کردن تسک تماس دوباره بعد از تماس بی‌پاسخ' });
    await user.click(row());
    let dialog = await screen.findByRole('dialog', { name: 'تماس دوباره بعد از تماس بی‌پاسخ' });
    expect(within(dialog).getByText('فردا ساعت ۲۳:۵۹')).toBeInTheDocument();
    expect(within(dialog).getByText('هر ساعت، دقیقه‌ی ۱۷')).toBeInTheDocument();
    expect(within(dialog).getByText('جریمه: مشروط')).toBeInTheDocument();
    expect(within(dialog).queryByText('FOLLOWUP-NO-ANSWER')).toBeNull();
    expect(within(dialog).queryByText('apply.followups.unanswered_calls')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'بستن' }));

    const link = screen.getByRole('link', { name: 'خروجی اکسل همه‌ی تسک‌ها' });
    expect(link).toHaveAttribute('href', '/api/messages/v1/tasks/export/');
    expect(link).toHaveAttribute('download');

    await user.click(screen.getByRole('switch', { name: 'اطلاعات فنی' }));
    expect(
      screen.getByRole('link', { name: 'خروجی اکسل همه‌ی تسک‌ها با اطلاعات فنی' }),
    ).toHaveAttribute('href', '/api/messages/v1/tasks/export/?dev=1');
    await user.click(row());
    dialog = await screen.findByRole('dialog', { name: 'تماس دوباره بعد از تماس بی‌پاسخ' });
    expect(within(dialog).getByText('FOLLOWUP-NO-ANSWER')).toBeInTheDocument();
    expect(within(dialog).getByText('apply.followups.unanswered_calls')).toBeInTheDocument();
    expect(within(dialog).getAllByText(/^apply\/followups\.py:\d+$/)).toHaveLength(2);
    expect(within(dialog).getByText('apply.followups.LOOKBACK')).toBeInTheDocument();
  });

  it('pages a long list', async () => {
    const rule = SYSTEM_TASKS.staff[0];
    if (!rule) throw new Error('no mock rule');
    const many = Array.from({ length: 20 }, (_, index) => ({
      ...rule,
      id: `RULE-${String(index + 1)}`,
      title: `قاعده‌ی ${String(index + 1)}`,
    }));
    server.use(
      http.get('/api/messages/v1/tasks/', () =>
        HttpResponse.json({ ...SYSTEM_TASKS, staff: many, applicant: [] }),
      ),
    );
    const user = userEvent.setup();
    await open();
    expect(within(list()).getByText('۱ تا ۱۵ از ۲۰ قاعده')).toBeInTheDocument();
    expect(within(list()).getByRole('button', { name: 'باز کردن تسک قاعده‌ی 15' })).toBeVisible();
    expect(within(list()).queryByRole('button', { name: 'باز کردن تسک قاعده‌ی 16' })).toBeNull();
    await user.click(within(list()).getByRole('button', { name: 'بعدی' }));
    expect(within(list()).getByText('۱۶ تا ۲۰ از ۲۰ قاعده')).toBeInTheDocument();
    expect(within(list()).getByRole('button', { name: 'باز کردن تسک قاعده‌ی 16' })).toBeVisible();
    // A new filter starts from the first page
    await user.type(screen.getByRole('searchbox', { name: 'جست‌وجو در تسک‌ها' }), 'قاعده');
    expect(within(list()).getByText('۱ تا ۱۵ از ۲۰ قاعده')).toBeInTheDocument();
  });

  it('shows the section error when the list fails, and keeps the menus', async () => {
    server.use(
      http.get('/api/messages/v1/tasks/', () =>
        HttpResponse.json({ detail: 'boom' }, { status: 500 }),
      ),
    );
    loginAs(AMIR);
    renderApp('/founders/messages/tasks');
    const alert = await screen.findByRole('alert', {}, { timeout: 5000 });
    expect(within(alert).getByRole('button', { name: 'تلاش دوباره' })).toBeInTheDocument();
    const nav = screen.getAllByRole('navigation', { name: 'منوی پنل مدیریت' })[0] as HTMLElement;
    expect(within(nav).getByRole('link', { name: 'پیام‌ها' })).toBeInTheDocument();
  });

  it('keeps people without the key out', async () => {
    loginAs(NIMA);
    const router = renderApp('/founders/messages/tasks');
    await screen.findByRole('heading', { name: /^سلام نیما، / });
    expect(router.state.location.pathname).toBe('/sales');
  });
});
