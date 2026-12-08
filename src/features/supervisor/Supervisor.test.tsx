import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { clearCaseChats } from '@/lib/supervisor/caseChats';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';

const MARYAM = 2; // supervisor (src/mocks/supervisor.ts)
const SARA_CASE = '/supervisor/files/1240';
// Her customer page in the executive panel (the mock serves a case's customer under the case's id).
const SARA = '/executive/customers/1240';

describe('case pages in the executive panel', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    clearCaseChats();
    await i18n.changeLanguage('fa');
    localStorage.setItem('scorize.mock.session', String(MARYAM));
  });

  it('reports tab: the shared notebook, with the old supervisor note moved in', async () => {
    const user = userEvent.setup();
    renderApp(`${SARA}/reports`);
    const notes = await screen.findByRole('region', { name: 'یادداشت‌ها' });
    expect(await within(notes).findByText(/ترجیح متقاضی ایتالیاست/)).toBeInTheDocument();
    expect(within(notes).getByText('یادداشت قدیمی سوپروایزر')).toBeInTheDocument();
    await user.type(
      within(notes).getByLabelText(/^یادداشت درباره‌ی/),
      'مدرک زبان تا آخر ماه می‌رسد',
    );
    await user.click(within(notes).getByRole('button', { name: 'ثبت' }));
    expect(await screen.findByText('یادداشت ذخیره شد.')).toBeInTheDocument();
    expect(await within(notes).findByText('مدرک زبان تا آخر ماه می‌رسد')).toBeInTheDocument();
  });

  it('shows why the email bot is stuck, with a link to fix it', async () => {
    renderApp('/executive/customers/1227/desk');
    expect(
      await screen.findByText('ربات نمی‌تواند برای این متقاضی ایمیل بفرستد'),
    ).toBeInTheDocument();
    expect(screen.getByText(/۳ متن ایمیل ثبت شده؛ دست‌کم ۵ متن لازم است/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'افزودن متن ایمیل' })).toHaveAttribute(
      'href',
      '/supervisor/files/1227/applications',
    );
  });

  it('documents: accepts an upload, and sends one back only with a reason', async () => {
    const user = userEvent.setup();
    renderApp(`${SARA}/documents`);
    const card = await screen.findByRole('region', { name: 'مدارک خواسته‌شده' });
    expect(within(card).getByRole('link', { name: 'دانلود همه (زیپ)' })).toHaveAttribute(
      'href',
      '/api/supervisor/v1/cases/1240/documents/zip/',
    );
    await user.click(within(card).getByRole('button', { name: 'تأیید توصیه‌نامه‌ی دوم' }));
    await waitFor(() => {
      expect(within(card).queryByRole('button', { name: 'تأیید توصیه‌نامه‌ی دوم' })).toBeNull();
    });

    // Another case: the language certificate waits for review.
    cleanup();
    renderApp('/executive/customers/1238/documents');
    const docs = await screen.findByRole('region', { name: 'مدارک خواسته‌شده' });
    await user.click(within(docs).getByRole('button', { name: 'برگرداندن مدرک زبان (IELTS)' }));
    const send = within(docs).getByRole('button', { name: 'برگرداندن مدرک' });
    expect(send).toBeDisabled();
    await user.type(within(docs).getByLabelText('چرا برمی‌گردد؟'), 'مهر دانشگاه ندارد');
    await user.click(send);
    expect(await within(docs).findByText('برگشت داده شد: مهر دانشگاه ندارد')).toBeInTheDocument();
  });

  it('documents: asks the applicant for another document', async () => {
    const user = userEvent.setup();
    renderApp(`${SARA}/documents`);
    const card = await screen.findByRole('region', { name: 'مدارک خواسته‌شده' });
    await user.click(within(card).getByRole('button', { name: 'درخواست مدرک' }));
    const dialog = await screen.findByRole('dialog', { name: 'درخواست مدرک' });
    await user.type(within(dialog).getByLabelText('نام مدرک'), 'گواهی رتبه');
    await user.click(within(dialog).getByRole('button', { name: 'ارسال درخواست' }));
    expect(await within(card).findByText('گواهی رتبه')).toBeInTheDocument();
  });

  it('documents: offers the names asked for before while typing a request', async () => {
    const user = userEvent.setup();
    renderApp(`${SARA}/documents`);
    const card = await screen.findByRole('region', { name: 'مدارک خواسته‌شده' });
    await user.click(within(card).getByRole('button', { name: 'درخواست مدرک' }));
    const dialog = await screen.findByRole('dialog', { name: 'درخواست مدرک' });
    await user.click(within(dialog).getByLabelText('نام مدرک'));
    await user.click(await within(dialog).findByRole('option', { name: 'Passport' }));
    expect(within(dialog).getByLabelText('نام مدرک')).toHaveValue('Passport');
  });

  it('applications: edits one in the side panel, adds and deletes', async () => {
    const user = userEvent.setup();
    renderApp(`${SARA}/desk/applications`);
    expect(await screen.findByText('ربات ایمیل فعال است')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'ویرایش اپلای University of Toronto' }));
    let dialog = await screen.findByRole('dialog', { name: 'ویرایش اپلای' });
    await user.selectOptions(within(dialog).getByLabelText('وضعیت پرداخت فی'), 'پرداخت شده');
    await user.selectOptions(within(dialog).getByLabelText('نتیجه'), 'ارسال شده، منتظر نتیجه');
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره‌ی تغییرات' }));
    const row = (await screen.findByText('University of Toronto')).closest('tr') as HTMLElement;
    expect(await within(row).findByText('ارسال شده، منتظر نتیجه')).toBeInTheDocument();
    expect(within(row).getByText('پرداخت شده')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'افزودن اپلای' }));
    dialog = await screen.findByRole('dialog', { name: 'افزودن اپلای' });
    await user.type(within(dialog).getByLabelText('دانشگاه'), 'University of Alberta');
    await user.type(within(dialog).getByLabelText('رشته'), 'MSc Computing Science');
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره‌ی تغییرات' }));
    expect(await screen.findByText('University of Alberta')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'ویرایش اپلای KIT' }));
    dialog = await screen.findByRole('dialog', { name: 'ویرایش اپلای' });
    await user.click(within(dialog).getByRole('button', { name: 'حذف اپلای' }));
    const confirm = within(dialog).getByRole('group', { name: 'اپلای KIT حذف شود؟' });
    await user.click(within(confirm).getByRole('button', { name: 'حذف اپلای' }));
    await screen.findByRole('button', { name: 'افزودن اپلای' });
    await waitFor(() => {
      expect(screen.queryByText('KIT')).toBeNull();
    });
  });

  it('applications: the bot stops, and cannot start while it has problems', async () => {
    const user = userEvent.setup();
    renderApp(`${SARA}/desk/applications`);
    await user.click(await screen.findByRole('button', { name: 'توقف ربات' }));
    expect(await screen.findByText('ربات ایمیل متوقف است')).toBeInTheDocument();

    cleanup();
    renderApp('/executive/customers/1227/desk/applications');
    expect(await screen.findByRole('button', { name: 'راه‌اندازی ربات' })).toBeDisabled();
  });

  it('applications: professor emails and login details', async () => {
    const user = userEvent.setup();
    renderApp(`${SARA}/desk/applications`);
    await user.click(await screen.findByRole('button', { name: /ایمیل به استادها/ }));
    const emails = await screen.findByRole('region', { name: 'ایمیل به استادها' });
    expect(await within(emails).findByText('Prof. Anna Keller')).toBeInTheDocument();
    expect(within(emails).getByText(/صفحه‌ی ۱ از ۳۰/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'اطلاعات ورود' }));
    const logins = screen.getByRole('region', { name: 'اطلاعات ورود' });
    expect(within(logins).getByText('sara.m.apply@gmail.com')).toBeInTheDocument();
    expect(within(logins).queryByText('Sc0rize-1240!')).toBeNull();
    await user.click(within(logins).getByRole('button', { name: 'نمایش رمز عبور' }));
    expect(within(logins).getByText('Sc0rize-1240!')).toBeInTheDocument();
  });

  it('applications: one uni-assist login, copied to the German applications ticked for it', async () => {
    const user = userEvent.setup();
    renderApp(`${SARA}/desk/applications`);
    await user.click(await screen.findByRole('button', { name: 'اطلاعات ورود' }));
    const card = await screen.findByRole('region', { name: 'حساب یونی‌اسیست' });
    await user.click(within(card).getByRole('button', { name: 'ثبت حساب' }));
    let dialog = await screen.findByRole('dialog', { name: 'حساب یونی‌اسیست' });
    await user.type(within(dialog).getByLabelText('نام کاربری'), 'sara@uni-assist.de');
    await user.type(within(dialog).getByLabelText('رمز عبور'), 'Ua-1240');
    await user.type(within(dialog).getByLabelText('لینک اپلای'), 'https://my.uni-assist.de/');
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره‌ی حساب' }));
    expect(await within(card).findByText('sara@uni-assist.de')).toBeInTheDocument();

    // Only an application in Germany has the switch.
    await user.click(screen.getByRole('button', { name: /اپلای‌ها/ }));
    await user.click(
      await screen.findByRole('button', { name: 'ویرایش اپلای University of Toronto' }),
    );
    dialog = await screen.findByRole('dialog', { name: 'ویرایش اپلای' });
    expect(within(dialog).queryByRole('switch', { name: /از طریق یونی‌اسیست/ })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'انصراف' }));

    // The mock gives the contract's countries in turn: RWTH Aachen's is Germany.
    await user.click(screen.getByRole('button', { name: 'ویرایش اپلای RWTH Aachen' }));
    dialog = await screen.findByRole('dialog', { name: 'ویرایش اپلای' });
    await user.click(within(dialog).getByRole('switch', { name: /از طریق یونی‌اسیست/ }));
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره‌ی تغییرات' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await user.click(screen.getByRole('button', { name: 'اطلاعات ورود' }));
    expect(await screen.findByText('روی ۱ اپلای')).toBeInTheDocument();
  });

  it("tickets: a case's old tickets address opens its chat over the case file", async () => {
    renderApp(`${SARA_CASE}/tickets`);
    expect(await screen.findByRole('dialog', { name: 'سارا محمدی' })).toBeInTheDocument();
  });

  it('chat: each service has its own tab and says who answers it; a reply lands in its thread only', async () => {
    const user = userEvent.setup();
    const posted: string[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST' && request.url.includes('/messages/'))
        posted.push(new URL(request.url).pathname);
    });
    renderApp(`${SARA_CASE}/tickets`);
    const dock = await screen.findByRole('dialog', { name: 'سارا محمدی' });
    // The general thread, then one per service: one kind in two countries, two with one owner,
    // and the visa nobody owns yet.
    await within(dock).findByRole('button', { name: 'عمومی' });
    const names = within(dock)
      .getAllByRole('button')
      .filter((button) => button.hasAttribute('aria-pressed'))
      .map((button) => button.textContent);
    expect(names).toEqual([
      'عمومی',
      'پذیرش · کانادا',
      'پذیرش · آلمان',
      'ویزا · کانادا',
      'ویزا · آلمان',
    ]);
    expect(within(dock).getByText('سوپروایزرهای پرونده')).toBeInTheDocument();

    await user.click(within(dock).getByRole('button', { name: 'پذیرش · آلمان' }));
    expect(await within(dock).findByText('مریم کاظمی')).toBeInTheDocument();
    await user.click(within(dock).getByRole('button', { name: 'ویزا · کانادا' }));
    expect(await within(dock).findByText('بدون مسئول')).toBeInTheDocument();

    await user.type(within(dock).getByRole('textbox', { name: 'متن پیام' }), 'مدارک ویزا رسید');
    await user.click(within(dock).getByRole('button', { name: 'ارسال' }));
    expect(await within(dock).findByText('مدارک ویزا رسید')).toBeInTheDocument();
    expect(posted).toEqual(['/api/supervisor/v1/cases/1240/tickets/service/124050/messages/']);
    server.events.removeAllListeners();

    await user.click(within(dock).getByRole('button', { name: 'عمومی' }));
    await waitFor(() => {
      expect(within(dock).queryByText('مدارک ویزا رسید')).toBeNull();
    });
  });

  it("tasks: the shared tasks page with the supervisor's follow-ups", async () => {
    renderApp('/supervisor/tasks');
    expect(
      await screen.findByText('فی Stanford را پرداخت کن؛ ددلاین ۵ روز دیگر است'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /مهسا جعفری/ })[0]).toHaveAttribute(
      'href',
      '/executive/customers/1215',
    );
  });
});

