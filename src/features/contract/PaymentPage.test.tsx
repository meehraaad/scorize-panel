import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getResponse, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { handlers } from '@/mocks/handlers';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';

const SARA = 1; // invoices 501–510 (src/mocks/applicant.ts)
const MARYAM = 2; // no invoices

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

/** Opens a payment page as Sara, once its × shows (every state has one). */
const openPayment = async (path: string) => {
  loginAs(SARA);
  const router = renderApp(path);
  await screen.findByRole('button', { name: 'بستن' });
  return router;
};

const pdf = (name: string) => new File([new Uint8Array(1024)], name, { type: 'application/pdf' });

/** The luxe card with the final amount, what was saved, the gift credit and the wallet switch. */
const amountCard = () => screen.getByRole('region', { name: 'مبلغ نهایی' });
/** The folded invoice: the items, the code and the breakdown. */
const details = () => screen.getByRole('button', { name: /^جزئیات فاکتور/ });

/** Picks card transfer and goes on (the method choice above the main button). */
const toCardTransfer = async (user: ReturnType<typeof userEvent.setup>) => {
  // Above 20 million tomans it is called a bank deposit.
  await user.click(screen.getByRole('radio', { name: /^(کارت‌به‌کارت|واریز پول)$/ }));
  // A card transfer with its own amount goes on from a button; a receipt shows its form at once.
  const next = screen.queryByRole('button', { name: 'ادامه با کارت‌به‌کارت' });
  if (next) await user.click(next);
};

