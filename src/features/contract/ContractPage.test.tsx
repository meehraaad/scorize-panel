import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getResponse, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { handlers } from '@/mocks/handlers';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';

const SARA = 1; // applicant: 4 instalments (2 paid, 1 due, 1 later), 2 empty details (src/mocks/applicant.ts)
const MARYAM = 2; // no applicant file

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

const openContract = async () => {
  loginAs(SARA);
  renderApp('/contract');
  await screen.findByRole('heading', { name: 'قرارداد و پرداخت', level: 1 });
};

const installments = () => screen.getByRole('region', { name: 'قسط‌ها' });
/** One instalment row (0 = prepayment). */
const installment = (index: number) => {
  const row = within(installments()).getAllByRole('listitem')[index];
  if (!row) throw new Error(`No instalment row ${String(index)}`);
  return row;
};
const profile = () => screen.getByRole('region', { name: 'اطلاعات شما' });

describe('contract page', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('shows the contract, its instalments, details and documents', async () => {
    await openContract();
    const hero = screen.getByRole('region', { name: 'خلاصه‌ی قرارداد' });
    expect(within(hero).getByText('قرارداد شماره‌ی ۱۲۴۰ · سارا احمدی')).toBeInTheDocument();
    expect(within(hero).getByText('پذیرش، نگارش و ویزا')).toBeInTheDocument();
    expect(within(hero).getByText('۱۸۰٬۰۰۰٬۰۰۰ تومان')).toBeInTheDocument();
    expect(within(hero).getByText('فعال')).toBeInTheDocument();

    const waiting = screen.getByRole('region', { name: 'منتظر شما' });
    expect(waiting).toHaveTextContent('قسط ۲ از ۳');
    expect(within(waiting).getByRole('link', { name: 'پرداخت آنلاین' })).toHaveAttribute(
      'href',
      '/payments/501',
    );
    expect(waiting).toHaveTextContent('۲ مورد از اطلاعات شما خالی است');

    const rows = within(installments()).getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent('پیش‌پرداخت');
    expect(rows[0]).toHaveTextContent('پرداخت');
    expect(within(installment(0)).getByRole('link', { name: 'فاکتور پیش‌پرداخت' })).toHaveAttribute(
      'href',
      '/payments/505',
    );
    expect(rows[2]).toHaveTextContent('قسط ۲');
    expect(rows[2]).toHaveTextContent('بعد از پذیرش، پذیرش TU Munich ثبت شد');
    // The one due now is paid on its own invoice: one action.
    expect(within(installment(2)).getByRole('link', { name: 'پرداخت قسط ۲' })).toHaveAttribute(
      'href',
      '/payments/501',
    );
    expect(within(installment(2)).getAllByRole('link')).toHaveLength(1);
    expect(within(installment(3)).queryByText('هنوز نه')).toBeNull();
    // Not payable yet: no buttons.
    expect(within(installment(3)).queryByRole('link')).toBeNull();
    expect(within(installments()).getByText('پرداخت‌شده').nextSibling).toHaveTextContent(
      '۹۰٬۰۰۰٬۰۰۰ تومان',
    );

    expect(within(profile()).getByText('۲ مورد خالی')).toBeInTheDocument();
    // Set by the team or the account: no edit button.
    expect(within(profile()).queryByRole('button', { name: 'ویرایش ایمیل' })).toBeNull();
    expect(within(profile()).getByText('0912 000 0000')).toBeInTheDocument();

    const files = screen.getByRole('region', { name: 'اسناد قرارداد' });
    expect(within(files).getByRole('link', { name: 'دانلود اسکن قرارداد' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ارسال تیکت' })).toHaveAttribute('href', '/tickets');
  });

  it('shows the contract text approved for the applicant, a clause at a time', async () => {
    const user = userEvent.setup();
    await openContract();
    const clauses = screen.getByRole('region', { name: 'متن قرارداد' });
    expect(within(clauses).getByText('۲ ماده، همان‌طور که برای شما تأیید شد')).toBeInTheDocument();
    const text = within(clauses).getByText(/تا ۱۴ روز پس از امضا/);
    expect(text).not.toBeVisible();
    await user.click(within(clauses).getByText('فسخ قرارداد'));
    expect(text).toBeVisible();
  });

  it('edits a detail in place, checks it and saves it', async () => {
    const user = userEvent.setup();
    await openContract();

    await user.click(within(profile()).getByRole('button', { name: 'افزودن کد پستی' }));
    const input = within(profile()).getByLabelText('کد پستی');
    expect(input).toHaveFocus();

    await user.type(input, '123');
    await user.click(within(profile()).getByRole('button', { name: 'ثبت' }));
    expect(input).toHaveAccessibleDescription('این شماره ۱۰ رقم است.');

    // Persian digits typed on a phone keyboard are fine.
    await user.clear(input);
    await user.type(input, '۸۱۷۴۶۷۳۱۱۱');
    await user.click(within(profile()).getByRole('button', { name: 'ثبت' }));

    expect(await toasts().findByText('«کد پستی» ثبت شد.')).toBeInTheDocument();
    expect(within(profile()).getByText('8174673111')).toBeInTheDocument();
    expect(within(profile()).getByText('۱ مورد خالی')).toBeInTheDocument();
    // Focus goes back to the row.
    expect(within(profile()).getByRole('button', { name: 'ویرایش کد پستی' })).toHaveFocus();
  });

  it('cancels an edit with Escape', async () => {
    const user = userEvent.setup();
    await openContract();
    await user.click(
      within(profile()).getByRole('button', { name: 'ویرایش نام یکی از افراد نزدیک' }),
    );
    await user.keyboard('{Escape}');
    expect(within(profile()).queryByLabelText('نام یکی از افراد نزدیک')).toBeNull();
    expect(
      within(profile()).getByRole('button', { name: 'ویرایش نام یکی از افراد نزدیک' }),
    ).toHaveFocus();
  });

  it('before the case starts, shows the prepayment to pay above the contract', async () => {
    loginAs(SARA);
    localStorage.setItem('scorize.mock.access', 'pending');
    renderApp('/contract');
    const start = await screen.findByRole('region', { name: 'شروع پرونده' });
    expect(start).toHaveTextContent('پیش‌پرداخت را بپردازید تا پرونده‌تان شروع شود.');
    expect(start).toHaveTextContent('پرداخت نشده');
    expect(within(start).getByText('۱٬۲۰۰٬۰۰۰')).toBeInTheDocument();
    const current = within(start)
      .getAllByRole('listitem')
      .find((step) => step.getAttribute('aria-current') === 'step');
    expect(current).toHaveTextContent('پیش‌پرداخت');
    // One way on: how to pay is chosen on the payment page.
    const pay = within(start).getAllByRole('link', { name: 'پرداخت قسط اول' });
    expect(pay.length).toBeGreaterThan(0);
    for (const link of pay) expect(link).toHaveAttribute('href', '/payments/502');
    expect(within(start).queryByRole('link', { name: /رسید/ })).toBeNull();
    expect(start).toHaveTextContent(
      'روش پرداخت (آنلاین یا کارت‌به‌کارت) را در قدم بعد انتخاب می‌کنید.',
    );
    // The real instalments and details under it, not a locked preview.
    expect(installments().closest('[inert]')).toBeNull();
    expect(profile()).toBeInTheDocument();
  });

  it('before the case starts, shows agreeing and signing as steps of their own', async () => {
    loginAs(SARA);
    localStorage.setItem('scorize.mock.access', 'pending');
    server.use(
      http.get('/api/applicant/v1/contract/', async ({ request }) => {
        const answer = await getResponse(handlers, request);
        const data = (await answer?.json()) as object;
        // Paid already, but not yet agreed online nor signed at the office (they don't wait for each other).
        return HttpResponse.json({
          ...data,
          status: 'pending',
          steps: { agreed: false, signed: false, prepaid: true },
        });
      }),
    );
    renderApp('/contract');
    const start = await screen.findByRole('region', { name: 'شروع پرونده' });
    const steps = within(start).getAllByRole('listitem');
    expect(steps.map((step) => step.textContent)).toEqual([
      expect.stringContaining('تأیید متن قرارداد'),
      expect.stringContaining('امضا در دفتر'),
      expect.stringContaining('پیش‌پرداخت'),
      expect.stringContaining('تعیین سوپروایزر'),
      expect.stringContaining('شروع پرونده'),
    ]);
    expect(steps.find((step) => step.getAttribute('aria-current') === 'step')).toHaveTextContent(
      'تأیید متن قرارداد',
    );
  });

  it("shows a euro contract's prepayment in euros", async () => {
    loginAs(SARA);
    localStorage.setItem('scorize.mock.access', 'pending');
    server.use(
      http.get('/api/applicant/v1/access/', async ({ request }) => {
        const answer = await getResponse(handlers, request);
        const data = (await answer?.json()) as { prepayment: object };
        return HttpResponse.json({
          ...data,
          prepayment: { ...data.prepayment, amount: 3000, currency: 'EUR' },
        });
      }),
    );
    renderApp('/contract');
    const start = await screen.findByRole('region', { name: 'شروع پرونده' });
    expect(within(start).getByText('۳٬۰۰۰')).toBeInTheDocument();
    expect(within(start).getByText('یورو')).toBeInTheDocument();
    expect(within(start).queryByText('تومان')).toBeNull();
  });

  it('an offer on the table: fills her details in place, agrees, then asks a question (state 2, S62)', async () => {
    loginAs(MARYAM);
    const user = userEvent.setup();
    renderApp('/contract');
    const hero = await screen.findByRole('region', { name: 'قرارداد شما روی میز است' });
    expect(within(hero).getAllByText(/نسخه‌ی ۲/).length).toBeGreaterThan(0);
    expect(within(hero).getAllByText('۲ از ۴ امضا').length).toBeGreaterThan(0);
    expect(within(hero).getByText('۶۶٬۵۰۰٬۰۰۰')).toBeInTheDocument();
    expect(within(hero).getByRole('link', { name: 'دانلود PDF قرارداد' })).toHaveAttribute(
      'href',
      '/contract/print',
    );
    // The guest's pitch gives way to the offer.
    expect(screen.queryByRole('heading', { name: /فصل بعدی زندگی‌تان/ })).toBeNull();

    const mine = screen.getByRole('region', { name: 'آنچه برای شما نوشته شده' });
    expect(within(mine).getByText('تغییر کرده')).toBeInTheDocument();
    const whole = screen.getByRole('region', { name: 'متن کامل قرارداد' });
    expect(within(whole).getByText('۲ ماده')).toBeInTheDocument();

    // Her details are fields already filled; agreeing first points at what is missing.
    const details = screen.getByRole('region', { name: 'اطلاعات شما' });
    expect(within(details).getByLabelText('نام *')).toHaveValue('مریم');
    // While details are missing the main button submits them: it shows what is missing.
    const [submit] = screen.getAllByRole('button', { name: 'تکمیل اطلاعات' });
    if (!submit) throw new Error('No submit button');
    await user.click(submit);
    const father = within(details).getByLabelText('نام پدر *');
    expect(father).toHaveFocus();
    expect(within(details).getAllByText('این را پر کنید.')).toHaveLength(2);

    await user.type(father, 'رضا');
    await user.type(within(details).getByLabelText('کد ملی *'), '0012345678');
    await user.type(within(details).getByLabelText('آدرس'), 'تهران');
    // It saves itself; then the button agrees.
    expect(await within(details).findByText('ذخیره شد')).toBeInTheDocument();

    // Her email and mobile are her account's: shown, not editable.
    expect(within(details).getByText('ایمیل')).toBeInTheDocument();
    expect(within(details).queryByLabelText(/ایمیل/)).toBeNull();

    // The question form keeps the office's phone as a way out.
    const [ask] = screen.getAllByRole('button', { name: 'سؤال یا درخواست تغییر' });
    if (!ask) throw new Error('No ask button');
    await user.click(ask);
    const form = await screen.findByRole('dialog', { name: 'سؤالتان را بپرسید' });
    expect(within(form).getByText('۰۲۱-۹۱۰۱۸۴۵۷')).toBeInTheDocument();
    expect(within(form).getByText('داخلی ۲۱۴')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    const [open] = await screen.findAllByRole('button', { name: 'موافقم' });
    if (!open) throw new Error('No agree button');
    await user.click(open);
    expect(await toasts().findByText('موافقت شما ثبت شد.')).toBeInTheDocument();
    expect(
      await within(hero).findByRole('heading', { name: 'موافقت شما ثبت شد' }),
    ).toBeInTheDocument();
    // Agreed but not signed yet: her details stay open.
    expect(within(details).getByLabelText('نام پدر *')).toHaveValue('رضا');

    // A question after agreeing goes to her seller, and shows under her questions.
    const [again] = screen.getAllByRole('button', { name: 'سؤال یا درخواست تغییر' });
    if (!again) throw new Error('No ask button');
    await user.click(again);
    const question = await screen.findByRole('dialog', { name: 'سؤالتان را بپرسید' });
    await user.click(within(question).getByRole('button', { name: 'ارسال سؤال' }));
    expect(within(question).getByText('سؤالتان را بنویسید.')).toBeInTheDocument();
    await user.type(
      within(question).getByLabelText('سؤال یا درخواست شما'),
      'قسط دوم را می‌شود یک ماه عقب انداخت؟',
    );
    await user.click(within(question).getByRole('button', { name: 'ارسال سؤال' }));
    expect(
      await toasts().findByText('سؤالتان ارسال شد. جوابش همین‌جا می‌آید.'),
    ).toBeInTheDocument();
    const asked = await screen.findByRole('region', { name: 'سؤال‌های شما' });
    expect(within(asked).getByText('قسط دوم را می‌شود یک ماه عقب انداخت؟')).toBeInTheDocument();
  });

  it('an offer on the table: lists the instalments and signs with a texted code', async () => {
    loginAs(MARYAM);
    const user = userEvent.setup();
    renderApp('/contract');
    const plan = await screen.findByRole('region', { name: 'اقساط' });
    expect(
      within(plan).getByText('قرارداد فقط بعد از پرداخت قسط اول (پیش‌پرداخت) فعال می‌شود.'),
    ).toBeInTheDocument();
    const rows = within(plan).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('قسط اول · پیش‌پرداخت');
    expect(rows[0]).toHaveTextContent('۲۶٬۵۰۰٬۰۰۰ تومان');
    expect(rows[2]).toHaveTextContent('بعد از پذیرش');

    const signing = screen.getByRole('region', { name: 'امضای قرارداد' });
    // By post needs the address to post it to.
    await user.click(within(signing).getByRole('radio', { name: /امضای کاغذی با پست/ }));
    await user.click(within(signing).getByRole('button', { name: 'ثبت نشانی' }));
    expect(
      within(signing).getByText('نشانی را بنویسید تا قرارداد به آن پست شود.'),
    ).toBeInTheDocument();
    await user.type(within(signing).getByLabelText('نشانی پستی'), 'تهران، خیابان آزادی');
    await user.click(within(signing).getByRole('button', { name: 'ثبت نشانی' }));
    expect(await toasts().findByText('نشانی پستی ثبت شد.')).toBeInTheDocument();

    await user.click(within(signing).getByRole('radio', { name: /امضا با کد پیامکی/ }));
    expect(await toasts().findByText('امضا با کد پیامکی انتخاب شد.')).toBeInTheDocument();
    expect(
      await within(signing).findByText(
        'بعد از موافقت شما و تأیید نهایی قرارداد، کد امضا را از همین‌جا می‌گیرید.',
      ),
    ).toBeInTheDocument();

    // She fills her details and agrees; then the code signs it.
    const form = screen.getByRole('region', { name: 'اطلاعات شما' });
    await user.type(within(form).getByLabelText('نام پدر *'), 'رضا');
    await user.type(within(form).getByLabelText('کد ملی *'), '0012345678');
    expect(await within(form).findByText('ذخیره شد')).toBeInTheDocument();
    const [agree] = await screen.findAllByRole('button', { name: 'موافقم' });
    if (!agree) throw new Error('No agree button');
    await user.click(agree);
    expect(await toasts().findByText('موافقت شما ثبت شد.')).toBeInTheDocument();

    await user.click(await within(signing).findByRole('button', { name: 'امضا با کد' }));
    const dialog = await screen.findByRole('dialog', { name: 'امضای قرارداد با کد' });
    expect(within(dialog).getByLabelText('ایمیل برای دریافت قرارداد')).toHaveValue(
      'maryam@example.com',
    );
    await user.click(within(dialog).getByRole('button', { name: 'فرستادن کد به 0912•••4567' }));
    const code = await within(dialog).findByLabelText('کد فرستاده‌شده به 0912•••4567');
    await user.type(code, '111111');
    await user.click(within(dialog).getByRole('button', { name: 'امضای قرارداد' }));
    expect(await within(dialog).findByText('کد درست نیست.')).toBeInTheDocument();
    await user.clear(code);
    await user.type(code, '123456');
    await user.click(within(dialog).getByRole('button', { name: 'امضای قرارداد' }));
    expect(
      await toasts().findByText('قرارداد امضا شد. نسخه‌اش به ایمیل شما فرستاده می‌شود.'),
    ).toBeInTheDocument();
    expect(
      await within(signing).findByText('نسخه‌ی امضاشده به maryam@example.com فرستاده شد.'),
    ).toBeInTheDocument();
  });

  it('without a contract, explains the available services and how to start', async () => {
    loginAs(MARYAM);
    server.use(http.get('/api/applicant/v1/offer/', () => HttpResponse.json({ agreement: null })));
    renderApp('/contract');
    await screen.findByRole('heading', { name: /فصل بعدی زندگی‌تان/ });
    const services = screen.getByRole('region', { name: 'آنچه انجام می‌دهیم' });
    expect(within(services).getByText('تحصیل در ترکیه')).toBeInTheDocument();
    expect(within(services).getByText('تحصیل در کشورهای دیگر')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'مسیر تا رسیدن' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'پرسش‌ها' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'آپلود مدارک' })).toHaveAttribute('href', '/documents');
    expect(screen.getByRole('button', { name: 'درخواست تماس' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'این بخش قفل است' })).toBeNull();
  });
});
