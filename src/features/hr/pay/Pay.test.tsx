import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';

const AMIR = 6; // holds can_manage_support_staff (src/mocks/hr.ts)

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

/** The list item (a person's card or slip row) holding `name`'s link. */
/** From anywhere in the panel: «کارکنان» › «قاعده‌های حقوق و KPI» › «عددهای ماه». */
const openMonthValues = async (user: ReturnType<typeof userEvent.setup>) => {
  const [staffLink] = screen.getAllByRole('link', { name: 'کارکنان' });
  if (!staffLink) throw new Error('no staff nav link');
  await user.click(staffLink);
  await user.click(await screen.findByRole('button', { name: 'قاعده‌های حقوق و KPI' }));
  await user.click(await screen.findByRole('link', { name: 'عددهای ماه' }));
};

/** The staff list's pay columns, with the month's pay band above. */
const showPayColumns = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: /^حقوق و عملکرد/ }));
  await screen.findByRole('region', { name: 'ماه حقوق' });
};

const rowOf = async (name: string) => {
  const link = await screen.findByRole('link', { name: new RegExp(name) });
  const item = link.closest('li');
  if (!item) throw new Error(`no row for ${name}`);
  return within(item);
};

describe('HR pay and KPIs', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('sets a writer’s rate under pay and lists it under its kind', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/pay/writers');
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

  it('sends the old finance page of writers’ rates to HR’s', async () => {
    loginAs(AMIR);
    renderApp('/finance/settings/writers');
    expect(await screen.findByRole('region', { name: 'نرخ تازه' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'نویسنده‌ها' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('keeps the writers’ rates from someone without the pay key', async () => {
    loginAs(2);
    renderApp('/hr/pay/writers');
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'نرخ تازه' })).toBeNull();
  });

  it('enters KPI results one by one', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/pay/results');
    const ali = await rowOf('علی رضایی');
    await user.type(ali.getByLabelText('تماس موفق'), '300');
    await user.type(ali.getByLabelText('قرارداد'), '4');
    await user.click(screen.getByRole('button', { name: 'ذخیره' }));
    expect(await toasts().findByText('نتیجه‌ها ذخیره شد.')).toBeInTheDocument();
    // (100% × 3 + 50% × 1) / 4
    expect(await ali.findByText('امتیاز KPI ۸۷٫۵٪')).toBeInTheDocument();
  });

  it('adds a KPI to a position', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/pay/kpis');
    const sales = await screen.findByRole('region', { name: 'کارشناس فروش' });
    await user.click(within(sales).getByRole('button', { name: 'شاخص' }));
    const dialog = await screen.findByRole('dialog', { name: 'شاخص تازه' });
    await user.type(within(dialog).getByLabelText('نام شاخص'), 'رضایت مشتری');
    await user.type(within(dialog).getByLabelText('هدف'), '90');
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره' }));
    expect(await toasts().findByText('شاخص ذخیره شد.')).toBeInTheDocument();
    expect(await within(sales).findByText('رضایت مشتری')).toBeInTheDocument();
  });

  it('measures a KPI for everyone and changes a value only with a reason', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/pay/kpis');
    await user.click(await screen.findByRole('button', { name: 'شاخص تازه' }));
    const dialog = await screen.findByRole('dialog', { name: 'شاخص تازه' });
    await user.selectOptions(
      within(dialog).getByLabelText('چه چیزی اندازه گرفته شود'),
      'tasks.on_time_percent',
    );
    expect(within(dialog).getByLabelText('نام شاخص')).toHaveValue('درصد کارهای انجام‌شده سر وقت');
    await user.selectOptions(within(dialog).getByLabelText('برای چه کسی'), 'all');
    await user.type(within(dialog).getByLabelText('هدف'), '90');
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره' }));
    expect(await toasts().findByText('شاخص ذخیره شد.')).toBeInTheDocument();
    const everyone = await screen.findByRole('region', { name: 'همه‌ی کارکنان' });
    expect(within(everyone).getByText('آزمایشی')).toBeInTheDocument();

    // The month's values, from the staff page's «قاعده‌های حقوق و KPI»
    await openMonthValues(user);
    await user.click(await screen.findByRole('button', { name: 'اندازه‌گیری دوباره' }));
    expect(await toasts().findByText('عددهای خودکار دوباره اندازه گرفته شد.')).toBeInTheDocument();
    const ali = await rowOf('علی رضایی');
    const field = await ali.findByLabelText('درصد کارهای انجام‌شده سر وقت');
    expect(field).toHaveValue('80');
    await user.clear(field);
    await user.type(field, '85');
    expect(screen.getByRole('button', { name: 'ذخیره' })).toBeDisabled();
    await user.type(ali.getByLabelText('دلیل تغییر'), 'یک کار را مشتری لغو کرد');
    await user.click(screen.getByRole('button', { name: 'ذخیره' }));
    expect(await toasts().findByText('نتیجه‌ها ذخیره شد.')).toBeInTheDocument();
    expect(await ali.findByText('اصلاح‌شده')).toBeInTheDocument();
    expect(ali.getByText('دلیل اصلاح: یک کار را مشتری لغو کرد')).toBeInTheDocument();
  });

  it('adds a reward rule that shows on the slip', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/settings/rules');
    await user.click(await screen.findByRole('button', { name: 'قانون تازه' }));
    const dialog = await screen.findByRole('dialog', { name: 'قانون تازه' });
    await user.type(within(dialog).getByLabelText('نام قانون'), 'پاداش امتیاز');
    await user.type(within(dialog).getByLabelText('از'), '80');
    await user.type(within(dialog).getByLabelText('مبلغ'), '1000000');
    await user.click(within(dialog).getByRole('switch', { name: /روی فیش دیده می‌شود/ }));
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره' }));
    expect(await toasts().findByText('قانون ذخیره شد.')).toBeInTheDocument();
    const rewards = await screen.findByRole('region', { name: 'پاداش‌ها' });
    expect(within(rewards).getByText('پاداش امتیاز')).toBeInTheDocument();

    // The month's values, from the staff page's «قاعده‌های حقوق و KPI»
    await openMonthValues(user);
    const ali = await rowOf('علی رضایی');
    await user.type(ali.getByLabelText('تماس موفق'), '300');
    await user.type(ali.getByLabelText('قرارداد'), '8');
    await user.click(screen.getByRole('button', { name: 'ذخیره' }));
    expect(await toasts().findByText('نتیجه‌ها ذخیره شد.')).toBeInTheDocument();

    // This month on «کارکنان»'s pay columns (it opens on last month): its pay is worked out as a draft.
    const [staffLink] = screen.getAllByRole('link', { name: 'کارکنان' });
    if (!staffLink) throw new Error('no staff nav link');
    await user.click(staffLink);
    await showPayColumns(user);
    const hero = () => within(screen.getByRole('region', { name: 'ماه حقوق' }));
    const last = hero().getByRole('heading', { level: 2 }).textContent;
    await user.click(await screen.findByRole('button', { name: 'ماه بعد' }));
    await waitFor(() => {
      expect(hero().getByRole('heading', { level: 2 }).textContent).not.toBe(last);
    });
    await user.click(await screen.findByRole('button', { name: 'باز کردن علی رضایی' }));
    const slip = await screen.findByRole('dialog', { name: 'علی رضایی' });
    // At a glance: the rule, where it comes from and what it gave this month
    const glance = await within(slip).findByRole('region', { name: 'پاداش‌ها' });
    expect(within(glance).getByText('پاداش امتیاز')).toBeInTheDocument();
    await user.click(within(slip).getByRole('button', { name: /یک‌باره‌ها و فیش$/ }));
    expect(await within(slip).findByText('پاداش امتیاز (100)')).toBeInTheDocument();
    expect(within(slip).getByText('۱٬۰۰۰٬۰۰۰ تومان')).toBeInTheDocument();
  });

  it('closes the month, takes an objection on «من» and blocks the final pay until answered', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    const router = renderApp('/hr/settings/results');
    const ali = await rowOf('علی رضایی');
    await user.type(ali.getByLabelText('تماس موفق'), '150');
    await user.click(screen.getByRole('button', { name: 'ذخیره' }));
    expect(await toasts().findByText('نتیجه‌ها ذخیره شد.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'بستن ماه برای بررسی' }));
    const dialog = await screen.findByRole('dialog', { name: 'بستن ماه برای بررسی' });
    await user.click(within(dialog).getByRole('button', { name: 'بستن ماه برای بررسی' }));
    expect(
      await toasts().findByText('ماه بسته شد و همه می‌توانند عددهایشان را ببینند.'),
    ).toBeInTheDocument();

    // The person (the mocks show «من» as Ali) opens Pay tab and objects to a value.
    await user.click(screen.getByRole('button', { name: 'حساب کاربری' }));
    await user.click(await screen.findByRole('link', { name: 'حساب کاربری' }));
    await user.click(await screen.findByRole('link', { name: 'حقوق و محاسبه' }));
    await user.type(await screen.findByLabelText('رمز عبور'), 'password123');
    await user.click(screen.getByRole('button', { name: 'باز کردن' }));
    // The KPI's line in «امتیاز KPI» (its name is in the month's rules list too)
    const score = await screen.findByRole('region', { name: 'امتیاز KPI' });
    const calls = within(score).getByText('تماس موفق');
    const kpi = within(calls.closest('li') as HTMLElement);
    await user.click(kpi.getByRole('button', { name: 'به این عدد اعتراض دارم' }));
    await user.type(kpi.getByLabelText('چرا این عدد درست نیست؟'), 'دو روز مرخصی بودم');
    await user.click(kpi.getByRole('button', { name: 'فرستادن اعتراض' }));
    expect(await toasts().findByText('اعتراض شما فرستاده شد.')).toBeInTheDocument();
    expect(await kpi.findByText('منتظر جواب')).toBeInTheDocument();

    // HR answers it with a new value.
    await router.navigate('/hr/settings/results');
    const objections = await screen.findByRole('region', { name: /اعتراض‌ها/ });
    await user.type(within(objections).getByLabelText('جواب شما'), 'درست است');
    await user.type(within(objections).getByLabelText('عدد درست (اختیاری)'), '180');
    await user.click(within(objections).getByRole('button', { name: 'پذیرفتن' }));
    expect(await toasts().findByText('اعتراض پذیرفته شد.')).toBeInTheDocument();
    expect(await within(objections).findByText('پذیرفته شد')).toBeInTheDocument();
  });

  it('shows a seller their sales month and call ratings on «من»', async () => {
    const user = userEvent.setup();
    loginAs(3); // Nima, a seller (src/mocks/handlers.ts)
    const router = renderApp('/me');
    const tabs = await screen.findByRole('navigation', { name: 'بخش‌های من' });
    await user.click(within(tabs).getByRole('link', { name: 'عملکرد فروش' }));
    expect(await screen.findByRole('button', { name: 'باز کردن ماه من' })).toBeInTheDocument();
    expect(screen.getByLabelText('رمز عبور')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/me/sales');

    const monthTabs = screen.getByRole('navigation', { name: 'بخش‌های من' });
    await user.click(within(monthTabs).getByRole('link', { name: 'امتیاز تماس‌های من' }));
    expect(await screen.findByRole('heading', { name: 'امتیاز تماس‌های من' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/me/call-ratings');
  });

  it.each(['/me/sales', '/me/call-ratings'])(
    'sends a non-seller from %s back to their pay',
    async (path) => {
      loginAs(2); // Maryam: staff, not a seller
      renderApp(path);
      expect(await screen.findByRole('heading', { name: /^سلام/ })).toBeInTheDocument();
      const tabs = screen.getByRole('navigation', { name: 'بخش‌های من' });
      expect(within(tabs).queryByRole('link', { name: 'عملکرد فروش' })).not.toBeInTheDocument();
    },
  );

  it('opens «این ماه» without a password and the slip only with my password', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    const router = renderApp('/me');
    // Score, goals, each rule's amount and the estimate: no password
    expect(await screen.findByRole('heading', { name: /^سلام/ })).toBeInTheDocument();
    expect(screen.getByText('۸۸')).toBeInTheDocument();
    expect(
      screen.getByText(/با ۲ قرارداد دیگر در «قرارداد»، امتیازتان به ۱۰۰ می‌رسد/),
    ).toBeInTheDocument();
    const lines = screen.getByRole('region', { name: 'پاداش و کسر' });
    expect(within(lines).getByText('+۳٬۰۰۰٬۰۰۰')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'کارهای امروز' })).toBeInTheDocument();
    // The slip's amount only on «حقوق و محاسبه», with the password
    await user.click(screen.getByRole('link', { name: 'نمایش فیش' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/me/pay'));
    await user.type(await screen.findByLabelText('رمز عبور'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'باز کردن' }));
    expect(await screen.findByText('رمز عبور درست نیست.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('رمز عبور'));
    await user.type(screen.getByLabelText('رمز عبور'), 'password123');
    await user.click(screen.getByRole('button', { name: 'باز کردن' }));
    expect((await screen.findAllByText('تماس موفق')).length).toBeGreaterThan(0);
    expect(screen.getByRole('region', { name: 'عددی درست نیست؟' })).toBeInTheDocument();
    // Another tab and back: the password typed once is not asked again
    await user.click(screen.getByRole('link', { name: 'کار و حضور' }));
    expect(await screen.findByRole('region', { name: 'گزارش فروش' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'حقوق و محاسبه' }));
    expect(await screen.findByRole('region', { name: 'امتیاز KPI' })).toBeInTheDocument();
    expect(screen.queryByLabelText('رمز عبور')).not.toBeInTheDocument();
  });

  it('shows my month of attendance as a calendar on «کار و حضور»', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/me/work');
    expect(await screen.findByText('هدف ۴۰ ساعت')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ماهانه' }));
    expect(await screen.findByText('از ۲۸ کار')).toBeInTheDocument();
    expect(screen.getByText('۳ کار با تأخیر')).toBeInTheDocument();
    expect(screen.getByText('هدف ۱۰۴ ساعت')).toBeInTheDocument();
    const days = screen.getByRole('list', { name: 'حضور روزها' });
    expect(within(days).getAllByLabelText(/: با تأخیر/).length).toBe(1);
    expect(within(days).getAllByLabelText(/: غیبت$/).length).toBe(1);
    expect(screen.getByRole('region', { name: 'کارهای من' })).toBeInTheDocument();
  });

  it('shows my details with the IBAN masked, takes a missing document and a correction request', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/me/info');
    const details = await screen.findByRole('region', { name: 'کار' });
    expect(within(details).getByText('IR•• •••• •••• ۴۸۲۱')).toBeInTheDocument();
    expect(within(details).getByText('زهرا کریمی · مادر')).toBeInTheDocument();
    const contacts = screen.getByRole('region', { name: 'راه‌های تماس داخلی' });
    expect(within(contacts).getByText('maryam@in.scorize.com')).toBeInTheDocument();
    // A missing kept document, uploaded by me
    const documents = screen.getByRole('region', { name: 'مدارک من' });
    const input = documents.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('no file input');
    await user.click(within(documents).getByRole('button', { name: 'بارگذاری مدرک تحصیلی' }));
    await user.upload(input, new File(['%PDF-1.4'], 'degree.pdf', { type: 'application/pdf' }));
    expect(
      await within(documents).findByRole('link', { name: 'دیدن مدرک تحصیلی' }),
    ).toBeInTheDocument();
    // The rest goes to HR as one request
    await user.click(
      within(details).getByRole('button', { name: 'درخواست اصلاح به منابع انسانی' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'درخواست اصلاح به منابع انسانی' });
    await user.type(
      within(dialog).getByLabelText('چه چیزی باید اصلاح شود؟'),
      'تاریخ تولدم اشتباه است',
    );
    await user.click(within(dialog).getByRole('button', { name: 'فرستادن' }));
    expect(await toasts().findByText('درخواست به منابع انسانی رسید')).toBeInTheDocument();
    expect(
      await within(details).findByText('درخواست اصلاحتان پیش منابع انسانی است.'),
    ).toBeInTheDocument();
  });

  it('shows my notifications by day, their unread count on the tab, and the look and sign-out', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/me/settings');
    const tabs = await screen.findByRole('navigation', { name: 'بخش‌های من' });
    expect(
      await within(tabs).findByRole('link', { name: /اعلان‌ها و تنظیمات\s*۱/ }),
    ).toBeInTheDocument();
    const list = await screen.findByRole('region', { name: 'قبل‌تر' });
    expect(within(list).getByText('خوش آمدید')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'تیره' }));
    expect(screen.getByRole('radio', { name: 'تیره' })).toBeChecked();
    expect(screen.getByRole('link', { name: 'ورود و رمز عبور' })).toHaveAttribute(
      'href',
      '/account#account-login',
    );
    expect(screen.getByRole('button', { name: 'خروج از حساب' })).toBeInTheDocument();
  });

  it('sends a non-staff account from «من» to the account page', async () => {
    loginAs(1);
    const router = renderApp('/me/pay');
    await waitFor(() => expect(router.state.location.pathname).toBe('/account'));
  });

  it("sets a group's score plan with − and +, and sees last month's effect", async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/hr/pay/plans');
    // The groups are a view of the staff page; a group's «ویرایش» opens its editor
    await user.click(await screen.findByRole('button', { name: /^کارشناس فروش/ }));
    expect(
      await screen.findByRole('heading', { name: 'کارشناس فروش', level: 2 }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'ویرایش' }));
    expect(
      await screen.findByRole('heading', { name: 'قاعده‌ی کارشناس فروش' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'بیشتر کردن هدف تماس موفق' }));
    expect(screen.getByLabelText('هدف تماس موفق')).toHaveValue('۳۵۰');
    const importance = screen.getByRole('group', { name: 'اهمیت قرارداد' });
    await user.click(within(importance).getByRole('button', { name: 'زیاد' }));
    expect(within(importance).getByRole('button', { name: 'زیاد' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'بیشتر کردن درصد پاداش' }));
    await user.click(screen.getByRole('switch', { name: /پورسانت فروش/ }));
    await user.click(screen.getByRole('switch', { name: /پاداش تیمی/ }));
    expect(screen.getByRole('button', { name: 'بیشتر کردن حد پاداش تیمی' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی قاعده' }));
    expect(await toasts().findByText('قاعده ذخیره شد.')).toBeInTheDocument();
    const preview = screen.getByRole('complementary', { name: 'اگر این قاعده ماه پیش بود' });
    expect(await within(preview).findByText('علی رضایی')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'همه‌ی قاعده‌ها' }));
    // Back on the same group, with its commission and team bonus
    expect(await screen.findByText(/پورسانت · پاداش تیمی/)).toBeInTheDocument();
    const monthly = screen.getByRole('region', { name: 'پاداش و جریمه‌ی ماهانه' });
    expect(within(monthly).getByText('پورسانت فروش')).toBeInTheDocument();
    expect(within(monthly).getByText('پاداش تیمی')).toBeInTheDocument();
  });

  it('checks last month, shows it to staff, adds overtime, pays it and corrects it next month', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    const router = renderApp('/hr/pay');
    // The month's pay lives on the staff list's pay columns now
    await showPayColumns(user);
    expect(router.state.location.search).toBe('?cols=pay');
    expect(screen.getByRole('button', { name: 'نشان دادن به کارکنان' })).toBeDisabled();
    // Each value nobody entered is a row of «نیاز به توجه»: «وارد کردن» opens that person's month
    const enter = () => {
      const attention = screen.queryByRole('region', { name: 'نیاز به توجه' });
      return attention ? within(attention).queryAllByRole('button', { name: 'وارد کردن' }) : [];
    };
    expect(enter().length).toBeGreaterThan(0);
    for (let round = 0; round < 10 && enter().length > 0; round++) {
      const [first] = enter();
      if (!first) break;
      await user.click(first);
      const sheet = await screen.findByRole('dialog');
      const goal = (await within(sheet).findAllByRole('listitem')).find(
        (item) =>
          item.textContent.includes('هنوز عددی نیست') &&
          within(item).queryByRole('button', { name: 'اصلاح عدد' }),
      );
      if (!goal) throw new Error('no goal without a value');
      await user.click(within(goal).getByRole('button', { name: 'اصلاح عدد' }));
      await user.type(within(goal).getByLabelText('عدد درست'), '5');
      await user.click(within(goal).getByRole('button', { name: 'ذخیره' }));
      expect(await toasts().findByText('نتیجه‌ها ذخیره شد.')).toBeInTheDocument();
      await user.click(within(sheet).getByRole('button', { name: 'بستن' }));
    }
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'نشان دادن به کارکنان' })).toBeEnabled();
    });
    await user.click(screen.getByRole('button', { name: 'نشان دادن به کارکنان' }));
    // A second click: every slip becomes visible to its person
    const confirm = screen.getByRole('group', { name: /به خودشان نشان داده می‌شود/ });
    await user.click(within(confirm).getByRole('button', { name: 'نشان دادن به کارکنان' }));
    expect(await toasts().findByText('ماه به کارکنان نشان داده شد.')).toBeInTheDocument();
    expect(await screen.findByText(/نفر فیششان را دیده‌اند/)).toBeInTheDocument();

    // A line added by hand to Ali's slip
    await user.click(screen.getByRole('button', { name: 'باز کردن علی رضایی' }));
    const slip = await screen.findByRole('dialog', { name: 'علی رضایی' });
    await user.click(within(slip).getByRole('button', { name: /یک‌باره‌ها و فیش$/ }));
    await user.click(await within(slip).findByRole('button', { name: 'افزودن سطر' }));
    await user.type(within(slip).getByLabelText('مبلغ (تومان)'), '1000000');
    await user.type(within(slip).getByLabelText('توضیح'), '۱۲ ساعت');
    await user.click(within(slip).getByRole('button', { name: 'افزودن به فیش' }));
    expect(await toasts().findByText('سطر به فیش اضافه شد.')).toBeInTheDocument();
    expect(await within(slip).findByText('اضافه‌کار (۱۲ ساعت)')).toBeInTheDocument();
    await user.click(within(slip).getByRole('button', { name: 'بستن' }));

    await user.click(screen.getByRole('button', { name: 'نهایی و پرداخت' }));
    await user.click(await screen.findByRole('button', { name: 'بله، نهایی کن' }));
    expect(await toasts().findByText('حقوق این ماه نهایی شد.')).toBeInTheDocument();
    expect(await screen.findByText('پرداخت‌شده')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'فایل حسابداری' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/api\/hr\/v1\/payroll\/\d+\/export\/$/),
    );

    // A paid month is corrected on next month's slip
    await user.click(screen.getByRole('button', { name: 'باز کردن علی رضایی' }));
    const paid = await screen.findByRole('dialog', { name: 'علی رضایی' });
    await user.click(within(paid).getByRole('button', { name: /یک‌باره‌ها و فیش$/ }));
    await user.click(await within(paid).findByRole('button', { name: 'اصلاح در ماه بعد' }));
    expect(within(paid).queryByRole('button', { name: 'افزودن سطر' })).not.toBeInTheDocument();
    await user.type(within(paid).getByLabelText('مبلغ (تومان)'), '200000');
    await user.type(within(paid).getByLabelText('توضیح'), 'اضافه‌کار جامانده');
    await user.click(within(paid).getByRole('button', { name: 'ثبت اصلاح' }));
    expect(await toasts().findByText('اصلاح به فیش ماه بعد اضافه شد.')).toBeInTheDocument();
  });
});