describe('payment page', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('pays an instalment with a receipt', async () => {
    const user = userEvent.setup({ applyAccept: false });
    await openPayment('/payments/501');

    expect(screen.getByRole('heading', { name: 'تکمیل خرید', level: 1 })).toBeInTheDocument();
    expect(details()).toHaveTextContent('قسط ۲ قرارداد ۱۲۴۰');
    // A contract instalment starts on cash; online is a tap away.
    expect(screen.getByRole('radio', { name: 'نقدی' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'درگاه آنلاین' }));
    expect(screen.getByRole('button', { name: 'پرداخت ۴۵٬۰۰۰٬۰۰۰ تومان' })).toBeInTheDocument();
    // An instalment never expires, and its price is the contract's: no code, no credit, no gift.
    expect(screen.queryByText(/دقیقه$/)).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    await user.click(details());
    expect(screen.queryByRole('button', { name: 'افزودن کد' })).toBeNull();

    // Its amount is the contract's: card transfer goes to the receipt form.
    await toCardTransfer(user);
    const form = screen.getByRole('region', { name: 'پرداخت با رسید' });
    expect(within(form).getByRole('button', { name: 'کپی شماره شبا' })).toBeInTheDocument();

    await user.click(within(form).getByRole('button', { name: 'آپلود رسید' }));
    expect(within(form).getByRole('alert')).toHaveTextContent('اول فایل رسید را انتخاب کنید.');
    await user.upload(within(form).getByLabelText('فایل رسید'), pdf('receipt.pdf'));
    await user.click(within(form).getByRole('button', { name: 'آپلود رسید' }));

    expect(await screen.findByRole('heading', { name: 'رسید شما دریافت شد' })).toBeInTheDocument();
    expect(screen.getByText('رسید آپلود شد')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'بستن' }));
    await screen.findByRole('heading', { name: 'قرارداد و پرداخت', level: 1 });
  });

  it('reloads the card when its account was turned off before the receipt came', async () => {
    let gets = 0;
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'GET' && request.url.endsWith('/payments/501/')) gets += 1;
    });
    server.use(
      http.post('/api/applicant/v1/payments/:id/receipt/', () =>
        HttpResponse.json(
          { detail: 'This account was just turned off.', code: 'account_closed' },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup({ applyAccept: false });
    await openPayment('/payments/501?method=receipt');
    const form = screen.getByRole('region', { name: 'پرداخت با رسید' });
    const before = gets;
    await user.upload(within(form).getByLabelText('فایل رسید'), pdf('receipt.pdf'));
    await user.click(within(form).getByRole('button', { name: 'آپلود رسید' }));
    expect(await within(form).findByText(/حساب این فاکتور همین الان عوض شد/)).toBeInTheDocument();
    await waitFor(() => expect(gets).toBeGreaterThan(before));
    server.events.removeAllListeners();
  });

  it('opens card transfer from the instalment button', async () => {
    await openPayment('/payments/501?method=receipt');
    expect(screen.getByRole('region', { name: 'پرداخت با رسید' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^پرداخت ۴۵/ })).toBeNull();
    // No code when the account's bank SMS doesn't carry one.
    expect(screen.queryByText('کد واریز')).toBeNull();
  });

  it('tells the customer when the invoice moved to a new account', async () => {
    server.use(
      http.get('/api/applicant/v1/payments/501/', async ({ request }) => {
        const answer = await getResponse(handlers, request);
        const data = (await answer?.json()) as { bank: object };
        return HttpResponse.json({
          ...data,
          bank: { ...data.bank, changed_at: '2026-11-23T08:00:00Z' },
        });
      }),
    );
    await openPayment('/payments/501?method=receipt');
    const form = screen.getByRole('region', { name: 'پرداخت با رسید' });
    expect(within(form).getByText(/حساب مقصد این فاکتور .* عوض شد/)).toBeInTheDocument();
    expect(within(form).getByText('ملت')).toBeInTheDocument();
  });

  it('asks for the transfer code when the bank sends it back', async () => {
    server.use(
      http.get('/api/applicant/v1/payments/501/', async ({ request }) => {
        const answer = await getResponse(handlers, request);
        const data = (await answer?.json()) as { bank: object };
        return HttpResponse.json({ ...data, bank: { ...data.bank, code: '482913' } });
      }),
    );
    await openPayment('/payments/501?method=receipt');
    const form = screen.getByRole('region', { name: 'پرداخت با رسید' });
    expect(within(form).getByText('482913')).toBeInTheDocument();
    expect(within(form).getByText(/در شرح انتقال بنویسید/)).toBeInTheDocument();
  });

  it("shows an instalment's whole contract under its invoice", async () => {
    await openPayment('/payments/501');
    const list = screen.getByRole('list', { name: 'قسط‌های قرارداد' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    const row = (index: number) => rows[index] ?? list;
    // This invoice's row is marked and has no link to itself; the paid ones open their invoices.
    expect(rows[2]).toHaveAttribute('aria-current', 'true');
    expect(within(row(2)).queryByRole('link')).toBeNull();
    expect(within(row(0)).getByRole('link', { name: 'فاکتور پیش‌پرداخت' })).toHaveAttribute(
      'href',
      '/payments/505',
    );
    expect(within(row(3)).queryByRole('link')).toBeNull();
    expect(screen.getByText('۲ از ۴ قسط پرداخت شد.')).toBeInTheDocument();
  });

  it('pays an instalment in cash to a cash box holder', async () => {
    const user = userEvent.setup();
    await openPayment('/payments/501');

    await user.click(screen.getByRole('radio', { name: 'نقدی' }));
    // On the same screen: the amount card and the method choice stay.
    expect(amountCard()).toBeInTheDocument();
    expect(await screen.findByRole('radio', { name: /نیلوفر کریمی/ })).toBeChecked();
    expect(screen.getByText(/مبلغی که می‌دهید: ۴۵٬۰۰۰٬۰۰۰ تومان/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ثبت پرداخت نقدی' }));

    expect(await screen.findByRole('heading', { name: 'پرداخت نقدی ثبت شد' })).toBeInTheDocument();
    expect(screen.getByText('تأیید دریافت توسط نیلوفر کریمی')).toBeInTheDocument();
  });

  it("prices a euro instalment in tomans at today's rate", async () => {
    server.use(
      http.get('/api/applicant/v1/payments/501/', async ({ request }) => {
        const answer = await getResponse(handlers, request);
        const data = (await answer?.json()) as object;
        return HttpResponse.json({
          ...data,
          amount: 62_400_000,
          total: 62_400_000,
          exchange: { currency: 'EUR', amount: 520, rate: 120_000, at: new Date().toISOString() },
        });
      }),
      // Its cash boxes: the contract's own currency first, tomans at today's rate.
      http.get('/api/applicant/v1/payments/501/cash/', () =>
        HttpResponse.json([
          { id: 901, name: 'صندوق یورو', holder: 'نیلوفر کریمی', currency: 'EUR', amount: 520 },
          {
            id: 902,
            name: 'صندوق دفتر',
            holder: 'نیلوفر کریمی',
            currency: 'IRT',
            amount: 62_400_000,
          },
        ]),
      ),
    );
    const user = userEvent.setup();
    await openPayment('/payments/501');
    // Cash first, in the contract's own currency; any other currency at today's rate.
    expect(screen.getByRole('radio', { name: 'نقدی' })).toBeChecked();
    expect(await screen.findByRole('radio', { name: /نیلوفر کریمی/ })).toBeChecked();
    expect(amountCard()).toHaveTextContent('۵۲۰');
    await user.click(screen.getByRole('radio', { name: 'تومان' }));
    expect(amountCard()).toHaveTextContent('۶۲٬۴۰۰٬۰۰۰ تومان');
    expect(screen.queryByText(/این قسط .* با نرخ امروز/)).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'درگاه آنلاین' }));
    expect(amountCard()).toHaveTextContent('۶۲٬۴۰۰٬۰۰۰ تومان');
    expect(screen.getByText(/این قسط .*۵۲۰.* با نرخ امروز/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'پرداخت ۶۲٬۴۰۰٬۰۰۰ تومان' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'نقدی' })).toBeInTheDocument();
  });

  it('never shows the toman card for a euro instalment with no euro account', async () => {
    server.use(
      http.get('/api/applicant/v1/payments/501/', async ({ request }) => {
        const answer = await getResponse(handlers, request);
        const data = (await answer?.json()) as { bank: object };
        return HttpResponse.json({
          ...data,
          currency: 'EUR',
          amount: 3000,
          total: 3000,
          bank: { ...data.bank, card: '', iban: '' },
        });
      }),
    );
    const user = userEvent.setup();
    await openPayment('/payments/501');
    // Without a toman rate: still the one screen, with card transfer and cash to choose from.
    expect(screen.getByRole('radio', { name: 'نقدی' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'کارت‌به‌کارت' }));
    const form = screen.getByRole('region', { name: 'پرداخت با رسید' });
    expect(within(form).getByText('برای این واحد پول هنوز حسابی ثبت نشده')).toBeInTheDocument();
    expect(within(form).queryByRole('button', { name: /^کپی/ })).toBeNull();
    expect(within(form).queryByLabelText('فایل رسید')).toBeNull();
  });

  /** 502 as a seller's invoice at an agreed price: 4,200,000, 19,900 of it from the credit. */
  const sellerInvoice = (extra: Record<string, unknown> = {}) =>
    server.use(
      http.get('/api/applicant/v1/payments/502/', async ({ request }) => {
        const answer = (await (await getResponse(handlers, request))?.json()) as Record<
          string,
          unknown
        >;
        const line = (label: string, price: number, amount: number, credit: number) => ({
          id: null,
          removable: false,
          label,
          kind: 'writing',
          note: null,
          href: null,
          price,
          discounted_price: null,
          code_discount: 0,
          credit,
          tax: 0,
          amount,
        });
        return HttpResponse.json({
          ...answer,
          seller: 'نیما رستمی',
          editable: false,
          wallet: null,
          items: [
            line('نگارش SOP', 2_900_000, 2_571_589, 19_900),
            line('لیست اساتید', 1_800_000, 1_608_511, 0),
          ],
          total: 4_180_100,
          original: 4_700_000,
          admin_discount: 0,
          credit_used: 19_900,
          amount: 4_180_100,
          adjustment: 0,
          receipt_allowed: true,
          transfer_allowed: false,
          online_allowed: true,
          preferred_method: 'online',
          ...extra,
        });
      }),
    );

  it("shows a seller's agreed total, and both methods on one invoice (E01, E03)", async () => {
    const requests: string[] = [];
    sellerInvoice();
    const user = userEvent.setup();
    server.events.on('request:start', ({ request }) => {
      requests.push(`${request.method} ${new URL(request.url).pathname}`);
    });
    await openPayment('/payments/502');
    // The seller chose online: it opens first, card transfer stays one tap away.
    const how = screen.getByRole('group', { name: 'روش پرداخت' });
    expect(within(how).getByRole('radio', { name: 'درگاه آنلاین' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'پرداخت ۴٬۱۸۰٬۱۰۰ تومان' })).toBeInTheDocument();
    await user.click(details());
    expect(screen.getByText('جمع فاکتور').nextElementSibling).toHaveTextContent('۴٬۲۰۰٬۰۰۰ تومان');
    expect(screen.getByText('از اعتبار کیف پول شما').nextElementSibling).toHaveTextContent(
      '−۱۹٬۹۰۰ تومان',
    );
    expect(screen.queryByText('قیمت اصلی')).toBeNull();

    const before = requests.length;
    await user.click(within(how).getByRole('radio', { name: 'کارت‌به‌کارت' }));
    expect(screen.getByRole('region', { name: 'پرداخت با رسید' })).toBeInTheDocument();
    await user.click(
      within(screen.getByRole('group', { name: 'روش پرداخت' })).getByRole('radio', {
        name: 'درگاه آنلاین',
      }),
    );
    expect(screen.queryByRole('region', { name: 'پرداخت با رسید' })).toBeNull();
    // Switching is the page's own: no request, no new invoice.
    expect(requests.slice(before).filter((line) => !line.startsWith('GET'))).toEqual([]);
    server.events.removeAllListeners();
  });

  it("gives a seller's three-day invoice its date, not thousands of minutes", async () => {
    sellerInvoice({ expires_at: new Date(Date.now() + 46 * 3_600_000).toISOString() });
    await openPayment('/payments/502');
    expect(screen.getByText(/^تا /)).toBeInTheDocument();
    expect(screen.queryByText(/دقیقه$/)).toBeNull();
  });

  it("opens the method the link asks for, else the seller's (E02)", async () => {
    sellerInvoice({ preferred_method: 'receipt' });
    await openPayment('/payments/502');
    expect(screen.getByRole('radio', { name: 'کارت‌به‌کارت' })).toBeChecked();
    expect(screen.getByRole('region', { name: 'پرداخت با رسید' })).toBeInTheDocument();
  });

  it("a method asked in the link wins over the seller's", async () => {
    sellerInvoice({ preferred_method: 'receipt' });
    await openPayment('/payments/502?method=online');
    expect(screen.getByRole('radio', { name: 'درگاه آنلاین' })).toBeChecked();
  });

  it('moves to card transfer when the bank refuses the amount as too small', async () => {
    sellerInvoice();
    server.use(
      http.post('/api/applicant/v1/payments/502/online/', () =>
        HttpResponse.json({ detail: 'Too small.', code: 'below_minimum' }, { status: 409 }),
      ),
    );
    const user = userEvent.setup();
    await openPayment('/payments/502');
    await user.click(screen.getByRole('button', { name: /^پرداخت [۰-۹]/ }));
    expect(
      await toasts().findByText('درگاه این مبلغ را نمی‌گیرد؛ با کارت‌به‌کارت بپردازید.'),
    ).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'پرداخت با رسید' })).toBeInTheDocument();
  });

  it('offers only card transfer on a foreign invoice (E09)', async () => {
    sellerInvoice({ currency: 'EUR', online_allowed: false });
    await openPayment('/payments/502?method=online');
    expect(screen.queryByRole('radio', { name: 'درگاه آنلاین' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^پرداخت [۰-۹]/ })).toBeNull();
    expect(screen.getByRole('region', { name: 'پرداخت با رسید' })).toBeInTheDocument();
  });

  it('shows no method choice once the receipt is in review (E05)', async () => {
    await openPayment('/payments/503');
    expect(screen.queryByRole('group', { name: 'روش پرداخت' })).toBeNull();
  });

  it('hides card transfer when this invoice cannot take a receipt', async () => {
    server.use(
      http.get('/api/applicant/v1/payments/502/', async ({ request }) => {
        const answer = await getResponse(handlers, request);
        return HttpResponse.json({
          ...((await answer?.json()) as object),
          receipt_allowed: false,
          transfer_allowed: false,
        });
      }),
    );
    await openPayment('/payments/502?method=receipt');
    expect(screen.queryByRole('region', { name: 'پرداخت با رسید' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'کارت‌به‌کارت' })).toBeNull();
  });

  it('takes a discount code and the wallet credit before the bank', async () => {
    const user = userEvent.setup();
    await openPayment('/payments/502');

    // Two items folded into one line, the time left, and the amount with what was saved and the gift.
    expect(details()).toHaveTextContent('رزرو مشاوره و سفارش نگارش');
    expect(screen.getByText('۱۸ دقیقه')).toBeInTheDocument();
    expect(amountCard()).toHaveTextContent('۱٬۲۰۵٬۰۰۰ تومان');
    expect(amountCard()).toHaveTextContent('۱۰۰٬۰۰۰ تومان تخفیف گرفتید');
    expect(amountCard()).toHaveTextContent('اعتبار هدیه بعد از پرداخت');

    await user.click(details());
    await user.click(screen.getByRole('button', { name: 'افزودن کد' }));
    const field = screen.getByRole('textbox', { name: 'کد تخفیف' });
    await user.type(field, 'OLD');
    await user.click(screen.getByRole('button', { name: 'اعمال' }));
    expect(await screen.findByText('مهلت این کد تمام شده است.')).toBeInTheDocument();

    await user.clear(field);
    await user.type(field, 'scorize10');
    await user.click(screen.getByRole('button', { name: 'اعمال' }));
    expect(await toasts().findByText('کد تخفیف اعمال شد.')).toBeInTheDocument();
    expect(screen.getByText('کد SCORIZE10')).toBeInTheDocument();
    expect(amountCard()).toHaveTextContent('۱٬۰۸۴٬۵۰۰ تومان');

    await user.click(screen.getByRole('switch', { name: /اعتبار کیف پول/ }));
    await waitFor(() => expect(amountCard()).toHaveTextContent('۱٬۰۳۴٬۵۰۰ تومان'));
    expect(screen.getByRole('button', { name: 'پرداخت ۱٬۰۳۴٬۵۰۰ تومان' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'حذف کد تخفیف' }));
    expect(await toasts().findByText('کد تخفیف حذف شد.')).toBeInTheDocument();
    expect(amountCard()).toHaveTextContent('۱٬۱۵۵٬۰۰۰ تومان');
  });

  it('asks to turn off the VPN when the bank would refuse the connection', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('/api/applicant/v1/payments/:id/online/', () =>
        HttpResponse.json({ redirect_url: 'https://bank.example/pay/1', outside_iran: true }),
      ),
    );
    await openPayment('/payments/502');
    await user.click(screen.getByRole('button', { name: /^پرداخت ۱٬۲۰۵٬۰۰۰/ }));

    expect(
      await screen.findByRole('heading', { name: 'اول فیلترشکن را خاموش کنید' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'خاموش کردم، برو به درگاه' })).toHaveAttribute(
      'href',
      'https://bank.example/pay/1',
    );
    await user.click(screen.getByRole('button', { name: 'خارج از ایران هستم: کارت‌به‌کارت' }));
    expect(await screen.findByText('شناسه‌ی واریز شما')).toBeInTheDocument();
  });

  it('pays by card transfer with its own amount, and goes back to the price', async () => {
    const user = userEvent.setup();
    await openPayment('/payments/502');
    await toCardTransfer(user);

    expect(
      await screen.findByRole('heading', { name: 'کارت‌به‌کارت', level: 1 }),
    ).toBeInTheDocument();
    // The amount with its own last digits, pointed out, to copy into the banking app.
    expect(screen.getByText('۳۴۷')).toBeInTheDocument();
    expect(screen.getByText('شناسه‌ی واریز شما')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'کپی مبلغ' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'کپی شماره کارت' })).toBeInTheDocument();
    expect(screen.queryByLabelText('فایل رسید')).toBeNull();
    // No receipt: once they say they've sent it, the page waits for the bank's SMS.
    await user.click(screen.getByRole('button', { name: 'واریز کردم' }));
    expect(screen.getByRole('status')).toHaveTextContent('در انتظار تأیید بانک');
    await user.click(screen.getByRole('button', { name: 'دیدن مشخصات واریز' }));
    expect(screen.getByRole('button', { name: 'کپی مبلغ' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'تغییر روش پرداخت' }));
    expect(await screen.findByRole('region', { name: 'مبلغ نهایی' })).toHaveTextContent(
      '۱٬۲۰۵٬۰۰۰ تومان',
    );
    await user.click(screen.getByRole('radio', { name: 'درگاه آنلاین' }));
    expect(screen.getByRole('button', { name: 'پرداخت ۱٬۲۰۵٬۰۰۰ تومان' })).toBeInTheDocument();
  });

  it('shows why a receipt was declined, with the form to send it again', async () => {
    await openPayment('/payments/504');
    expect(screen.getByRole('alert')).toHaveTextContent('رسید شما تأیید نشد');
    expect(screen.getByRole('alert')).toHaveTextContent('مبلغ رسید با فاکتور یکی نبود.');
    expect(screen.getByRole('link', { name: 'مشاهده‌ی رسید قبلی' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'پرداخت با رسید' })).toBeInTheDocument();
    // No panel menus on a payment: its × goes back to the open payments.
    await userEvent.setup().click(screen.getByRole('button', { name: 'بستن' }));
    expect(await screen.findByRole('region', { name: 'فاکتورها' })).toBeInTheDocument();
  });

  it('shows a receipt in review without payment actions', async () => {
    await openPayment('/payments/503');
    expect(screen.getByRole('heading', { name: 'رسید شما دریافت شد' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'مشاهده‌ی رسید آپلودشده' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^پرداخت / })).toBeNull();
  });

  it('after paying, shows what was bought and where each item lives now', async () => {
    await openPayment('/payments/510');
    expect(screen.getByRole('heading', { name: 'پرداخت موفق بود' })).toBeInTheDocument();
    // No to-do: the first item's page is the one next step, the rest in a short list.
    expect(screen.getByRole('link', { name: 'رفتن' })).toHaveAttribute('href', '/consultations/31');
    const more = screen.getByRole('region', { name: 'بعد از آن' });
    expect(within(more).getByRole('link', { name: /سفارش نگارش/ })).toHaveAttribute(
      'href',
      '/writing/sop',
    );
    expect(screen.getByText('هدیه‌ی این خرید')).toBeInTheDocument();
    expect(screen.getByText('۲۴٬۰۰۰ تومان اعتبار')).toBeInTheDocument();
  });

  it('makes a new invoice for an expired one', async () => {
    const user = userEvent.setup();
    const router = await openPayment('/payments/507');
    expect(screen.getByRole('heading', { name: 'این فاکتور منقضی شده است' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^ساخت فاکتور تازه/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/payments/511'));
    expect(
      await screen.findByRole('heading', { name: 'تکمیل خرید', level: 1 }),
    ).toBeInTheDocument();
  });

  it('says a failed payment took nothing, and offers to pay again', async () => {
    await openPayment('/payments/508');
    expect(screen.getByRole('heading', { name: 'پرداخت انجام نشد' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^دوباره پرداخت کنید/ })).toBeInTheDocument();
  });

  it('says so when the payment does not exist', async () => {
    loginAs(SARA);
    renderApp('/payments/999');
    expect(await screen.findByText('این پرداخت پیدا نشد')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'دیدن پرداخت‌های باز' })).toHaveAttribute(
      'href',
      '/payments',
    );
    // It may be another account's (lang answers 404 either way): the way to switch accounts.
    expect(screen.getByRole('link', { name: 'خروج و ورود با حساب دیگر' })).toHaveAttribute(
      'href',
      '/account',
    );
  });

  it("sends a seller opening their customer's payment to the invoice the customer sees", async () => {
    server.use(
      http.get('/api/applicant/v1/payments/:id/', () =>
        HttpResponse.json(
          { detail: 'preview', code: 'staff_preview', token: 'TOKEN501xxxxxxxxxxx' },
          { status: 403 },
        ),
      ),
    );
    loginAs(SARA);
    const router = renderApp('/payments/501');
    await waitFor(() => expect(router.state.location.pathname).toBe('/pay/TOKEN501xxxxxxxxxxx'));
  });
});