describe('old supervisor panel addresses', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    clearCaseChats();
    await i18n.changeLanguage('fa');
    localStorage.setItem('scorize.mock.session', String(MARYAM));
  });

  it.each([
    ['', 'desk'],
    ['/documents', 'documents'],
    ['/activity', 'reports'],
    ['/applications', 'desk/applications'],
    ['/services/124001', 'desk/124001'],
  ])('opens %s of a case file on the customer page', async (tab, target) => {
    const router = renderApp(`${SARA_CASE}${tab}`);
    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(
        new RegExp(`^/executive/customers/51240/${target.split('/')[0] ?? ''}`),
      );
    });
    if (target.includes('/')) expect(router.state.location.pathname).toContain(target);
  });

  it.each([
    ['/supervisor', '/executive/customers'],
    ['/supervisor/today', '/executive/customers'],
    ['/supervisor/files?stage=applying', '/executive/customers'],
    ['/supervisor/reports', '/executive/reports'],
    ['/supervisor/manager/team', '/executive/manager/team'],
    ['/supervisor/somewhere', '/executive'],
  ])('opens %s in the executive panel', async (from, to) => {
    const router = renderApp(from);
    await waitFor(() => expect(router.state.location.pathname).not.toMatch(/^\/supervisor/));
    expect(router.state.location.pathname.startsWith(to)).toBe(true);
  });
});
