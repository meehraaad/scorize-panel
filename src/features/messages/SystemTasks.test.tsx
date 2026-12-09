import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';

const AMIR = 6; // superuser: the automatic messages' key (src/mocks/messages.ts)
const NIMA = 3; // seller: no key

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

const list = () => screen.getByRole('region', { name: 'فهرست تسک‌های سیستمی' });

describe('system tasks in messages', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('lists the automatic tasks by panel, filters them and opens one', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/founders/messages/tasks');
    expect(
      await screen.findByRole('heading', { name: 'تسک‌های سیستمی', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'تسک‌های سیستمی' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(list()).getByRole('heading', { name: 'فروش', level: 2 })).toBeInTheDocument();
    expect(within(list()).getByText('۷ قاعده')).toBeInTheDocument();
    const receipt = within(list()).getByRole('button', {
      name: 'باز کردن تسک بررسی رسید کارت‌به‌کارت (فروشنده‌ی مسئول)',
    });
    expect(within(receipt).getByText('مهلت: ۳ ساعت بعد از بارگذاری رسید')).toBeInTheDocument();
    expect(within(receipt).getByText('جریمه: مشروط')).toBeInTheDocument();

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
    await user.selectOptions(screen.getByRole('combobox', { name: 'پنل' }), '');

    // Search by the rule's id
    await user.type(screen.getByRole('searchbox', { name: 'جست‌وجو در تسک‌ها' }), 'FOLLOWUP');
    expect(within(list()).getByText('۱ قاعده')).toBeInTheDocument();
    await user.click(
      within(list()).getByRole('button', { name: 'باز کردن تسک تماس دوباره بعد از تماس بی‌پاسخ' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'تماس دوباره بعد از تماس بی‌پاسخ' });
    expect(within(dialog).getByText('فردا ساعت ۲۳:۵۹')).toBeInTheDocument();
    expect(within(dialog).getByText(/هر ساعت، دقیقه‌ی ۱۷/)).toBeInTheDocument();
    expect(
      within(dialog).getAllByText(/^apply\/followups\.py:\d+$/, { selector: 'code' }),
    ).toHaveLength(2);
    expect(within(dialog).getByText('apply.followups.unanswered_calls')).toBeInTheDocument();
    expect(within(dialog).getByText('جریمه: مشروط')).toBeInTheDocument();
  });

  it('shows the applicant to-dos on their own tab', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/founders/messages/tasks');
    await screen.findByRole('heading', { name: 'تسک‌های سیستمی', level: 1 });
    await user.click(screen.getByRole('button', { name: /کارهای متقاضی/ }));
    expect(
      within(list()).getByRole('button', { name: 'باز کردن تسک نظرسنجی جلسه‌ی مشاوره' }),
    ).toBeInTheDocument();
    expect(within(list()).getAllByText('جریمه: ندارد')).toHaveLength(2);
  });

  it('downloads the whole inventory as Excel', async () => {
    loginAs(AMIR);
    renderApp('/founders/messages/tasks');
    const link = await screen.findByRole('link', { name: 'خروجی اکسل همه‌ی تسک‌ها' });
    expect(link).toHaveAttribute('href', '/api/messages/v1/tasks/export/');
    expect(link).toHaveAttribute('download');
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
