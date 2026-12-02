import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';

const AMIR = 6; // every finance key (src/mocks/finance*.ts)
const FATEMEH = 8; // reviews receipts and reads the reports

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
  // The once-a-session popups (withdrawals to explain, handovers) stay out of these tests.
  sessionStorage.setItem(`scorize.explanations.seen.${String(id)}`, '1');
  sessionStorage.setItem(`scorize.handovers.seen.${String(id)}`, '1');
};

describe('the redesigned finance panel', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('opens on the month: profit in the main currency, where money came from and went', async () => {
    loginAs(AMIR);
    renderApp('/finance');
    const hero = await screen.findByRole('region', { name: 'خلاصهٔ ماه به دلار' });
    expect(within(hero).getByText('سود این ماه · به دلار')).toBeInTheDocument();
    expect(within(hero).getByText(/بهتر از ۱۱ روز اول ماه قبل/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'پول از کجا آمد' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'پول کجا رفت' })).toBeInTheDocument();
    // Withdrawals no one explained are named apart, with a way to explain them.
    expect(screen.getByRole('link', { name: /هنوز توضیح ندارد/ })).toHaveAttribute(
      'href',
      '/finance/transactions?tab=waiting',
    );
    const waiting = screen.getByRole('region', { name: 'منتظر شما' });
    expect(within(waiting).getByText('برداشت بی‌توضیح')).toBeInTheDocument();
    // The accounts by their names, never their numbers.
    const balances = screen.getByRole('region', { name: 'موجودی حساب‌ها' });
    expect(within(balances).getByText('ملت، حساب اصلی')).toBeInTheDocument();
    expect(within(balances).queryByText(/••••/)).toBeNull();
  });

  it('counts what waits for me on the menu', async () => {
    loginAs(AMIR);
    renderApp('/finance');
    // The header's menu and the phone's tabs both carry it.
    const navs = await screen.findAllByRole('navigation', { name: 'منوی مالی' });
    for (const nav of navs) {
      const item = within(nav).getByRole('link', { name: /تراکنش‌ها/ });
      expect(await within(item).findByText(/منتظر شما/)).toBeInTheDocument();
    }
  });

  it('shows the accounts as cards by name, a gap first, and opens one', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/accounts');
    expect(await screen.findByText(/«سامان، فروش» با بانک/)).toBeInTheDocument();
    const card = screen.getByRole('link', { name: /^ملت، حساب اصلی/ });
    expect(within(card).getByText('در فروش')).toBeInTheDocument();
    expect(within(card).getByText('آمد این ماه')).toBeInTheDocument();
    await user.click(card);
    expect(
      await screen.findByRole('heading', { name: 'ملت، حساب اصلی', level: 2 }),
    ).toBeInTheDocument();
    const ledger = await screen.findByRole('table');
    expect(within(ledger).getByText('اجارهٔ دفتر')).toBeInTheDocument();
    expect(within(ledger).getByText('پیامک بانک', { exact: false })).toBeInTheDocument();
  });

  it('sends the old addresses to the new pages', async () => {
    loginAs(AMIR);
    renderApp('/finance/cash');
    expect(
      await screen.findByRole('heading', { name: 'حساب‌ها و صندوق‌ها', level: 1 }),
    ).toBeInTheDocument();
  });

  it('forecasts the month’s end and reminds a seller of a late instalment', async () => {
    const user = userEvent.setup();
    loginAs(FATEMEH);
    renderApp('/finance/obligations');
    const forecast = await screen.findByRole('region', { name: 'پیش‌بینی آخر ماه' });
    expect(within(forecast).getByText('آخر ماه می‌ماند')).toBeInTheDocument();
    expect(within(forecast).getByText(/اگر قسط‌های عقب‌افتاده نیاید/)).toBeInTheDocument();
    const receivables = screen.getByRole('region', { name: 'دریافتنی‌ها' });
    expect(within(receivables).getByText('۶ روز عقب')).toBeInTheDocument();
    await user.click(within(receivables).getByRole('button', { name: 'یادآوری' }));
    expect(await toasts().findByText('به نیما رستمی سپرده شد که پیگیری کند.')).toBeInTheDocument();
    // Fatemeh books no expenses and sets no recurring payments.
    const payables = screen.getByRole('region', { name: 'پرداختنی‌ها' });
    expect(within(payables).queryByRole('button', { name: 'پرداخت' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'پرداخت تکراری تازه' })).toBeNull();
  });

  it('pays a recurring payment once a month', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/obligations');
    const payables = await screen.findByRole('region', { name: 'پرداختنی‌ها' });
    // Rent is paid this month; the servers aren't.
    expect(within(payables).getByText('پرداخت شد')).toBeInTheDocument();
    await user.click(within(payables).getByRole('button', { name: 'پرداخت' }));
    const dialog = await screen.findByRole('dialog', { name: 'پرداخت «سرورها و اینترنت»' });
    // Filled from the recurring payment.
    expect(within(dialog).getByLabelText('عنوان')).toHaveValue('سرورها و اینترنت');
    await within(dialog).findByRole('option', { name: 'صندوق دلار دفتر' });
    await user.selectOptions(within(dialog).getByLabelText('از حساب'), 'صندوق دلار دفتر');
    await user.click(within(dialog).getByRole('button', { name: 'ثبت هزینه' }));
    expect(await toasts().findByText('هزینه ثبت شد.')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(payables).getAllByText('پرداخت شد')).toHaveLength(2);
    });
  });

  it('adds a recurring payment on a day every month has', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/obligations');
    await user.click(await screen.findByRole('button', { name: 'پرداخت تکراری تازه' }));
    const dialog = await screen.findByRole('dialog', { name: 'پرداخت تکراری تازه' });
    // Save says what is missing.
    await user.click(within(dialog).getByRole('button', { name: 'ثبت پرداخت تکراری' }));
    expect(within(dialog).getByText('یک دسته انتخاب کنید.')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('برای چه'), 'بیمه');
    await user.type(within(dialog).getByLabelText('مبلغ هر ماه'), '120000000');
    expect(within(within(dialog).getByLabelText('روز ماه')).getAllByRole('option')).toHaveLength(
      29,
    );
    await user.selectOptions(within(dialog).getByLabelText('روز ماه'), '25');
    await user.click(within(dialog).getByText('هزینه‌های دفتری'));
    await user.click(within(dialog).getByRole('button', { name: 'ثبت پرداخت تکراری' }));
    expect(await toasts().findByText('پرداخت تکراری ثبت شد.')).toBeInTheDocument();
  });

  it('lists the bank-SMS phones in the settings, by the accounts they read', async () => {
    loginAs(AMIR);
    renderApp('/finance/settings');
    const phones = await screen.findByRole('region', { name: 'گوشی‌های پیامک بانک' });
    expect(within(phones).getByText('آیفون دفتر')).toBeInTheDocument();
    expect(within(phones).getByText('ملت، حساب اصلی')).toBeInTheDocument();
    expect(within(phones).getByRole('link', { name: 'مدیریت ←' })).toHaveAttribute(
      'href',
      '/finance/accounts/1?section=phones',
    );
  });
});
