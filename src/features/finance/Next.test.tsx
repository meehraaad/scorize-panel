import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';
import { splitProfit } from './closeSplit';

const AMIR = 6; // every key, a superuser (src/mocks/handlers.ts)
const FATEMEH = 8; // reads the reports only

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
  // The once-a-session popups (withdrawals to explain, handovers) stay out of these tests.
  sessionStorage.setItem(`scorize.explanations.seen.${String(id)}`, '1');
  sessionStorage.setItem(`scorize.handovers.seen.${String(id)}`, '1');
};

describe('the finance redesign’s next phases', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('splits the profit: the reserve first, whole units, the rest to the reserve', () => {
    expect(splitProfit(1001, 20, { 1: '50', 2: '50' })).toEqual({
      reserve: 201,
      distributable: 800,
      partners: { 1: 400, 2: 400 },
    });
    expect(splitProfit(-5, 20, { 1: '100' }).partners).toEqual({});
  });

  it('sets a writer’s rate and lists it under its kind', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/settings/writers');
    const rates = await screen.findByRole('region', { name: 'نرخ‌ها' });
    expect(within(rates).getByText('مینا نویسنده')).toBeInTheDocument();
    const form = screen.getByRole('region', { name: 'نرخ تازه' });
    await user.click(within(form).getByRole('radio', { name: 'یک نویسنده' }));
    await user.selectOptions(within(form).getByLabelText('نویسنده'), '42');
    await user.type(within(form).getByLabelText('مبلغ هر سفارش'), '4500000');
    await user.click(within(form).getByRole('button', { name: 'ثبت نرخ' }));
    expect(await toasts().findByText('نرخ ثبت شد.')).toBeInTheDocument();
    expect(await within(rates).findByText('نگار کاظمی')).toBeInTheDocument();
  });

  it('keeps the writers’ rates from someone with no expense key', async () => {
    loginAs(FATEMEH);
    renderApp('/finance/settings/writers');
    // Sent to the first finance page she may open instead.
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'نرخ تازه' })).toBeNull();
  });

  it('shows the net worth and the holdings, and adds one', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/accounts?view=all');
    // One page: the money, its net worth in a line, and the holdings under it.
    expect(await screen.findByText('ارزش خالص شرکت')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'نقد در دست ما' })).toBeInTheDocument();
    expect(await screen.findByText('سکهٔ امامی')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /ثبت دارایی/ }));
    const dialog = await screen.findByRole('dialog', { name: 'ثبت دارایی' });
    await user.type(within(dialog).getByLabelText('عنوان'), 'ودیعهٔ رهن دفتر');
    await user.type(within(dialog).getByLabelText('مبلغ'), '3000000000');
    await user.click(within(dialog).getByRole('button', { name: 'ثبت دارایی' }));
    expect(await toasts().findByText('دارایی ثبت شد.')).toBeInTheDocument();
    expect(await screen.findByText('ودیعهٔ رهن دفتر')).toBeInTheDocument();
  });

  it('keeps an account holder on the accounts view', async () => {
    localStorage.setItem('scorize.mock.session', '7');
    renderApp('/finance/accounts?view=all');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText('ارزش خالص شرکت')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'ذخیره‌ها' })).toBeNull();
  });

  it('closes a month once its open item is settled, then shows what was booked', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/close/1405-08');
    const items = await screen.findByRole('region', { name: '۲. باز مانده‌ها' });
    const close = screen.getByRole('button', { name: /و ثبت پرداخت‌ها/ });
    expect(close).toBeDisabled();
    await user.click(within(items).getByRole('button', { name: 'به ماه بعد برو' }));
    expect(await within(items).findByText(/به ماه بعد رفت/)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /و ثبت پرداخت‌ها/ })).toBeEnabled();
    });
    await user.click(screen.getByRole('button', { name: /و ثبت پرداخت‌ها/ }));
    expect(await toasts().findByText(/بسته شد/)).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'پرداخت‌های ثبت‌شده' })).toBeInTheDocument();
  });

  it('lets a reader see a close but not make it', async () => {
    loginAs(FATEMEH);
    renderApp('/finance/close/1405-08');
    expect(await screen.findByText('فقط صاحبان شرکت ماه را می‌بندند.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'به ماه بعد برو' })).toBeNull();
  });

  it('saves partners’ shares only when they add up to 100', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/settings/partners');
    const form = await screen.findByRole('region', { name: 'سهم‌های تازه از یک ماه به بعد' });
    const save = within(form).getByRole('button', { name: 'ثبت سهم‌ها' });
    expect(save).toBeEnabled();
    const first = within(form).getByLabelText('مهراد');
    await user.clear(first);
    await user.type(first, '50');
    expect(save).toBeDisabled();
    const second = within(form).getByLabelText('حسین');
    await user.clear(second);
    await user.type(second, '50');
    await user.click(save);
    expect(await toasts().findByText('سهم‌ها ثبت شد.')).toBeInTheDocument();
  });

  it('pastes a missed SMS: reads it first, then saves it', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/accounts/2');
    await user.click(await screen.findByRole('button', { name: 'پیامک جاافتاده را بچسبانید' }));
    const dialog = await screen.findByRole('dialog', { name: 'پیامک جاافتاده را بچسبانید' });
    await user.type(
      within(dialog).getByLabelText(/متن پیامک/),
      'بانک سامان{enter}واریز:85,000,000{enter}حساب:*0981',
    );
    await user.click(within(dialog).getByRole('button', { name: 'بخوان' }));
    const read = await screen.findByRole('dialog', { name: 'این خوانده شد' });
    expect(within(read).getByText(/۸٬۵۰۰٬۰۰۰/)).toBeInTheDocument();
    await user.click(within(read).getByRole('button', { name: 'ثبت پیامک' }));
    expect(await toasts().findByText('پیامک ثبت شد و اختلاف با بانک بسته شد.')).toBeInTheDocument();
  });
});
