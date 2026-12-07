import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { accountState } from '@/mocks/finance';
import { payWriter } from '@/mocks/financeBoard';
import { pageOf } from '@/mocks/session';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';
import type { LedgerRow } from './boardApi';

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
    expect(within(balances).getByText(/^ملت، حساب اصلی/)).toBeInTheDocument();
    expect(within(balances).queryByText(/••••/)).toBeNull();
  });

  it('totals the account and days chosen, and picks a range in a calendar', async () => {
    loginAs(AMIR);
    renderApp('/finance/transactions');
    expect(await screen.findByText(/^ورودی · /)).toBeInTheDocument();
    expect(screen.getByText(/جمع‌ها برای همهٔ حساب‌ها در /)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'بازهٔ دلخواه' }));
    expect(await screen.findByRole('dialog', { name: 'انتخاب بازه' })).toBeInTheDocument();
  });

  it('asks a range with its two days, never a month, and offers the way back', async () => {
    const asked: URLSearchParams[] = [];
    server.events.on('request:start', ({ request }) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith('/transactions/')) asked.push(url.searchParams);
    });
    loginAs(AMIR);
    renderApp('/finance/transactions?from=2026-11-01&to=2026-12-01&month=1405-08');
    expect(await screen.findByRole('button', { name: 'برگشت به ماه' })).toBeInTheDocument();
    server.events.removeAllListeners();
    expect(asked.at(-1)?.get('from')).toBe('2026-11-01');
    expect(asked.at(-1)?.get('to')).toBe('2026-12-01');
    expect(asked.at(-1)?.has('month')).toBe(false);
    const pressed = screen.getAllByRole('button', { pressed: true });
    expect(pressed.some((button) => /تا/.test(button.textContent))).toBe(true);
  });

  it('shows no totals to someone without the reports key, and says so', async () => {
    server.use(
      http.get('*/api/finance/v1/transactions/', () =>
        HttpResponse.json({
          count: 0,
          page_size: 30,
          results: [],
          counts: { all: 0, in: 0, out: 0, waiting: 0 },
          month: '1405-09',
          period: { kind: 'month', from: '2026-11-22', to: '2026-12-06', month: '1405-09' },
          accounts: [],
        }),
      ),
    );
    loginAs(AMIR);
    renderApp('/finance/transactions');
    await screen.findByText('این ماه تراکنشی نیست');
    expect(screen.queryByText(/^ورودی · /)).toBeNull();
  });

  it('puts the earlier month on the start side, pointing to it', async () => {
    loginAs(AMIR);
    renderApp('/finance');
    const previous = await screen.findByRole('button', { name: 'ماه قبل' });
    const next = screen.getByRole('button', { name: 'ماه بعد' });
    // Start side first (right in Persian), as the week and date pickers do.
    expect(previous.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Its chevron is the start-pointing one (mirrored in RTL), never the end one.
    expect(previous.querySelector('path')?.getAttribute('d')).toBe('m15 18-6-6 6-6');
    expect(next.querySelector('path')?.getAttribute('d')).toBe('m9 18 6-6-6-6');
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
    renderApp('/finance/accounts?view=accounts');
    expect(await screen.findByText(/«سامان، فروش» با بانک/)).toBeInTheDocument();
    const card = screen.getByRole('link', { name: /^ملت، حساب اصلی/ });
    expect(within(card).getByText('در فروش')).toBeInTheDocument();
    expect(within(card).getByText('آمد این ماه')).toBeInTheDocument();
    await user.click(card);
    expect(
      await screen.findByRole('heading', { name: 'ملت، حساب اصلی', level: 1 }),
    ).toBeInTheDocument();
    const ledger = await screen.findByRole('table');
    expect(within(ledger).getByText('اجارهٔ دفتر')).toBeInTheDocument();
    expect(within(ledger).getByText('پیامک بانک', { exact: false })).toBeInTheDocument();
  });

  it('opens the full account ledger in place and pages back to older transfers', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    const rows = Array.from({ length: 31 }, (_, index): LedgerRow => ({
      kind: 'expense',
      id: index + 1,
      at: index === 30 ? '2026-10-01T10:00:00Z' : '2026-12-01T10:00:00Z',
      direction: 'out',
      amount: 100_000,
      title: index === 30 ? 'انتقال قدیمی' : `خرج ${String(index + 1)}`,
      source: index === 30 ? 'transfer' : 'manual',
      balance: 1_000_000 + index * 100_000,
    }));
    server.use(
      http.get('/api/finance/v1/accounts/1/ledger/', ({ request }) =>
        HttpResponse.json({
          ...pageOf(request, rows, 30),
          account: accountState()?.find((account) => account.id === 1),
          balance: 1_000_000,
        }),
      ),
    );

    renderApp('/finance/accounts/1');
    const ledger = await screen.findByRole('region', { name: 'گردش این حساب' });
    const showAll = await within(ledger).findByRole('button', { name: 'دیدن همهٔ گردش با مانده' });
    expect(
      within(ledger).queryByRole('link', { name: /همه در تراکنش‌ها/ }),
    ).not.toBeInTheDocument();
    expect(within(ledger).queryByText('خرج 9')).not.toBeInTheDocument();

    await user.click(showAll);
    expect(within(ledger).getByText('خرج 9')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'بعدی' }));

    expect(await within(ledger).findByText('انتقال قدیمی')).toBeInTheDocument();
  });

  it('shows an account below zero calmly: a tile to look at and the reason on its page', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/finance/v1/overview/', () =>
        HttpResponse.json({
          main_currency: 'usd',
          total: 9_000,
          missing_rates: [],
          month: '1405-09',
          accounts: [
            {
              account: {
                id: 1,
                name: 'ملت، حساب اصلی',
                title: 'ملت، حساب اصلی',
                bank: 'ملت',
                tail: '4421',
                currency: 'toman',
              },
              holder: { id: 16, name: 'امیر عابدی' },
              balance: -18_400_000,
              in_main: -153,
              in: 88_000_000,
              out: 121_000_000,
              check: 'ok',
              difference: null,
              gap: null,
              last_sms_at: null,
              phones: 1,
              sellable: true,
              auto_settle: false,
              auto_settle_max: 0,
              is_default: true,
              open_asks: 0,
              trend: [43_000_000, 20_000_000, -18_400_000],
            },
          ],
          cash: { currencies: [], holders: [], waiting: [], give_from: [], give_to: [] },
        }),
      ),
    );
    loginAs(AMIR);
    renderApp('/finance/accounts?view=accounts');
    const needs = await screen.findByRole('region', { name: 'منتظر نگاه شما' });
    await user.click(within(needs).getByRole('link', { name: /«ملت، حساب اصلی» زیر صفر است/ }));
    expect(
      await screen.findByRole('heading', { name: /زیر صفر است/, level: 2 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /به .*۱۸٬۴۰۰٬۰۰۰.* امروز رسید/ })).toBeInTheDocument();
  });

  it('sends the old addresses to the new pages', async () => {
    loginAs(AMIR);
    renderApp('/finance/cash');
    expect(await screen.findByRole('heading', { name: 'دارایی‌ها', level: 1 })).toBeInTheDocument();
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
    await user.click(within(receivables).getByRole('button', { name: /^یادآوری قسط / }));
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
    const servers = within(payables).getByText('سرورها و اینترنت').closest('li') as HTMLElement;
    await user.click(within(servers).getByRole('button', { name: 'پرداخت' }));
    const dialog = await screen.findByRole('dialog', { name: 'پرداخت «سرورها و اینترنت»' });
    // Filled from the recurring payment.
    expect(within(dialog).getByLabelText('برای چه')).toHaveValue('سرورها و اینترنت');
    // A few accounts are cards to tap (a select past four).
    await user.click(await within(dialog).findByRole('radio', { name: /صندوق دلار دفتر/ }));
    await user.click(within(dialog).getByRole('button', { name: 'ثبت هزینه' }));
    expect(await toasts().findByText('هزینه ثبت شد.')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(servers).getByText('پرداخت شد')).toBeInTheDocument();
    });
  });

  it('pays a writer for the month’s delivered orders, once', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/obligations');
    const payables = await screen.findByRole('region', { name: 'پرداختنی‌ها' });
    const row = within(payables)
      .getByText('نیروی نگارش · مینا نویسنده')
      .closest('li') as HTMLElement;
    expect(within(row).getByText(/۶ سفارش تحویل‌شده/)).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'پرداخت' }));
    const dialog = await screen.findByRole('dialog', { name: /نیروی نگارش · مینا نویسنده/ });
    // The owed amount and «نیروی نگارش» are filled in; the amount stays editable.
    expect(within(dialog).getByLabelText('مبلغ')).toHaveValue('110,000,000');
    await user.click(await within(dialog).findByRole('radio', { name: /ملت، حساب اصلی/ }));
    await user.click(within(dialog).getByRole('button', { name: 'ثبت هزینه' }));
    expect(await toasts().findByText('هزینه ثبت شد.')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(row).getByText('پرداخت شد')).toBeInTheDocument();
    });
    expect(within(row).queryByRole('button', { name: 'پرداخت' })).toBeNull();
    // A second payment for the month (another tab, a double click) is refused.
    expect(payWriter(41)).toBe('already_paid');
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
    // A phone opens its account's page, where it is reconnected or revoked.
    expect(within(phones).getByRole('link', { name: /آیفون دفتر/ })).toHaveAttribute(
      'href',
      '/finance/accounts/1',
    );
    // «اتصال گوشی» makes a code here for a picked account.
    expect(await within(phones).findByRole('button', { name: 'اتصال گوشی' })).toBeInTheDocument();
  });
});
