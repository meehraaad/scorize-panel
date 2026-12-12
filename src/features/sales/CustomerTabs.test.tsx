import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getResponse, http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { handlers } from '@/mocks/handlers';
import { renderApp } from '@/test/renderApp';
import type { CustomerData } from './api';
import {
  rebalance,
  scheduleComplete,
  scheduleProblem,
  scheduleTotal,
  suggestedSchedule,
} from './plan';
import { server } from '@/test/server';
import { settled } from '@/test/settled';
import { toasts } from '@/test/toasts';
import { saleWallet } from '@/mocks/salesCustomer';

const NIMA = 3;
const ERFAN = '/sales/customers/105';

describe('sales panel, customer sub-tabs, sale and offer', () => {
  // The first test opens the payments page: compile its lazy chunk up front, outside the
  // 12 s wait for the page (src/test/setup.ts), which a cold chunk can use up on a busy CI runner.
  beforeAll(() => import('./CustomerPaymentsPage'), 30_000);

  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
    localStorage.setItem('scorize.mock.session', String(NIMA));
  });

  // Django names a payment after its invoices (PaymentViewSet).
  const WRITING = 'نگارش انگیزه‌نامه (ارشد)، نگارش رزومه';
  /** A payment's detail is named after its invoice: «فاکتور ۴۹۰۱، …». */
  const invoiceOf = (what: string) => (name: string) => name.endsWith(`، ${what}`);

  it('payments: confirms a receipt; a pending online payment has its link', async () => {
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money`);
    const detail = await screen.findByRole('region', { name: invoiceOf(WRITING) });
    await user.click(within(detail).getByRole('button', { name: 'تأیید رسید' }));
    expect(await within(detail).findByText('پرداخت کامل شد.')).toBeInTheDocument();
    expect(await toasts().findByText('رسید تأیید شد.')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'پرداخت شماره‌ی ۴۹۰۲، بسته‌ی نمونه انگیزه‌نامه‌ها' }),
    );
    const pending = await screen.findByRole('region', {
      name: invoiceOf('بسته‌ی نمونه انگیزه‌نامه‌ها'),
    });
    expect(within(pending).getByRole('button', { name: 'کپی لینک پرداخت' })).toBeInTheDocument();
    await user.click(within(pending).getByRole('button', { name: 'ارسال فاکتور با پیامک' }));
    expect(within(pending).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('payments: declining a receipt asks first and takes an optional reason', async () => {
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money`);
    const detail = await screen.findByRole('region', { name: invoiceOf(WRITING) });
    await user.click(within(detail).getByRole('button', { name: 'رد رسید' }));
    await user.type(within(detail).getByLabelText('علت رد (اختیاری)'), 'مبلغ یکی نیست');
    await user.click(within(detail).getByRole('button', { name: 'رد رسید' }));
    expect(await within(detail).findByText(/منتظر آپلود دوباره‌ی مشتری/)).toBeInTheDocument();
    expect(await toasts().findByText('رسید رد شد و برای مشتری پیامک رفت.')).toBeInTheDocument();
  });

  it('payments: records a receipt the customer sent on an instalment, for review', async () => {
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money`);
    const card = await screen.findByRole('region', { name: 'قسط‌های قرارداد' });
    // The paid prepayment has nothing to record.
    expect(
      within(card).queryByRole('button', { name: 'ثبت رسید پیش‌پرداخت' }),
    ).not.toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'ثبت رسید قسط دوم' }));
    const form = within(card).getByRole('form', { name: 'رسید قسط دوم' });
    await user.click(within(form).getByRole('button', { name: 'ثبت رسید' }));
    expect(within(form).getByText('اول فایل رسید را انتخاب کنید.')).toBeInTheDocument();
    await user.upload(
      within(form).getByLabelText('فایل رسید'),
      new File(['%PDF-1.4'], 'receipt.pdf', { type: 'application/pdf' }),
    );
    await user.click(within(form).getByRole('button', { name: 'ثبت رسید' }));
    expect(await toasts().findByText('رسید ثبت شد و منتظر تأیید مالی است.')).toBeInTheDocument();
    expect(await within(card).findByText('رسید منتظر بررسی')).toBeInTheDocument();
    expect(
      within(card).queryByRole('button', { name: 'ثبت رسید قسط دوم' }),
    ).not.toBeInTheDocument();
  });

  it("payments: sends a due instalment's invoice link, made by the system", async () => {
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money`);
    const card = await screen.findByRole('region', { name: 'قسط‌های قرارداد' });
    expect(within(card).getByText('فاکتور خودکار ساخته شد')).toBeInTheDocument();
    expect(within(card).getByText('پیامک فرستاده نشده')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'کپی لینک قسط دوم' })).toBeInTheDocument();
    // The instalment after admission isn't due: no invoice, nothing to send.
    expect(
      within(card).queryByRole('button', { name: 'فرستادن لینک بعد از پذیرش با پیامک' }),
    ).not.toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'فرستادن لینک قسط دوم با پیامک' }));
    expect(await toasts().findByText('لینک قسط با پیامک فرستاده شد.')).toBeInTheDocument();
    expect(await within(card).findByText(/^پیامک .* فرستاده شد$/)).toBeInTheDocument();
  });

  it("payments: resending an instalment's SMS still on its way is refused, not sent twice", async () => {
    let asked = 0;
    server.use(
      http.post('/api/sales/v1/payments/:id/factor/', () => {
        asked += 1;
        return HttpResponse.json(
          { detail: 'still on its way', code: 'sms_in_flight' },
          { status: 409 },
        );
      }),
    );
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money`);
    const card = await screen.findByRole('region', { name: 'قسط‌های قرارداد' });
    await user.click(
      await within(card).findByRole('button', { name: 'فرستادن لینک قسط دوم با پیامک' }),
    );
    expect(await toasts().findByText('پیامک قبلی این فاکتور هنوز در راه است.')).toBeInTheDocument();
    expect(asked).toBe(1);
  });

  it('payments: «ساختن لینک قسط» opens the made invoice in the invoice panel', async () => {
    server.use(
      http.get('/api/sales/v1/customers/:id/payments/', async ({ request }) => {
        const answer = await getResponse(handlers, request);
        const data = (await answer?.json()) as {
          instalments: { id: number; payment: unknown; state: string }[];
        };
        // The second instalment not made yet: its button makes it.
        return HttpResponse.json({
          ...data,
          instalments: data.instalments.map((row, index) =>
            index === 1 ? { ...row, payment: null } : row,
          ),
        });
      }),
    );
    const user = userEvent.setup();
    const router = renderApp(`${ERFAN}/money`);
    const card = await screen.findByRole('region', { name: 'قسط‌های قرارداد' });
    const make = await within(card).findByRole('button', {
      name: /^(فرستادن لینک|ساختن لینک) قسط دوم/,
    });
    const made = waitFor(() => {
      const payment = new URLSearchParams(router.state.location.search).get('payment');
      if (!payment) throw new Error('not selected yet');
      return payment;
    });
    await user.click(make);
    // The mock's instalment invoice: 9000 + the instalment's id.
    expect(Number(await made)).toBeGreaterThan(9000);
  });

  it('payments: cash the customer declared is handed to a box, and its holder confirms', async () => {
    server.use(
      http.get('/api/sales/v1/customers/:id/payments/', async ({ request }) => {
        const answer = await getResponse(handlers, request);
        const data = (await answer?.json()) as {
          instalments: { id: number; payment: object | null; review: boolean }[];
        };
        // The second instalment: the customer said they handed the seller cash.
        return HttpResponse.json({
          ...data,
          instalments: data.instalments.map((row, index) =>
            index === 1 && row.payment
              ? {
                  ...row,
                  payment: {
                    ...row.payment,
                    cash: { currency: 'IRT', amount: 45_000_000, at: new Date().toISOString() },
                  },
                }
              : row,
          ),
        });
      }),
    );
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money`);
    const card = await screen.findByRole('region', { name: 'قسط‌های قرارداد' });
    expect(
      await within(card).findByText(/مشتری می‌گوید .* پول نقد به شما داده است/),
    ).toBeInTheDocument();
    const send = within(card).getByRole('button', { name: 'تحویل دادم، ثبت شود' });
    expect(send).toBeDisabled();
    await user.selectOptions(
      within(card).getByLabelText('پول را به کدام صندوق تحویل دادید؟'),
      '901',
    );
    await user.click(send);
    expect(
      await toasts().findByText('ثبت شد و منتظر تأیید دارنده‌ی صندوق است.'),
    ).toBeInTheDocument();
  });

  it('payments: a euro invoice shows euros and goes by its link, not by SMS', async () => {
    server.use(
      http.get('/api/sales/v1/customers/:id/payments/', async ({ request }) => {
        const answer = await getResponse(handlers, request);
        const data = (await answer?.json()) as { results: { id: number }[] };
        return HttpResponse.json({
          ...data,
          results: data.results.map((row) =>
            row.id === 4902 ? { ...row, currency: 'EUR', amount: 900 } : row,
          ),
        });
      }),
    );
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money`);
    await user.click(
      await screen.findByRole('button', {
        name: 'پرداخت شماره‌ی ۴۹۰۲، بسته‌ی نمونه انگیزه‌نامه‌ها',
      }),
    );
    const pending = await screen.findByRole('region', {
      name: invoiceOf('بسته‌ی نمونه انگیزه‌نامه‌ها'),
    });
    expect(within(pending).getByText('یورو')).toBeInTheDocument();
    expect(
      within(pending).queryByRole('button', { name: 'ارسال فاکتور با پیامک' }),
    ).not.toBeInTheDocument();
    expect(within(pending).getByRole('button', { name: 'کپی لینک پرداخت' })).toBeInTheDocument();
    expect(within(pending).getByText(/با پیامک نمی‌روند/)).toBeInTheDocument();
  });

  it('sends one Idempotency-Key per sale', async () => {
    const keys: (string | null)[] = [];
    server.use(
      http.post('/api/sales/v1/customers/:id/sell/', async ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'));
        return getResponse(handlers, request);
      }),
    );
    const user = userEvent.setup();
    renderApp(ERFAN);
    await user.click(await screen.findByText('فروش تازه'));
    await user.click(screen.getByRole('button', { name: /^خرید جدید/ }));
    const dialog = await screen.findByRole('dialog', { name: 'خرید جدید برای عرفان ملکی' });
    await user.click(await within(dialog).findByRole('button', { name: 'نگارش' }));
    await user.click(within(dialog).getByRole('checkbox', { name: /نگارش رزومه/ }));
    await user.click(screen.getByRole('button', { name: 'ساختن فاکتور' }));
    await waitFor(() => expect(keys).toHaveLength(1));
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('opens «خرید جدید» on every kind of product from the purchases list', async () => {
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money`);
    const purchases = await screen.findByRole('region', { name: 'خریدها' });
    await user.click(within(purchases).getByRole('button', { name: 'خرید جدید' }));
    const dialog = await screen.findByRole('dialog', { name: 'خرید جدید برای عرفان ملکی' });
    expect(within(dialog).getByRole('button', { name: 'همه' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // Every kind is offered at once, each under its name.
    expect(await within(dialog).findByRole('group', { name: 'مشاوره' })).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: 'نگارش' })).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: /اپلای ارشد/ })).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: /نگارش رزومه/ })).toBeInTheDocument();
  });

  it('opens the sale on a filtered kind, which the seller can change', async () => {
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money`);
    const purchases = await screen.findByRole('region', { name: 'خریدها' });
    await user.click(within(purchases).getByRole('radio', { name: 'نگارش' }));
    // Same words on a filtered list: a new purchase, not a writing-only sale.
    await user.click(within(purchases).getByRole('button', { name: 'خرید جدید' }));
    const dialog = await screen.findByRole('dialog', { name: 'خرید جدید برای عرفان ملکی' });
    expect(within(dialog).getByRole('button', { name: 'نگارش' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      await within(dialog).findByRole('checkbox', { name: /نگارش رزومه/ }),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('checkbox', { name: /اپلای ارشد/ })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'مشاوره' }));
    expect(within(dialog).getByRole('checkbox', { name: /اپلای ارشد/ })).toBeInTheDocument();
  });

  /** Opens the sale with «نگارش رزومه» (3,500,000 toman) in the basket. */
  async function saleWithCv(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByText('فروش تازه'));
    await user.click(screen.getByRole('button', { name: /^خرید جدید/ }));
    const dialog = await screen.findByRole('dialog', { name: 'خرید جدید برای عرفان ملکی' });
    await user.click(await within(dialog).findByRole('button', { name: 'نگارش' }));
    await user.click(within(dialog).getByRole('checkbox', { name: /نگارش رزومه/ }));
    return dialog;
  }

  it('sells at an agreed total typed in Persian digits, credit taken after it (C01, C05)', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post('/api/sales/v1/customers/:id/sell/', async ({ request }) => {
        bodies.push(await request.clone().json());
        return getResponse(handlers, request);
      }),
    );
    const user = userEvent.setup();
    const router = renderApp(ERFAN);
    const dialog = await saleWithCv(user);
    // No discount code on a seller's sale: the agreed total starts at the standard price.
    expect(within(dialog).queryByLabelText('کد تخفیف')).toBeNull();
    const agreed = within(dialog).getByLabelText('مبلغ توافق‌شده فاکتور');
    await waitFor(() => expect(agreed).toHaveValue('3,500,000'));
    await user.clear(agreed);
    await user.type(agreed, '۳۰۰۰۰۰۰');
    expect(agreed).toHaveValue('3,000,000');
    expect(
      await within(dialog).findByText(
        '۵۰۰٬۰۰۰ تومان کمتر از قیمت عادی. اعتبار کیف پول بعد از این کم می‌شود.',
      ),
    ).toBeInTheDocument();
    expect(await within(dialog).findByText('۳٬۰۰۰٬۰۰۰ تومان')).toBeInTheDocument();
    // The credit changes what is left to pay, never the agreed total.
    await user.click(within(dialog).getByRole('checkbox', { name: /اعتبار کیف پول/ }));
    expect(await within(dialog).findByText('۲٬۷۵۰٬۰۰۰ تومان')).toBeInTheDocument();
    expect(agreed).toHaveValue('3,000,000');
    await user.click(screen.getByRole('button', { name: 'ساختن فاکتور' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ agreed_amount: 3_000_000, use_credit: true });
    expect(bodies[0]).not.toHaveProperty('discount_code');

    // The same window turns to the handoff: the link as text to read out, and the numbers.
    const done = await screen.findByRole('dialog', { name: 'فاکتور ساخته شد' });
    expect(within(done).getByText(/\/panel\/pay\/TOKEN\d+$/)).toBeInTheDocument();
    expect(within(done).getByRole('button', { name: 'کپی لینک فاکتور' })).toBeInTheDocument();
    expect(within(done).getByRole('link', { name: 'باز کردن فاکتور' })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(within(done).getByText('منتظر پرداخت مشتری')).toBeInTheDocument();
    expect(within(done).getByText('مبلغ توافق‌شده (قیمت عادی ۳٬۵۰۰٬۰۰۰)')).toBeInTheDocument();
    expect(within(done).getByText('−۲۵۰٬۰۰۰')).toBeInTheDocument();
    // The transfer account by its name, never raw `{{bank}} •••• {{tail}}` (meeting03 plan 6).
    expect(
      await within(done).findByText(
        /^مشتری اول «پرداخت آنلاین» را می‌بیند.*به حساب «.+» واریز می‌کند\.$/,
      ),
    ).toBeInTheDocument();
    expect(done.textContent).not.toMatch(/\{\{|\}\}/);
    const sold = new URLSearchParams(router.state.location.search).get('sold');
    expect(sold).toMatch(/^\d+$/);

    // «بستن» leaves the new payment selected on the money tab.
    const close = within(done).getAllByRole('button', { name: 'بستن' }).at(-1);
    if (!close) throw new Error('no close');
    await user.click(close);
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'فاکتور ساخته شد' })).toBeNull(),
    );
    expect(router.state.location.pathname).toBe(`${ERFAN}/money`);
    const after = new URLSearchParams(router.state.location.search);
    expect(after.get('sold')).toBeNull();
    expect(after.get('payment')).toBe(sold);
    expect(
      await screen.findByRole('region', { name: invoiceOf('نگارش رزومه') }),
    ).toBeInTheDocument();
  });

  it('keeps the same key after a lost answer, and a reload shows the handoff again (D04, D07)', async () => {
    const keys: (string | null)[] = [];
    let lose = true;
    server.use(
      http.post('/api/sales/v1/customers/:id/sell/', async ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'));
        if (lose) {
          lose = false;
          return HttpResponse.error();
        }
        return getResponse(handlers, request);
      }),
    );
    const user = userEvent.setup();
    const router = renderApp(ERFAN);
    await saleWithCv(user);
    await waitFor(() => expect(screen.getByRole('button', { name: 'ساختن فاکتور' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'ساختن فاکتور' }));
    await waitFor(() => expect(keys).toHaveLength(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'ساختن فاکتور' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'ساختن فاکتور' }));
    expect(await screen.findByRole('dialog', { name: 'فاکتور ساخته شد' })).toBeInTheDocument();
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);

    const { pathname, search } = router.state.location;
    cleanup();
    renderApp(`${pathname}${search}`);
    const again = await screen.findByRole('dialog', { name: 'فاکتور ساخته شد' });
    expect(await within(again).findByText(/\/panel\/pay\/TOKEN\d+$/)).toBeInTheDocument();
    expect(within(again).getByText('نگارش رزومه')).toBeInTheDocument();
    expect(keys).toHaveLength(2);
  });

  it('reads the payment again, never sells again, when the handoff did not load (D05)', async () => {
    const calls = { sell: 0, payments: 0 };
    server.use(
      http.post('/api/sales/v1/customers/:id/sell/', () => {
        calls.sell += 1;
        return HttpResponse.json({}, { status: 500 });
      }),
      http.get('/api/sales/v1/customers/:id/sell/987654/', async ({ request }) => {
        calls.payments += 1;
        return getResponse(handlers, request);
      }),
    );
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money?sold=987654`);
    const done = await screen.findByRole('dialog', { name: 'فاکتور ساخته شد' });
    expect(await within(done).findByText(/فاکتور ۹۸۷۶۵۴ ساخته شده/)).toBeInTheDocument();
    const before = calls.payments;
    await user.click(within(done).getByRole('button', { name: 'تلاش دوباره' }));
    await waitFor(() => expect(calls.payments).toBe(before + 1));
    expect(calls.sell).toBe(0);
  });

  it('a sale the credit covers is paid at once, with no link to send', async () => {
    const user = userEvent.setup();
    renderApp(ERFAN);
    const dialog = await saleWithCv(user);
    const agreed = within(dialog).getByLabelText('مبلغ توافق‌شده فاکتور');
    await waitFor(() => expect(agreed).toHaveValue('3,500,000'));
    await user.clear(agreed);
    await user.type(agreed, '200000');
    await user.click(within(dialog).getByRole('checkbox', { name: /اعتبار کیف پول/ }));
    await user.click(await screen.findByRole('button', { name: 'ثبت خرید بدون پرداخت' }));
    const done = await screen.findByRole('dialog', { name: 'فاکتور ساخته شد' });
    expect(await within(done).findByText(/^لینک و پیامک پرداختی لازم نیست/)).toBeInTheDocument();
    expect(within(done).queryByRole('button', { name: 'کپی لینک فاکتور' })).toBeNull();
  });

  it('sends no agreed total while the standard price stands, and asks for one left blank (C04)', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post('/api/sales/v1/customers/:id/sell/', async ({ request }) => {
        bodies.push(await request.clone().json());
        return getResponse(handlers, request);
      }),
    );
    const user = userEvent.setup();
    renderApp(ERFAN);
    const dialog = await saleWithCv(user);
    const agreed = within(dialog).getByLabelText('مبلغ توافق‌شده فاکتور');
    await waitFor(() => expect(agreed).toHaveValue('3,500,000'));
    await user.clear(agreed);
    // Blank is not zero: nothing is priced or sold until an amount is typed.
    expect(within(dialog).getByText(/مبلغ فاکتور را بنویسید/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ساختن فاکتور' })).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'برگشت به قیمت عادی' }));
    await waitFor(() => expect(agreed).toHaveValue('3,500,000'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'ساختن فاکتور' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'ساختن فاکتور' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).not.toHaveProperty('agreed_amount');
  });

  it('puts an agreed total back to the standard price when the basket changes (C09)', async () => {
    const user = userEvent.setup();
    renderApp(ERFAN);
    const dialog = await saleWithCv(user);
    const agreed = within(dialog).getByLabelText('مبلغ توافق‌شده فاکتور');
    await waitFor(() => expect(agreed).toHaveValue('3,500,000'));
    await user.clear(agreed);
    await user.type(agreed, '1000000');
    await user.click(within(dialog).getByRole('checkbox', { name: /نگارش انگیزه‌نامه/ }));
    expect(within(dialog).getByText(/سبد عوض شد/)).toBeInTheDocument();
    await waitFor(() => expect(agreed).not.toHaveValue('1,000,000'));
    expect(within(dialog).queryByRole('button', { name: 'برگشت به قیمت عادی' })).toBeNull();
  });

  it('offers only card transfer below the gateway minimum, and nothing to pay at zero', async () => {
    const user = userEvent.setup();
    renderApp(ERFAN);
    const dialog = await saleWithCv(user);
    const agreed = within(dialog).getByLabelText('مبلغ توافق‌شده فاکتور');
    await waitFor(() => expect(agreed).toHaveValue('3,500,000'));
    await user.clear(agreed);
    await user.type(agreed, '5000');
    const online = await within(dialog).findByRole('radio', { name: /^پرداخت آنلاین/ });
    await waitFor(() => expect(online).toBeDisabled());
    expect(within(dialog).getByRole('radio', { name: /^کارت‌به‌کارت/ })).toBeChecked();
    // A free sale is a sales manager's: a seller is told so and can't submit it.
    await user.clear(agreed);
    await user.type(agreed, '0');
    expect(await within(dialog).findByText(/فقط با مدیر فروش است/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ساختن فاکتور' })).toBeDisabled();
    expect(within(dialog).queryByRole('radio', { name: /^پرداخت آنلاین/ })).toBeNull();
  });

  it("opens and closes the sale without loading the customer's page again", async () => {
    const user = userEvent.setup();
    renderApp(ERFAN);
    await screen.findByText('فروش تازه');
    // The page's own requests are done (on a slow runner some still start after its first text),
    // so the count below is only what the sale does.
    await settled();
    // Everything on the page is stale by now: a revalidation would fetch it all again.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 10 * 60_000);
    const gets: string[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'GET' && request.url.includes('/customers/105/'))
        gets.push(new URL(request.url).pathname);
    });
    try {
      const dialog = await saleWithCv(user);
      await user.click(within(dialog).getByRole('button', { name: 'انصراف' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(gets).toEqual([]);
    } finally {
      server.events.removeAllListeners('request:start');
      vi.useRealTimers();
    }
  });

  it('lets a sales manager sell for 0, paid at once with no link', async () => {
    localStorage.setItem('scorize.mock.session', '4');
    const user = userEvent.setup();
    renderApp(ERFAN);
    const dialog = await saleWithCv(user);
    const agreed = within(dialog).getByLabelText('مبلغ توافق‌شده فاکتور');
    await waitFor(() => expect(agreed).toHaveValue('3,500,000'));
    await user.clear(agreed);
    await user.type(agreed, '0');
    expect(await within(dialog).findByText(/چیزی برای پرداخت نمی‌ماند/)).toBeInTheDocument();
    expect(within(dialog).queryByText(/فقط با مدیر فروش است/)).toBeNull();
    expect(screen.getByRole('button', { name: 'ثبت خرید بدون پرداخت' })).toBeEnabled();
  });

  it("says a free sale is a manager's when the server refuses it", async () => {
    server.use(
      http.post('/api/sales/v1/customers/:id/sell/', () =>
        HttpResponse.json(
          { detail: 'Only a sales manager sells for free.', code: 'agreed_zero' },
          { status: 403 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderApp(ERFAN);
    const dialog = await saleWithCv(user);
    const submit = screen.getByRole('button', { name: 'ساختن فاکتور' });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);
    expect(await within(dialog).findByText(/فقط با مدیر فروش است/)).toBeInTheDocument();
    expect(submit).toBeDisabled();
  });

  it('prices again when the wallet credit changed under the sale', async () => {
    server.use(
      http.post('/api/sales/v1/customers/:id/sell/', () =>
        HttpResponse.json(
          { detail: 'The credit changed.', code: 'credit_changed' },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderApp(ERFAN);
    await saleWithCv(user);
    const submit = screen.getByRole('button', { name: 'ساختن فاکتور' });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);
    expect(
      await toasts().findByText(/اعتبار کیف پول مشتری همین الان تغییر کرد/),
    ).toBeInTheDocument();
  });

  it('sends a card transfer to the account the seller picks, showing what the customer sees', async () => {
    const user = userEvent.setup();
    renderApp(ERFAN);
    await user.click(await screen.findByText('فروش تازه'));
    await user.click(screen.getByRole('button', { name: /^خرید جدید/ }));
    const dialog = await screen.findByRole('dialog', { name: 'خرید جدید برای عرفان ملکی' });
    await user.click(await within(dialog).findByRole('button', { name: 'نگارش' }));
    await user.click(within(dialog).getByRole('checkbox', { name: /نگارش رزومه/ }));
    // Online needs no account.
    expect(within(dialog).queryByRole('group', { name: 'به کدام حساب واریز کند' })).toBeNull();
    await user.click(within(dialog).getByRole('radio', { name: /^کارت‌به‌کارت/ }));
    const accounts = within(dialog).getByRole('group', { name: 'به کدام حساب واریز کند' });
    expect(within(dialog).getByText('•••• ۴۴۲۱')).toBeInTheDocument();
    await user.click(within(accounts).getByRole('radio', { name: /سامان، فروش/ }));
    // The preview shows the chosen card, masked: sellers never see the whole number.
    expect(within(dialog).getByText('•••• ۹۰۱۲')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ساختن فاکتور' }));
    await waitFor(() => expect(saleWallet()).toBe(2));
  });

  it('says so when the picked account was just turned off', async () => {
    server.use(
      http.post('/api/sales/v1/customers/:id/sell/', () =>
        HttpResponse.json(
          { detail: 'This account was just turned off: choose another.', code: 'account_closed' },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderApp(ERFAN);
    await user.click(await screen.findByText('فروش تازه'));
    await user.click(screen.getByRole('button', { name: /^خرید جدید/ }));
    const dialog = await screen.findByRole('dialog', { name: 'خرید جدید برای عرفان ملکی' });
    await user.click(await within(dialog).findByRole('button', { name: 'نگارش' }));
    await user.click(within(dialog).getByRole('checkbox', { name: /نگارش رزومه/ }));
    await user.click(within(dialog).getByRole('radio', { name: /^کارت‌به‌کارت/ }));
    await user.click(screen.getByRole('button', { name: 'ساختن فاکتور' }));
    expect(
      await toasts().findByText('این حساب همین حالا خاموش شد. حساب دیگری انتخاب کنید.'),
    ).toBeInTheDocument();
  });

  it('sells a consultation at a time picked on the schedule', async () => {
    const user = userEvent.setup();
    renderApp(ERFAN);
    await user.click(await screen.findByText('فروش تازه'));
    await user.click(screen.getByRole('button', { name: /^خرید جدید/ }));
    const dialog = await screen.findByRole('dialog', { name: 'خرید جدید برای عرفان ملکی' });
    await user.click(await within(dialog).findByRole('checkbox', { name: /اپلای ارشد/ }));
    // No calendar inside the sale: a chip opens it in its own window.
    expect(within(dialog).queryByRole('region', { name: /^زمان مشاوره‌ی اپلای ارشد/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'ساختن فاکتور' }));
    expect(await within(dialog).findByText('زمان مشاوره را انتخاب کنید.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'انتخاب زمان' }));
    const picker = await screen.findByRole('dialog', { name: /^زمان مشاوره‌ی اپلای ارشد/ });
    const times = within(picker).getByRole('region', { name: /^زمان مشاوره‌ی اپلای ارشد/ });

    // Each free time is a block naming its consultant; a pick closes the window, the chip names it.
    const [block] = within(times).getAllByRole('button', { name: /حسین رحیمی/ });
    if (!block) throw new Error('no free time');
    await user.click(block);
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /^زمان مشاوره‌ی اپلای ارشد/ })).toBeNull(),
    );
    expect(within(dialog).getByRole('button', { name: /·/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'ساختن فاکتور' }));
    expect(await screen.findByRole('dialog', { name: 'فاکتور ساخته شد' })).toBeInTheDocument();
  });

  it('details: automatically saves a section', async () => {
    const user = userEvent.setup();
    renderApp(`${ERFAN}/info`);
    const personal = await screen.findByRole('region', { name: 'مشخصات' });
    const city = within(personal).getByLabelText('شهر محل زندگی');
    await user.clear(city);
    await user.type(city, 'تهران');
    expect(await within(personal).findByText('همهٔ تغییرات ذخیره شد')).toBeInTheDocument();
  });

  it('details: copies the tablet form link to send (it names no customer)', async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText');
    renderApp(`${ERFAN}/info`);
    const quick = await screen.findByRole('group', { name: 'دسترسی سریع' });
    // The info tab's own button (the head's quick one is checked below).
    const copy = () =>
      screen
        .getAllByRole('button', { name: 'کپی لینک فرم تبلت' })
        .find((button) => !quick.contains(button)) as HTMLElement;
    await waitFor(() => expect(copy()).toBeDefined());
    await user.click(copy());
    expect(write).toHaveBeenCalledWith('https://scorize.com/panel/background');
    expect(await toasts().findByText(/^لینک فرم تبلت کپی شد/)).toBeInTheDocument();
    write.mockRejectedValueOnce(new Error('denied'));
    await user.click(copy());
    expect(await toasts().findByText('لینک کپی نشد. دوباره امتحان کنید.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'باز کردن فرم تبلت' })).toBeInTheDocument();
    write.mockRestore();
  });

  it('head: the quick actions are icons, and the tablet link copies from there too', async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText');
    renderApp(ERFAN);
    const quick = await screen.findByRole('group', { name: 'دسترسی سریع' });
    // Every quick action is an icon with a name, no visible text.
    // WhatsApp, Telegram, the tablet link and the in-person meeting.
    const items = quick.querySelectorAll('a, button');
    expect(items).toHaveLength(4);
    for (const item of items) {
      expect(item).toHaveAccessibleName();
      expect(item.textContent).toBe('');
    }
    const tablet = within(quick).getByRole('button', { name: 'کپی لینک فرم تبلت' });
    expect(tablet).toHaveAttribute('data-tip', 'کپی لینک فرم تبلت');
    await user.click(tablet);
    expect(write).toHaveBeenCalledWith('https://scorize.com/panel/background');
    expect(await toasts().findByText(/^لینک فرم تبلت کپی شد/)).toBeInTheDocument();
    expect(tablet).toHaveAttribute('data-tip', 'کپی شد');
    write.mockRestore();
  });

  it('head: the tablet link shows from the overview alone, with no phone, and only when sent', async () => {
    // The overview as the mock sends it, changed: no mobile number and no ready messages.
    let share: string | undefined = 'https://scorize.com/panel/background';
    server.use(
      http.get('/api/sales/v1/customers/:id/', async ({ request }) => {
        const answer = await getResponse(handlers, request);
        const data = (await answer?.json()) as CustomerData;
        return HttpResponse.json({ ...data, phone: '', templates: [], tablet_share_url: share });
      }),
    );
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText');
    // A direct load of the overview: the info tab (which has its own copy) is never opened.
    renderApp(ERFAN);
    let quick = await screen.findByRole('group', { name: 'دسترسی سریع' });
    await user.click(within(quick).getByRole('button', { name: 'کپی لینک فرم تبلت' }));
    // The generic link, never the office's customer-specific tablet_url.
    expect(write).toHaveBeenCalledWith('https://scorize.com/panel/background');
    cleanup();

    // An overview without the link (a Django from before it was sent): the rest stays.
    share = undefined;
    renderApp(ERFAN);
    quick = await screen.findByRole('group', { name: 'دسترسی سریع' });
    expect(within(quick).queryByRole('button', { name: 'کپی لینک فرم تبلت' })).toBeNull();
    expect(quick.querySelectorAll('a, button')).toHaveLength(3);
    write.mockRestore();
  });

  it('purchases: one row per Django invoice, filtered by kind', async () => {
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money`);
    const purchases = await screen.findByRole('region', { name: 'خریدها' });
    expect(within(purchases).getByText('نگارش رزومه')).toBeInTheDocument();
    await user.click(within(purchases).getByRole('radio', { name: 'مشاوره' }));
    expect(within(purchases).queryByText('نگارش رزومه')).not.toBeInTheDocument();
    // The paid session and the failed attempt.
    expect(within(purchases).getAllByText('مشاوره‌ی اپلای ارشد')).toHaveLength(2);
    expect(within(purchases).getByText('پرداخت ناموفق')).toBeInTheDocument();
  });

  it('old purchases and payments addresses open the one contract-and-money tab', async () => {
    const router = renderApp(`${ERFAN}/payments?payment=4902`);
    expect(
      await screen.findByRole('region', { name: invoiceOf('بسته‌ی نمونه انگیزه‌نامه‌ها') }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`${ERFAN}/money`);
    expect(screen.getByRole('link', { name: /^قرارداد و پول/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('notebook: the team notes are in the shared column, a new one goes to everyone', async () => {
    const user = userEvent.setup();
    renderApp(ERFAN);
    // A phone: the shared column opens from the header.
    await user.click(await screen.findByRole('button', { name: 'درباره‌ی مشتری و یادداشت‌ها' }));
    const notes = await screen.findByRole('region', { name: 'یادداشت‌ها' });
    expect(await within(notes).findByText(/پدرش هزینه را می‌دهد/)).toBeInTheDocument();
    expect(within(notes).getByText('یادداشت قدیمی فروش')).toBeInTheDocument();
    await user.type(within(notes).getByLabelText(/^یادداشت درباره‌ی/), 'تا آخر هفته خبر می‌دهد');
    await user.click(within(notes).getByRole('button', { name: 'سنجاق', pressed: false }));
    await user.click(within(notes).getByRole('button', { name: 'ثبت' }));
    expect(await toasts().findByText('یادداشت ذخیره شد.')).toBeInTheDocument();
    expect(await within(notes).findByText('تا آخر هفته خبر می‌دهد')).toBeInTheDocument();
    // Pinned when written.
    expect(within(notes).getAllByRole('button', { name: 'برداشتن سنجاق' }).length).toBeGreaterThan(
      0,
    );
    // Mine: I can change it.
    await user.click(within(notes).getByRole('button', { name: 'ویرایش' }));
    expect(within(notes).getByLabelText('متن یادداشت')).toHaveValue('تا آخر هفته خبر می‌دهد');
  });

  it('details: countries are picked from the list and removed from their pills', async () => {
    const user = userEvent.setup();
    renderApp(`${ERFAN}/info`);
    const goal = await screen.findByRole('region', { name: 'هدف و شرایط' });
    const picked = () =>
      within(within(goal).getByRole('list', { name: 'کشورهای مورد نظر' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent);
    expect(picked()).toEqual(['هلند', 'آلمان']);
    const add = within(goal).getByRole('combobox', { name: 'کشورهای مورد نظر' });
    // A picked country isn't offered again.
    expect(within(add).queryByRole('option', { name: 'آلمان' })).toBeNull();
    await user.selectOptions(add, 'کانادا');
    await user.click(within(goal).getByRole('button', { name: 'حذف هلند' }));
    expect(picked()).toEqual(['آلمان', 'کانادا']);
    expect(await within(goal).findByText('همهٔ تغییرات ذخیره شد')).toBeInTheDocument();
  });

  it('application file is read-only', async () => {
    renderApp(`${ERFAN}/apply`);
    expect(await screen.findByText(/فقط خواندنی/)).toBeInTheDocument();
    expect(screen.getByText('University of Twente')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'ذخیره' })).not.toBeInTheDocument();
  });

  it('offer: a big discount needs the manager; the draft goes to the manager', async () => {
    const user = userEvent.setup();
    const router = renderApp(`${ERFAN}/offer?step=2`);
    await screen.findByRole('heading', { level: 1, name: 'قرارداد استاندارد' });
    await user.selectOptions(screen.getByLabelText('تخفیف'), '15');
    expect(screen.getByText(/فقط با تأیید مدیر فروش ممکن است/)).toBeInTheDocument();

    // Sending is the last step (S71), after the whole contract is read.
    await user.click(screen.getByRole('button', { name: 'بعدی: متن و متغیرها' }));
    await user.click(await screen.findByRole('button', { name: 'بعدی: پیش‌نمایش و ارسال' }));
    expect(await screen.findByRole('region', { name: 'پیش‌نمایش قرارداد' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ارسال برای مشتری و مدیر' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'ارسال فقط برای مدیر' }));
    await screen.findByRole('heading', { level: 1, name: 'عرفان ملکی' });
    expect(router.state.location.pathname).toBe(ERFAN);
  });

  it('offer: the instalments are what was agreed in the session and must add up', async () => {
    const user = userEvent.setup();
    renderApp(`${ERFAN}/offer?step=2`);
    await screen.findByRole('heading', { level: 1, name: 'قرارداد استاندارد' });
    const mismatch = 'برای ارسال، جمع اقساط باید با مبلغ قرارداد برابر باشد.';
    const incomplete = 'هر قسط مبلغ می‌خواهد و قسطِ تاریخ‌دار، تاریخ.';
    expect(screen.getByText(/جمع اقساط ۷۰٬۰۰۰٬۰۰۰ تومان از ۷۰٬۰۰۰٬۰۰۰ تومان/)).toBeInTheDocument();

    // The customer pays a bigger prepayment (typed in Persian digits): the others share the rest.
    const amounts = () => screen.getAllByLabelText<HTMLInputElement>('مبلغ (تومان)');
    await user.clear(amounts()[0] as HTMLElement);
    await user.type(amounts()[0] as HTMLElement, '۴۰۰۰۰۰۰۰');
    expect(amounts().map((input) => input.value)).toEqual([
      '40,000,000',
      '15,000,000',
      '15,000,000',
    ]);
    expect(screen.queryByText(mismatch)).not.toBeInTheDocument();
    // The second typed too: the last takes what is left, its step kept.
    await user.selectOptions(screen.getAllByLabelText('زمان پرداخت')[1] as HTMLElement, 'visa');
    await user.clear(amounts()[1] as HTMLElement);
    await user.type(amounts()[1] as HTMLElement, '10000000');
    expect(amounts().map((input) => input.value)).toEqual([
      '40,000,000',
      '10,000,000',
      '20,000,000',
    ]);
    expect(screen.getAllByLabelText('زمان پرداخت')[1]).toHaveValue('visa');
    // Every row typed and passing the price: named on this step, and the offer can't go.
    await user.clear(amounts()[2] as HTMLElement);
    await user.type(amounts()[2] as HTMLElement, '25000000');
    expect(screen.getByRole('alert')).toHaveTextContent(/۵٬۰۰۰٬۰۰۰ تومان از مبلغ قرارداد بیشتر/);
    expect(screen.getByText(mismatch)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'برگرداندن قسط ۳ به محاسبه‌ی خودکار' }));
    expect(amounts().map((input) => input.value)).toEqual([
      '40,000,000',
      '10,000,000',
      '20,000,000',
    ]);
    expect(screen.queryByText(mismatch)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'افزودن قسط' }));
    expect(screen.getByText('قسط ۴')).toBeInTheDocument();
    expect(screen.getByText(incomplete)).toBeInTheDocument(); // the new dated row has no date yet
    await user.click(screen.getByRole('button', { name: 'حذف قسط ۴' }));
    expect(screen.queryByText(incomplete)).not.toBeInTheDocument();

    // On the last step the send button follows the same rule.
    await user.click(screen.getByRole('button', { name: 'رفتن به «پیش‌نمایش و ارسال»' }));
    expect(await screen.findByRole('button', { name: 'ارسال فقط برای مدیر' })).toBeEnabled();
  });

  it('offer: instalment amount field title matches the contract currency unit', async () => {
    server.use(
      http.get('*/api/sales/v1/customers/105/offer/', async ({ request }) => {
        const res = await getResponse(handlers, request);
        const body = (await res?.json()) as { options: Record<string, unknown> };
        return HttpResponse.json({
          ...body,
          options: { ...body.options, currency: 'EUR' },
        });
      }),
    );
    renderApp(`${ERFAN}/offer?step=2`);
    await screen.findByRole('heading', { level: 1, name: 'قرارداد استاندارد' });
    expect(screen.getAllByLabelText('مبلغ (یورو)').length).toBeGreaterThan(0);
    expect(screen.queryByLabelText('مبلغ (تومان)')).not.toBeInTheDocument();
  });

  it('offer: step 3 previews the full document, and step 4 explains why send buttons are disabled', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/api/sales/v1/customers/105/offer/', async ({ request }) => {
        const res = await getResponse(handlers, request);
        const body = (await res?.json()) as { options: Record<string, unknown> };
        return HttpResponse.json({
          ...body,
          options: {
            ...body.options,
            variables: [{ name: 'دانشگاه مقصد', value: '' }],
          },
        });
      }),
    );
    renderApp(`${ERFAN}/offer?step=3`);
    await screen.findByRole('heading', { level: 1, name: 'قرارداد استاندارد' });

    // Sticky preview banner opens the whole contract document while editing.
    await user.click(screen.getByRole('button', { name: 'مشاهده‌ی متن کامل' }));
    const dialog = await screen.findByRole('dialog', { name: 'پیش‌نمایش قرارداد' });
    expect(within(dialog).getByText('قرارداد استاندارد')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'بستن' }));
    // Fully closed before the next click, like a person would wait.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // «بعدی» stays on this step: the missing blank is named and its field focused.
    await user.click(screen.getByRole('button', { name: 'بعدی: پیش‌نمایش و ارسال' }));
    // Looked up on each try: the field can be redrawn after the check.
    await waitFor(() => expect(screen.getByLabelText('دانشگاه مقصد')).toHaveFocus());
    const blank = screen.getByLabelText('دانشگاه مقصد');
    expect(blank).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getAllByText('«دانشگاه مقصد» را پر کنید.').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'ارسال فقط برای مدیر' })).not.toBeInTheDocument();

    // The step bar still opens the last step: both send buttons are disabled, the reason a link back.
    await user.click(screen.getByRole('button', { name: 'رفتن به «پیش‌نمایش و ارسال»' }));
    expect(await screen.findByRole('button', { name: 'ارسال فقط برای مدیر' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'ارسال برای مشتری و مدیر' })).toBeDisabled();
    await user.click(
      screen.getByRole('button', { name: 'متن و متغیرها: «دانشگاه مقصد» را پر کنید.' }),
    );
    await waitFor(() => expect(screen.getByLabelText('دانشگاه مقصد')).toHaveFocus());
    await user.type(screen.getByLabelText('دانشگاه مقصد'), 'TU Berlin');
    await user.click(screen.getByRole('button', { name: 'بعدی: پیش‌نمایش و ارسال' }));
    expect(await screen.findByRole('button', { name: 'ارسال فقط برای مدیر' })).toBeEnabled();
  });

  it('offer: an optional blank may stay empty; a date blank is a date picker', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/api/sales/v1/customers/105/offer/', async ({ request }) => {
        const res = await getResponse(handlers, request);
        const body = (await res?.json()) as { options: Record<string, unknown> };
        return HttpResponse.json({
          ...body,
          options: {
            ...body.options,
            variables: [
              { name: 'توضیح', default: '', kind: 'text', required: false },
              { name: 'مهلت تحویل مدارک', default: '2027-01-21', kind: 'date', required: true },
              { name: 'نام پدر', default: '', kind: 'text', required: true },
            ],
            prefill: { 'نام پدر': 'رضا' },
          },
        });
      }),
    );
    renderApp(`${ERFAN}/offer?step=3`);
    await screen.findByRole('heading', { level: 1, name: 'قرارداد استاندارد' });
    expect(screen.getByLabelText('توضیح (اختیاری)')).toHaveValue('');
    expect(screen.getByLabelText('نام پدر')).toHaveValue('رضا');
    expect(screen.getByText('از پرونده‌ی مشتری پر شد؛ می‌توانید تغییرش دهید.')).toBeInTheDocument();
    // The date blank opens a calendar, not a text field.
    expect(screen.getAllByRole('button', { name: /مهلت تحویل مدارک/ }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('textbox', { name: 'مهلت تحویل مدارک' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'بعدی: پیش‌نمایش و ارسال' }));
    expect(await screen.findByRole('button', { name: 'ارسال فقط برای مدیر' })).toBeEnabled();
  });

  it('offer: «کد ملی» takes ASCII digits typed, pasted or restored; its neighbour is untouched', async () => {
    const user = userEvent.setup();
    const NATIONAL = 'كد ملي'; // the manager typed it with Arabic letters
    const sent: { variables: Record<string, string> }[] = [];
    let stored: string | null = null;
    server.use(
      http.get('*/api/sales/v1/customers/105/offer/', async ({ request }) => {
        const res = await getResponse(handlers, request);
        const body = (await res?.json()) as {
          options: Record<string, unknown>;
          draft: { variables: Record<string, string> } | null;
        };
        return HttpResponse.json({
          ...body,
          options: {
            ...body.options,
            variables: [
              { name: NATIONAL, default: '' },
              { name: 'تعداد سرچ', default: '10' },
            ],
          },
          // An older draft, saved before the field kept ASCII digits.
          draft:
            sent[0] && stored !== null
              ? { ...sent[0], variables: { ...sent[0].variables, [NATIONAL]: stored } }
              : body.draft,
        });
      }),
      http.post('*/api/sales/v1/customers/105/offer/', async ({ request }) => {
        const body = (await request.clone().json()) as { variables: Record<string, string> };
        sent.push(body);
        // The shared mock knows only the standard blanks: it saves the rest.
        const { [NATIONAL]: _national, ...known } = body.variables;
        const forwarded = new Request(request.url, {
          method: 'POST',
          headers: request.headers,
          body: JSON.stringify({ ...body, variables: known }),
        });
        return getResponse(handlers, forwarded);
      }),
    );
    renderApp(`${ERFAN}/offer?step=3`);
    await screen.findByRole('heading', { level: 1, name: 'قرارداد استاندارد' });
    const field = screen.getByLabelText(NATIONAL);
    expect(field).toHaveAttribute('inputmode', 'numeric');
    await user.type(field, '۰۰۱۲۳٤٥');
    expect(field).toHaveValue('0012345');
    await user.clear(field);
    await user.click(field);
    await user.paste('٠٠١٢٣٤٥٦٧٨');
    expect(field).toHaveValue('0012345678');
    const searches = screen.getByLabelText('تعداد سرچ');
    await user.clear(searches);
    await user.type(searches, '۱۵');
    expect(searches).toHaveValue('۱۵');

    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی پیش‌نویس' }));
    await waitFor(() => {
      expect(sent.at(-1)?.variables).toEqual({ [NATIONAL]: '0012345678', 'تعداد سرچ': '۱۵' });
    });

    // Restored with Persian digits: shown, previewed and sent in ASCII.
    stored = '۰۰۱۲۳۴۵۶۷۸';
    cleanup();
    renderApp(`${ERFAN}/offer?step=3`);
    await screen.findByRole('heading', { level: 1, name: 'قرارداد استاندارد' });
    expect(screen.getByLabelText(NATIONAL)).toHaveValue('0012345678');
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی پیش‌نویس' }));
    await waitFor(() => {
      expect(sent.at(-1)?.variables[NATIONAL]).toBe('0012345678');
    });
  });

  it('new contract: the seller picks a kind on the customer page, then builds it step by step (S71)', async () => {
    const user = userEvent.setup();
    const router = renderApp(ERFAN);
    await screen.findByRole('heading', { level: 1, name: 'عرفان ملکی' });
    await user.click(await screen.findByText('فروش تازه'));
    await user.click(screen.getByRole('button', { name: /^پیشنهاد قرارداد/ }));
    const dialog = await screen.findByRole('dialog', { name: 'کدام قرارداد؟' });
    // Each kind with what it offers, from what price, how much text.
    const turkey = within(dialog).getByRole('radio', { name: /اپلای رایگان ترکیه/ });
    expect(within(dialog).getByText('رایگان')).toBeInTheDocument();
    expect(within(dialog).getByText('۴ ماده · ۱ متغیر')).toBeInTheDocument();
    await user.click(turkey);
    await user.click(within(dialog).getByRole('button', { name: 'ادامه با «اپلای رایگان ترکیه»' }));
    await screen.findByRole('heading', { level: 1, name: 'اپلای رایگان ترکیه' });
    expect(router.state.location.pathname).toBe(`${ERFAN}/offer`);
    expect(router.state.location.search).toBe('?template=1');
    // Four steps; the first one is open.
    const steps = screen.getByRole('list', { name: 'قدم‌های ساختن قرارداد' });
    expect(within(steps).getByText('خدمات و جزئیات').closest('li')).toHaveAttribute(
      'aria-current',
      'step',
    );
    await user.click(screen.getByRole('button', { name: 'بعدی: مبلغ و اقساط' }));
    await screen.findByRole('button', { name: 'بعدی: متن و متغیرها' });
    expect(router.state.location.search).toBe('?template=1&step=2');
  });

  it('the summary shows the contract on its way, and the chooser offers to continue it (S71)', async () => {
    const user = userEvent.setup();
    renderApp(`${ERFAN}/offer?step=4`);
    await user.click(await screen.findByRole('button', { name: 'ارسال فقط برای مدیر' }));
    const card = await screen.findByRole('region', { name: 'قرارداد · قرارداد استاندارد' });
    expect(within(card).getByText('منتظر تأیید مدیر')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'پیش‌نمایش' })).toHaveAttribute(
      'href',
      expect.stringContaining('/offer?step=4'),
    );
    // The chooser offers to continue the open one.
    await user.click(await screen.findByText('فروش تازه'));
    await user.click(screen.getByRole('button', { name: /^پیشنهاد قرارداد/ }));
    const dialog = await screen.findByRole('dialog', { name: 'کدام قرارداد؟' });
    expect(
      within(dialog).getByText(/یک قرارداد باز دارد: «قرارداد استاندارد»/),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'ادامه‌ی همان' })).toBeInTheDocument();
  });
});

describe('instalment schedule', () => {
  it('suggests 40% at signing (rounded to 100,000), the rest monthly from the start', () => {
    const rows = suggestedSchedule(70_000_000, 3, '2026-11-22');
    expect(rows.map((row) => row.amount)).toEqual([28_000_000, 21_000_000, 21_000_000]);
    expect(rows.map((row) => row.when)).toEqual(['signing', 'date', 'date']);
    expect(rows[1]?.date).toBe('2026-12-22');
    expect(suggestedSchedule(5, 1, '2026-11-22')).toEqual([
      { amount: 5, when: 'signing', date: null },
    ]);
  });

  it('spreads what the typed rows leave over the others, and checks the rows', () => {
    const rows = rebalance(
      [
        { amount: 50_000_000, when: 'signing', date: null, fixed: true },
        { amount: 0, when: 'admission', date: null },
        { amount: 0, when: 'visa', date: null },
      ],
      104_500_000,
    );
    expect(rows.map((row) => row.amount)).toEqual([50_000_000, 27_250_000, 27_250_000]);
    expect(scheduleTotal(rows)).toBe(104_500_000);
    expect(scheduleComplete(rows)).toBe(true);
    expect(scheduleComplete([{ amount: 1, when: 'date', date: null }])).toBe(false);
  });

  it('keeps typed euro amounts and their dates: 1,680 as 1,000 + 340 + 340, then 1,000 + 200 + 480', () => {
    const start: Parameters<typeof rebalance>[0] = [
      { amount: 1000, when: 'signing', date: null, fixed: true },
      { amount: 0, when: 'date', date: '2027-01-21' },
      { amount: 0, when: 'admission', date: null },
    ];
    const first = rebalance(start, 1680, 'EUR');
    expect(first.map((row) => row.amount)).toEqual([1000, 340, 340]);
    const typed = first.map((row, index) =>
      index === 1 ? { ...row, amount: 200, fixed: true } : row,
    );
    const second = rebalance(typed, 1680, 'EUR');
    expect(second.map((row) => row.amount)).toEqual([1000, 200, 480]);
    expect(second[1]?.date).toBe('2027-01-21');
    expect(second.map((row) => row.when)).toEqual(['signing', 'date', 'admission']);
    // Already adding up: nothing moves.
    expect(rebalance(second, 1680, 'EUR')).toBe(second);
    // A rounding remainder goes to the last automatic row.
    expect(
      rebalance(
        [
          { amount: 1000, when: 'signing', date: null, fixed: true },
          { amount: 0, when: 'admission', date: null },
          { amount: 0, when: 'visa', date: null },
        ],
        1681,
        'EUR',
      ).map((row) => row.amount),
    ).toEqual([1000, 340, 341]);
    // Toman parts are rounded to 1,000.
    expect(
      rebalance(
        [
          { amount: 10_000_000, when: 'signing', date: null, fixed: true },
          { amount: 0, when: 'admission', date: null },
          { amount: 0, when: 'visa', date: null },
        ],
        20_000_500,
      ).map((row) => row.amount),
    ).toEqual([10_000_000, 5_000_000, 5_000_500]);
  });

  it('names typed amounts that pass the price or never add up', () => {
    const over = [
      { amount: 1500, when: 'signing' as const, date: null, fixed: true },
      { amount: 300, when: 'admission' as const, date: null, fixed: true },
      { amount: 0, when: 'visa' as const, date: null },
    ];
    expect(scheduleProblem(rebalance(over, 1680, 'EUR'), 1680)).toEqual({ kind: 'over', gap: 120 });
    const allTyped = [
      { amount: 1000, when: 'signing' as const, date: null, fixed: true },
      { amount: 200, when: 'admission' as const, date: null, fixed: true },
      { amount: 400, when: 'visa' as const, date: null, fixed: true },
    ];
    expect(scheduleProblem(rebalance(allTyped, 1680, 'EUR'), 1680)).toEqual({
      kind: 'mismatch',
      gap: 80,
    });
    expect(
      scheduleProblem(rebalance(over.slice(0, 1).concat(over[2] ?? []), 1680, 'EUR'), 1680),
    ).toBeNull();
  });

  it('suggests a euro prepayment rounded to 10, not to 100,000 toman', () => {
    expect(suggestedSchedule(1680, 3, '2026-11-22', 'EUR').map((row) => row.amount)).toEqual([
      670, 505, 505,
    ]);
  });
});