describe('open payments', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('lists what waits to be paid, newest first', async () => {
    loginAs(SARA);
    renderApp('/payments');
    const list = await screen.findByRole('region', { name: 'فاکتورها' });
    const rows = within(list).getAllByRole('link');
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      '/payments/504',
      '/payments/503',
      '/payments/502',
      '/payments/501',
    ]);
    expect(rows[1]).toHaveTextContent('در دست بررسی');
    expect(rows[3]).toHaveTextContent('قسط قرارداد');
  });

  it('says so when nothing is open', async () => {
    loginAs(SARA);
    server.use(http.get('/api/applicant/v1/payments/', () => HttpResponse.json([])));
    renderApp('/payments');
    expect(await screen.findByText('پرداخت بازی ندارید.')).toBeInTheDocument();
  });
});

describe('an invoice by its public link', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('shows it signed out, with the way to sign in and pay', async () => {
    renderApp('/pay/TOKEN502');
    expect(await screen.findByRole('heading', { name: /^فاکتور پرداخت/ })).toBeInTheDocument();
    expect(screen.getByText('در انتظار پرداخت')).toBeInTheDocument();
    // The customer's own purchase: a code can still be entered after the login.
    expect(screen.getByText(/کد تخفیف وارد کنید/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ورود و پرداخت آنلاین' })).toHaveAttribute(
      'href',
      expect.stringContaining('TOKEN502'),
    );
  });

  it("promises no discount code on a seller's invoice", async () => {
    server.use(
      http.get('/api/applicant/v1/invoices/:token/', async ({ request }) => {
        const answer = (await (await getResponse(handlers, request))?.json()) as Record<
          string,
          unknown
        >;
        return HttpResponse.json({ ...answer, seller: 'نیما رستمی' });
      }),
    );
    renderApp('/pay/TOKEN502');
    expect(await screen.findByText(/روش پرداخت را انتخاب می‌کنید/)).toBeInTheDocument();
    expect(screen.queryByText(/کد تخفیف/)).toBeNull();
  });

  it('says which instalment of the contract it is', async () => {
    renderApp('/pay/TOKEN501');
    expect(
      await screen.findByRole('heading', { name: 'قسط ۲ از ۳', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('برای سارا احمدی')).toBeInTheDocument();
  });

  it('sends its owner to the payment page', async () => {
    loginAs(SARA);
    const router = renderApp('/pay/TOKEN502?from=bank');
    await waitFor(() => expect(router.state.location.pathname).toBe('/payments/502'));
    expect(router.state.location.search).toBe('?from=bank');
  });

  it('shows the seller checking the link a read-only preview, not a wrong-account notice', async () => {
    loginAs(MARYAM);
    renderApp('/pay/TOKEN502');
    expect(await screen.findByText('پیش‌نمایش فاکتور سارا احمدی')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^فاکتور پرداخت/ })).toBeInTheDocument();
    expect(screen.queryByText('این فاکتور برای حساب دیگری است')).toBeNull();
    expect(screen.queryByRole('link', { name: 'خروج و ورود با حساب دیگر' })).toBeNull();
    expect(screen.queryByRole('link', { name: /^ورود و/ })).toBeNull();
    expect(screen.queryByText(/شماره کارت|شماره شبا/)).toBeNull();
  });

  it('shows another customer the invoice read-only, never a way to pay it (E04)', async () => {
    server.use(
      http.get('/api/applicant/v1/invoices/:token/', async ({ request }) => {
        const answer = (await (await getResponse(handlers, request))?.json()) as Record<
          string,
          unknown
        >;
        return HttpResponse.json({ ...answer, staff_view: false });
      }),
    );
    loginAs(MARYAM);
    renderApp('/pay/TOKEN502');
    expect(await screen.findByText('این فاکتور برای حساب دیگری است')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^فاکتور پرداخت/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'خروج و ورود با حساب دیگر' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^ورود و/ })).toBeNull();
    expect(screen.queryByText(/شماره کارت|شماره شبا/)).toBeNull();
  });

  it('keeps the method picked before the login for the payment page', async () => {
    const user = userEvent.setup();
    renderApp('/pay/TOKEN502');
    const how = await screen.findByRole('group', { name: 'چطور پرداخت می‌کنید؟' });
    await user.click(within(how).getByRole('radio', { name: /^کارت‌به‌کارت/ }));
    const go = screen.getByRole('link', { name: 'ورود و کارت‌به‌کارت' });
    const next = new URL(go.getAttribute('href') ?? '', 'https://x').searchParams.get('next');
    expect(next).toBe('/pay/TOKEN502?method=receipt');
    // No bank details before the login.
    expect(screen.queryByText(/شماره کارت|شماره شبا/)).toBeNull();
  });

  it('brings the picked method through the login to the payment page', async () => {
    loginAs(SARA);
    const router = renderApp('/pay/TOKEN502?method=receipt');
    await waitFor(() => expect(router.state.location.pathname).toBe('/payments/502'));
    expect(await screen.findByRole('radio', { name: 'کارت‌به‌کارت' })).toBeChecked();
  });
});

