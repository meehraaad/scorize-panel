import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';

const AMIR = 6; // superuser: every expense key (src/mocks/financeOutgoing.ts)
const FATEMEH = 8; // finance reviewer, no expense key
const SINA = 612; // a seller with the own-expense key, holding the petty-cash account

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('money out, in «تراکنش‌ها»', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('lists the withdrawals waiting for an explanation with the money out', async () => {
    loginAs(AMIR);
    renderApp('/finance/transactions?tab=out');
    expect(await screen.findByRole('heading', { name: 'تراکنش‌ها', level: 1 })).toBeInTheDocument();
    const waiting = await screen.findAllByRole('button', { name: /^برداشت از/ });
    expect(waiting).toHaveLength(2);
    expect(screen.getByText(/شاید «خرید پذیرایی جلسه»/)).toBeInTheDocument();
    expect(screen.getAllByText('بی‌توضیح').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /اجارهٔ آذر دفتر/ })).toBeInTheDocument();
  });

  it('explains a withdrawal with a category and one line', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/transactions?tab=waiting');
    const rows = await screen.findAllByRole('button', { name: /^برداشت از/ });
    await user.click(rows.find((row) => !row.textContent.includes('شاید')) as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'این پول برای چه بود؟' });
    const save = within(dialog).getByRole('button', { name: 'ثبت توضیح' });
    // Save says what is missing instead of greying out.
    await user.click(save);
    expect(within(dialog).getByText('یک دسته انتخاب کنید.')).toBeInTheDocument();
    expect(within(dialog).getByText('یک خط بنویسید که برای چه بود.')).toBeInTheDocument();
    await user.click(within(dialog).getByText('هزینه‌های دفتری'));
    await user.type(within(dialog).getByLabelText('یک خط توضیح'), 'کاغذ و کارتریج');
    await user.click(save);
    expect(await toasts().findByText(/ممنون، ثبت شد/)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /^برداشت از/ })).toHaveLength(1);
    });
  });

  it('links a withdrawal to the manual expense booked for it', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/transactions?tab=waiting');
    await user.click(await screen.findByRole('button', { name: /شاید «خرید پذیرایی جلسه»/ }));
    const dialog = await screen.findByRole('dialog', { name: 'این پول برای چه بود؟' });
    expect(within(dialog).getByText('خرید پذیرایی جلسه')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'بله، همین است' }));
    expect(await toasts().findByText(/دوبار شمرده نمی‌شود/)).toBeInTheDocument();
  });

  it('says so when a colleague explained it first', async () => {
    server.use(
      http.post('/api/finance/v1/outgoing/:id/explain/', () =>
        HttpResponse.json({ detail: 'Conflict.', code: 'explained' }, { status: 409 }),
      ),
    );
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/transactions?tab=waiting');
    const rows = await screen.findAllByRole('button', { name: /^برداشت از/ });
    await user.click(rows.find((row) => !row.textContent.includes('شاید')) as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'این پول برای چه بود؟' });
    await user.click(within(dialog).getByText('اجاره'));
    await user.type(within(dialog).getByLabelText('یک خط توضیح'), 'اجاره');
    await user.click(within(dialog).getByRole('button', { name: 'ثبت توضیح' }));
    expect(await toasts().findByText(/همین حالا توضیح داده شد/)).toBeInTheDocument();
  });

  it('offers the waiting withdrawal when a manual expense has its amount', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/transactions');
    await user.click(await screen.findByRole('button', { name: 'ثبت هزینه' }));
    const dialog = await screen.findByRole('dialog', { name: 'ثبت هزینه' });
    await user.type(within(dialog).getByLabelText('عنوان'), 'شیرینی');
    await user.selectOptions(within(dialog).getByLabelText('از حساب'), '1');
    await user.type(within(dialog).getByLabelText('مبلغ'), '250000');
    await user.click(within(dialog).getByText('هزینه‌های دفتری'));
    await user.click(within(dialog).getByRole('button', { name: 'ثبت هزینه' }));
    expect(await within(dialog).findByText('پیامک همین برداشت آمده؟')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'همان است' }));
    expect(await toasts().findByText('هزینه ثبت شد.')).toBeInTheDocument();
  });

  it('shows an expense with its history', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/transactions?tab=out');
    await user.click(await screen.findByRole('button', { name: /^کاغذ و کارتریج/ }));
    const dialog = await screen.findByRole('dialog', { name: 'هزینه' });
    await user.clear(within(dialog).getByLabelText('عنوان'));
    await user.type(within(dialog).getByLabelText('عنوان'), 'کارتریج');
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره' }));
    expect(await toasts().findByText('تغییرها ذخیره شد.')).toBeInTheDocument();
  });

  it('lets a holder with the own-expense key book on their account only', async () => {
    const user = userEvent.setup();
    loginAs(SINA);
    renderApp('/finance/transactions?tab=out');
    await user.click(await screen.findByRole('button', { name: 'ثبت هزینه' }));
    const dialog = await screen.findByRole('dialog', { name: 'ثبت هزینه' });
    const accounts = within(within(dialog).getByLabelText('از حساب')).getAllByRole('option');
    expect(accounts.map((option) => option.textContent)).toEqual([
      'یک حساب انتخاب کنید',
      expect.stringContaining('تجارت'),
    ]);
    await user.type(within(dialog).getByLabelText('عنوان'), 'آب معدنی');
    await user.selectOptions(within(dialog).getByLabelText('از حساب'), '4');
    // Persian digits, grouped as they are typed.
    await user.type(within(dialog).getByLabelText('مبلغ'), '۱۲۰۰۰۰');
    expect(within(dialog).getByLabelText('مبلغ')).toHaveValue('120,000');
    await user.click(within(dialog).getByText('هزینه‌های دفتری'));
    await user.click(within(dialog).getByRole('button', { name: 'ثبت هزینه' }));
    expect(await toasts().findByText('هزینه ثبت شد.')).toBeInTheDocument();
    expect(await screen.findByText('آب معدنی', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText('اجارهٔ آذر دفتر', { exact: false })).toBeNull();
  });

  it('offers booking an expense only to those with an expense key', async () => {
    loginAs(FATEMEH);
    renderApp('/finance/outgoing');
    expect(await screen.findByRole('heading', { name: 'تراکنش‌ها', level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'ثبت هزینه' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^برداشت از/ })).toBeNull();
  });
});