describe('campaign page', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('registers into the open cart, and the item can come out again', async () => {
    const user = userEvent.setup();
    loginAs(SARA);
    const router = renderApp('/campaigns/apply-week');
    expect(await screen.findByRole('heading', { name: 'هفته‌ی اپلای' })).toBeInTheDocument();
    expect(screen.getByText('۱۲ جای خالی')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ثبت‌نام و پرداخت ۴۹۰٬۰۰۰ تومان' }));
    // Sara's cart (502) was open: the campaign joins it.
    await waitFor(() => expect(router.state.location.pathname).toBe('/payments/502'));
    const items = await screen.findByRole('button', { name: /^جزئیات فاکتور/ });
    expect(items).toHaveTextContent('هفته‌ی اپلای');
    expect(amountCard()).toHaveTextContent('۱٬۶۹۵٬۰۰۰ تومان');

    await user.click(items);
    expect(screen.getByRole('link', { name: 'خرید دیگری به این سبد اضافه کنید' })).toHaveAttribute(
      'href',
      '/services',
    );
    await user.click(screen.getByRole('button', { name: 'حذف «هفته‌ی اپلای» از سبد' }));
    expect(await toasts().findByText('«هفته‌ی اپلای» از سبد حذف شد.')).toBeInTheDocument();
    expect(amountCard()).toHaveTextContent('۱٬۲۰۵٬۰۰۰ تومان');
    expect(details()).not.toHaveTextContent('هفته‌ی اپلای');
  });

  it('says so when the campaign is closed', async () => {
    loginAs(SARA);
    renderApp('/campaigns/gone');
    expect(
      await screen.findByText('این کمپین پیدا نشد یا ثبت‌نامش تمام شده است.'),
    ).toBeInTheDocument();
  });
});
