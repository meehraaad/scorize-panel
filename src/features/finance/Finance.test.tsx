import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';
import { buildParts, missingRoles, rolesFromParts, type Role } from './smsParts';
import type { SmsToken } from './api';

const AMIR = 6; // superuser: every finance key (src/mocks/finance.ts)
const FATEMEH = 8; // reviews receipts and reads the received list
const NIMA = 3; // seller: no finance key

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('finance panel', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('keeps people without a finance key out', async () => {
    loginAs(NIMA);
    renderApp('/finance');
    await waitFor(() => {
      expect(window.location.pathname).not.toMatch(/^\/finance/);
    });
  });

  it('sends a reviewer without the accounts key to the first page they may open', async () => {
    loginAs(FATEMEH);
    renderApp('/finance/accounts');
    expect(
      await screen.findByRole('heading', { name: 'بررسی رسیدها', level: 1 }),
    ).toBeInTheDocument();
    // The menu shows only what her keys open.
    expect(screen.queryByRole('link', { name: 'حساب‌ها' })).toBeNull();
  });

  it('confirms a receipt with its matching deposit', async () => {
    const user = userEvent.setup();
    loginAs(AMIR); // holds the Mellat account the money went to
    renderApp('/finance');
    // Phones (the tests' width) open a receipt in a sheet.
    await user.click(await screen.findByRole('button', { name: 'سارا محمدی' }));
    const sheet = await screen.findByRole('dialog', { name: 'سارا محمدی' });
    // The sheet's title names the customer: the detail doesn't repeat it.
    expect(within(sheet).getAllByText('سارا محمدی')).toHaveLength(1);
    expect(within(sheet).getByText('یک واریز منطبق پیدا شد')).toBeInTheDocument();
    expect(within(sheet).getByText(/مشاورهٔ یک‌ساعتهٔ آلمان · فاکتور/)).toBeInTheDocument();
    expect(within(sheet).getByText(/فروشنده: نیما رستمی/)).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'تأیید و فعال کردن خرید' }));
    expect(await toasts().findByText('تأیید شد و خرید فعال شد.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'سارا محمدی' })).toBeNull();
    });
  });

  it('compares a receipt with its deposit even when the deposit is not on the list page', async () => {
    // The deposits tab's first page doesn't have it (older, or past page 1): the row carries it.
    server.use(
      http.get('/api/finance/v1/deposits/', () =>
        HttpResponse.json({ count: 0, page_size: 30, results: [] }),
      ),
    );
    loginAs(AMIR);
    renderApp('/finance?open=48217');
    const sheet = await screen.findByRole('dialog', { name: 'سارا محمدی' });
    const compare = within(sheet).getByRole('table', { name: 'مقایسه با پیام بانک' });
    expect(within(compare).queryByText('نیامده')).toBeNull();
    expect(within(sheet).getByRole('button', { name: 'تأیید و فعال کردن خرید' })).toBeEnabled();
  });

  it('shows another holder’s receipt read only, naming who decides', async () => {
    loginAs(FATEMEH); // holds the Saman account; this money went to Amir's Mellat account
    renderApp('/finance?open=48220');
    const sheet = await screen.findByRole('dialog', { name: 'نگار صادقی' });
    expect(within(sheet).getByText('۲ واریز با همین مبلغ')).toBeInTheDocument();
    expect(
      within(sheet).getByText(
        'فقط امیر عابدی، دارندهٔ حسابی که پول به آن رفته، تأیید یا رد می‌کند.',
      ),
    ).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'انتخاب واریز و تأیید' })).toBeDisabled();
    expect(within(sheet).getByRole('button', { name: 'رد با دلیل' })).toBeDisabled();
  });

  it('confirms with the deposit the reviewer picks when two have the same amount', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance?open=48220');
    const sheet = await screen.findByRole('dialog', { name: 'نگار صادقی' });
    const confirm = within(sheet).getByRole('button', { name: 'انتخاب واریز و تأیید' });
    expect(confirm).toBeDisabled();
    const picks = within(sheet).getByRole('group', { name: 'کدام واریز مال این فاکتور است' });
    await user.click(within(picks).getAllByRole('radio')[1] as HTMLElement);
    await user.click(confirm);
    expect(await toasts().findByText('تأیید شد و خرید فعال شد.')).toBeInTheDocument();
  });

  it('narrows the queue to my accounts and to one account', async () => {
    const user = userEvent.setup();
    loginAs(FATEMEH);
    renderApp('/finance');
    expect(await screen.findByRole('button', { name: 'سارا محمدی' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'حساب‌های من (۱)' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'سارا محمدی' })).toBeNull();
    });
    expect(screen.getByRole('button', { name: 'امیر رستمی' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'همه' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'حساب' }), '1');
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'امیر رستمی' })).toBeNull();
    });
    expect(screen.getByRole('button', { name: 'سارا محمدی' })).toBeInTheDocument();
  });

  it('lists the expenses’ invoice files read only, for those with an expense key', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance?tab=expenses');
    await user.click(await screen.findByRole('button', { name: 'اجارهٔ آذر دفتر' }));
    const sheet = await screen.findByRole('dialog', { name: 'اجارهٔ آذر دفتر' });
    expect(within(sheet).getByRole('link', { name: 'باز کردن فاکتور' })).toHaveAttribute(
      'href',
      '/media/receipt-files/rent-azar.pdf',
    );
    // No file, no row.
    expect(screen.queryByRole('button', { name: 'خرید پذیرایی جلسه' })).toBeNull();
  });

  it('hides the expense invoices from a reviewer with no expense key', async () => {
    loginAs(FATEMEH);
    renderApp('/finance?tab=expenses');
    expect(await screen.findByRole('button', { name: 'سارا محمدی' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /فاکتورهای هزینه/ })).toBeNull();
  });

  it('declines a receipt only with a reason', async () => {
    const user = userEvent.setup();
    loginAs(FATEMEH);
    renderApp('/finance?open=48209');
    const sheet = await screen.findByRole('dialog', { name: 'امیر رستمی' });
    expect(within(sheet).getByText('هنوز پیام بانکی نیامده')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'رد با دلیل' }));
    // A window of its own: the receipt under it doesn't move.
    const ask = await screen.findByRole('dialog', { name: 'رد رسید امیر رستمی' });
    await user.click(within(ask).getByRole('button', { name: 'رد رسید' }));
    expect(within(ask).getByText('دلیل را بنویسید.')).toBeInTheDocument();
    await user.click(within(ask).getByRole('button', { name: 'رسید خوانا نیست.' }));
    expect(within(ask).getByLabelText('دلیل')).toHaveValue('رسید خوانا نیست.');
    await user.click(within(ask).getByRole('button', { name: 'رد رسید' }));
    expect(await toasts().findByText('رسید رد شد و به مشتری خبر داده شد.')).toBeInTheDocument();
  });

  it('puts a deposit aside only with a reason, in a window of its own', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance?tab=deposits&open=904');
    const sheet = await screen.findByRole('dialog', { name: 'واریز ۹۰۴' });
    await user.click(within(sheet).getByRole('button', { name: 'کنار گذاشتن' }));
    const ask = await screen.findByRole('dialog', { name: 'کنار گذاشتن واریز' });
    await user.click(within(ask).getByRole('button', { name: 'کنار گذاشتن' }));
    expect(within(ask).getByText('دلیل را بنویسید.')).toBeInTheDocument();
    await user.type(within(ask).getByLabelText('دلیل'), 'واریز شخصی است');
    await user.click(within(ask).getByRole('button', { name: 'کنار گذاشتن' }));
    expect(await toasts().findByText(/کنار گذاشته شد/)).toBeInTheDocument();
  });

  it('leaves another holder’s deposit read only, naming who decides', async () => {
    loginAs(FATEMEH);
    renderApp('/finance?tab=deposits&open=901');
    const sheet = await screen.findByRole('dialog', { name: 'واریز ۹۰۱' });
    expect(
      within(sheet).getByText(
        'فقط امیر عابدی، دارندهٔ حسابی که پول به آن رفته، تأیید یا رد می‌کند.',
      ),
    ).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'کنار گذاشتن' })).toBeDisabled();
    expect(within(sheet).getByRole('button', { name: 'وصل و تأیید' })).toBeDisabled();
  });

  it('links a bank deposit to the invoice it proves', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance?tab=deposits&open=901');
    const sheet = await screen.findByRole('dialog', { name: 'واریز ۹۰۱' });
    expect(within(sheet).getByText('سارا محمدی')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'وصل و تأیید' }));
    expect(await toasts().findByText('واریز به فاکتور وصل و پرداخت تأیید شد.')).toBeInTheDocument();
  });

  it('sums the received money per currency and filters by one', async () => {
    const user = userEvent.setup();
    loginAs(FATEMEH);
    renderApp('/finance/received');
    const totals = await screen.findByRole('group', { name: 'جمع هر ارز' });
    const toman = within(totals).getByRole('button', { name: /تومان/ });
    expect(within(toman).getByText('۵٬۴۹۰٬۰۰۰ تومان')).toBeInTheDocument();
    expect(within(totals).getAllByRole('button')).toHaveLength(2);
    expect(screen.getByText('حسین کریمی')).toBeInTheDocument();
    expect(screen.getByText('کد پیگیری ۸۳۲۱۹۴۰')).toBeInTheDocument();
    expect(screen.getByText('پرونده‌ی ۲۱۴۳')).toBeInTheDocument();
    await user.click(toman);
    await waitFor(() => {
      expect(screen.queryByText('پرونده‌ی ۲۱۴۳')).toBeNull();
    });
    expect(screen.getByRole('button', { name: /تومان/, pressed: true })).toBeInTheDocument();
  });

  it('opens a received payment from its row', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/received');
    await user.click(await screen.findByRole('button', { name: 'باز کردن دریافت #۴۸۱۹۸' }));
    const panel = await screen.findByRole('dialog', { name: 'مریم توکلی' });
    expect(await within(panel).findByText('مشاورهٔ یک‌ساعتهٔ کانادا')).toBeInTheDocument();
    expect(within(panel).getByText('تخفیف «AUTUMN»')).toBeInTheDocument();
    expect(within(panel).getByText(/پیام بانک از «آیفون دفتر»/)).toBeInTheDocument();
  });

  it('picks a range of days in one calendar, without moving the page', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/received');
    await user.click(await screen.findByRole('button', { name: 'بازهٔ دیگر' }));
    const calendar = await screen.findByRole('dialog', { name: 'انتخاب بازه' });
    expect(within(calendar).getByText('روز اول بازه را بزنید')).toBeInTheDocument();
    const days = within(calendar).getAllByRole('gridcell');
    await user.click(within(days[8] as HTMLElement).getByRole('button'));
    expect(within(calendar).getByText('حالا روز آخر را بزنید')).toBeInTheDocument();
    await user.click(within(days[12] as HTMLElement).getByRole('button'));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'انتخاب بازه' })).toBeNull();
    });
    expect(screen.getByRole('button', { name: /تا/, pressed: true })).toBeInTheDocument();
  });

  it('turns auto-settle on for an account and logs who did it', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/accounts');
    expect(
      await screen.findByRole('heading', { name: 'ملت، حساب اصلی', level: 2 }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: /تأیید خودکار با پیام بانک/ }));
    expect(await toasts().findByText('ذخیره شد.')).toBeInTheDocument();
    expect(await screen.findByLabelText('حداکثر مبلغ تأیید خودکار (تومان)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'تاریخچه' }));
    expect(await screen.findByText(/تأیید خودکار \(امیر عابدی\)/)).toBeInTheDocument();
  });

  it('makes a cash box for a colleague with them as its holder', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    let sent: Record<string, unknown> | undefined;
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST' && request.url.endsWith('/finance/v1/accounts/'))
        void request
          .clone()
          .json()
          .then((body: Record<string, unknown>) => {
            sent = body;
          });
    });
    renderApp('/finance/accounts');
    await user.click(await screen.findByRole('button', { name: 'افزودن حساب' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('نام حساب'), 'صندوق دلار نیما');
    await user.click(within(dialog).getByRole('radio', { name: 'صندوق نقدی' }));
    await user.type(within(dialog).getByRole('combobox', { name: 'دارنده‌ی حساب' }), 'نیما');
    await user.click(await within(dialog).findByRole('option', { name: /نیما رستمی/ }));
    // The holder's name fills the "in the name of" field when it is empty.
    expect(within(dialog).getByLabelText('به نام')).toHaveValue('نیما رستمی');
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره' }));
    expect(await toasts().findByText('حساب ساخته شد.')).toBeInTheDocument();
    await waitFor(() => {
      expect(sent).toMatchObject({ manager: 8, kind: 'cash', holder_name: 'نیما رستمی' });
    });
    server.events.removeAllListeners();
  });

  it('moves the open invoices before turning an account off', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/accounts?account=2');
    expect(
      await screen.findByRole('heading', { name: 'سامان، فروش', level: 2 }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'غیرفعال کردن' }));
    await user.click(screen.getAllByRole('button', { name: 'غیرفعال کردن' }).at(-1) as HTMLElement);
    expect(
      await screen.findByText('۱ فاکتور باز به این حساب است. آن‌ها را به حساب دیگری منتقل کنید.'),
    ).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('فاکتورهای باز به این حساب بروند'), '1');
    await user.click(screen.getByRole('button', { name: 'انتقال و غیرفعال کردن' }));
    expect(await toasts().findByText('۱ فاکتور منتقل و حساب غیرفعال شد.')).toBeInTheDocument();
  });

  it('connects a phone to the picked account with a one-time code, and again', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    const sent: unknown[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST' && request.url.endsWith('/devices/pairings/'))
        void request
          .clone()
          .json()
          .then((body: unknown) => sent.push(body));
    });
    renderApp('/finance/accounts?account=1');
    // The phones are one of the picked account's tabs.
    await user.click(await screen.findByRole('button', { name: 'گوشی‌ها' }));
    const phones = await screen.findByRole('region', { name: 'گوشی‌های پیامک بانک' });
    expect(within(phones).getByText(/۲ پیام خوانده نشد/)).toBeInTheDocument();
    await user.click(within(phones).getByRole('button', { name: 'اتصال گوشی' }));
    // The account is already chosen: the form names it and can be sent as it is.
    const form = within(phones).getByRole('form', { name: /اتصال گوشی به ملت/ });
    expect(within(form).queryByRole('checkbox')).toBeNull();
    await user.click(within(form).getByRole('button', { name: 'ساخت کد اتصال' }));
    const code = await within(phones).findByRole('region', { name: 'کد اتصال گوشی' });
    expect(within(code).getByLabelText('کد اتصال')).toHaveTextContent('4829 1736');
    expect(within(code).getByText(/برای ملت/)).toBeInTheDocument();
    expect(within(code).getByRole('button', { name: 'کپی کد اتصال' })).toBeInTheDocument();
    expect(within(code).getByText(/فقط یک بار کار می‌کند/)).toBeInTheDocument();
    await waitFor(() => {
      expect(sent).toEqual([{ wallets: [1] }]);
    });
    await user.click(within(code).getByRole('button', { name: 'وصل شد' }));
    expect(within(phones).queryByRole('region', { name: 'کد اتصال گوشی' })).toBeNull();

    await user.click(within(phones).getByRole('button', { name: 'اتصال دوباره‌ی آیفون دفتر' }));
    const again = await within(phones).findByRole('region', { name: 'کد اتصال دوباره' });
    expect(within(again).getByText(/کلید قبلی این گوشی دیگر کار نمی‌کند/)).toBeInTheDocument();
    // A re-pair names only the phone: it keeps its own accounts.
    await waitFor(() => {
      expect(sent.at(-1)).toEqual({ device: 1 });
    });
    server.events.removeAllListeners();
  });

  it('adds other accounts to a new phone only when asked', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    const sent: unknown[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST' && request.url.endsWith('/devices/pairings/'))
        void request
          .clone()
          .json()
          .then((body: unknown) => sent.push(body));
    });
    renderApp('/finance/accounts?account=1&section=phones');
    const phones = await screen.findByRole('region', { name: 'گوشی‌های پیامک بانک' });
    await user.click(within(phones).getByRole('button', { name: 'اتصال گوشی' }));
    const more = within(phones).getByRole('button', { name: 'حساب‌های دیگر این گوشی' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await user.click(more);
    // Only the other active bank accounts: no cash box, not the picked one.
    const extras = within(phones).getAllByRole('checkbox');
    expect(extras).toHaveLength(1);
    await user.click(within(phones).getByRole('checkbox', { name: /سامان/ }));
    expect(
      within(phones).getByRole('button', { name: /حساب‌های دیگر این گوشی \(۱\)/ }),
    ).toBeInTheDocument();
    await user.click(within(phones).getByRole('button', { name: 'ساخت کد اتصال' }));
    expect(await within(phones).findByText(/برای ملت •••• ۴۴۲۱ و سامان/)).toBeInTheDocument();
    await waitFor(() => {
      expect(sent).toEqual([{ wallets: [1, 2] }]);
    });
    server.events.removeAllListeners();
  });

  it('shows only the picked account’s phones and starts over on another account', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/accounts?account=1&section=phones');
    let phones = await screen.findByRole('region', { name: 'گوشی‌های پیامک بانک' });
    expect(within(phones).getByText('آیفون دفتر')).toBeInTheDocument();
    await user.click(within(phones).getByRole('button', { name: 'اتصال گوشی' }));
    await user.click(within(phones).getByRole('button', { name: 'ساخت کد اتصال' }));
    expect(
      await within(phones).findByRole('region', { name: 'کد اتصال گوشی' }),
    ).toBeInTheDocument();

    // Saman's phones: the Mellat phone isn't one, and Mellat's code is gone.
    await user.click(screen.getByRole('button', { name: /سامان، فروش/ }));
    await user.click(await screen.findByRole('button', { name: 'گوشی‌ها' }));
    phones = await screen.findByRole('region', { name: 'گوشی‌های پیامک بانک' });
    expect(within(phones).queryByText('آیفون دفتر')).toBeNull();
    expect(within(phones).queryByRole('region', { name: 'کد اتصال گوشی' })).toBeNull();
    expect(
      within(phones).getByText('هنوز گوشی‌ای پیامک این حساب را نمی‌فرستد.'),
    ).toBeInTheDocument();
    await user.click(within(phones).getByRole('button', { name: 'اتصال گوشی' }));
    expect(within(phones).getByRole('form', { name: /اتصال گوشی به سامان/ })).toBeInTheDocument();
  });

  it('keeps the picked account when a pairing fails', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    server.use(
      http.post('*/finance/v1/devices/pairings/', () =>
        HttpResponse.json({ detail: 'x' }, { status: 503 }),
      ),
    );
    renderApp('/finance/accounts?account=1&section=phones');
    const phones = await screen.findByRole('region', { name: 'گوشی‌های پیامک بانک' });
    await user.click(within(phones).getByRole('button', { name: 'اتصال گوشی' }));
    await user.click(within(phones).getByRole('button', { name: 'ساخت کد اتصال' }));
    expect(await toasts().findByText('انجام نشد. دوباره امتحان کنید.')).toBeInTheDocument();
    expect(within(phones).getByRole('form', { name: /اتصال گوشی به ملت/ })).toBeInTheDocument();
    expect(within(phones).getByRole('button', { name: 'ساخت کد اتصال' })).toBeEnabled();
  });

  it('gives a cash box no phones tab', async () => {
    loginAs(AMIR);
    renderApp('/finance/accounts?account=3&section=phones');
    expect(
      await screen.findByRole('heading', { name: 'صندوق دلار دفتر', level: 2 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'گوشی‌ها' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'گوشی‌های پیامک بانک' })).toBeNull();
  });

  it('shows an unread SMS’s text on demand and starts a template from it', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/settings/templates');
    const unread = await screen.findByRole('region', { name: 'پیامک‌های خوانده‌نشده' });
    expect(within(unread).queryByText(/بانک آینده/)).toBeNull();
    await user.click(await within(unread).findByRole('button', { name: 'دیدن متن' }));
    expect(await within(unread).findByText(/بانک آینده/)).toBeInTheDocument();
    await user.click(within(unread).getByRole('button', { name: 'ساخت قالب از این پیام' }));
    await waitFor(() => {
      expect(screen.getByDisplayValue(/واریز پایا/)).toBeInTheDocument();
    });
  });

  it('opens a bank template with its marks, tries it and activates it', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/settings/templates?template=2');
    expect(
      await screen.findByRole('heading', { name: '۲. روی هر بخش بزنید و بگویید چیست' }),
    ).toBeInTheDocument();
    // The saved parts land on the sample's tokens: the amount is marked.
    expect(screen.getByRole('button', { name: '12,000,000، مبلغ' })).toBeInTheDocument();
    expect(await screen.findByText('این پیام خوانده شد')).toBeInTheDocument();
    // Activating needs the bank's sender, saved first.
    expect(screen.getByRole('button', { name: 'فعال کردن قالب' })).toBeDisabled();
    await user.type(screen.getByLabelText('شمارهٔ فرستنده'), '+989000001234');
    await user.click(screen.getAllByRole('button', { name: 'افزودن' })[0] as HTMLElement);
    await user.click(screen.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' }));
    expect(await toasts().findByText('قالب ذخیره شد.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'فعال کردن قالب' })).toBeEnabled();
    });
    await user.click(screen.getByRole('button', { name: 'فعال کردن قالب' }));
    expect(await toasts().findByText('قالب فعال شد.')).toBeInTheDocument();
  });

  it('asks to read the sample again once it is edited', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/settings/templates?template=2');
    expect(await screen.findByText('این پیام خوانده شد')).toBeInTheDocument();
    await user.type(screen.getByLabelText('نمونهٔ پیامک بانک'), ' تغییر');
    expect(screen.getByText(/نمونه بعد از خواندن عوض شده/)).toBeInTheDocument();
    // The old marks aren't tried on the new text, or saved.
    expect(screen.getByRole('button', { name: 'ذخیرهٔ پیش‌نویس' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /خواندن دوباره/ }));
    await waitFor(() => {
      expect(screen.queryByText(/نمونه بعد از خواندن عوض شده/)).toBeNull();
    });
  });
});

describe('bank SMS marks', () => {
  const token = (kind: SmsToken['kind'], text: string, fits: SmsToken['fits'] = []): SmsToken => ({
    kind,
    text,
    fits,
  });
  const tokens = [
    token('word', 'بانک'),
    token('word', 'ملت'),
    token('nl', '\n'),
    token('word', 'واریز'),
    token('punct', ':'),
    token('num', '12,000,000', ['amount', 'card']),
    token('word', 'ریال'),
    token('nl', '\n'),
    token('word', 'مانده'),
    token('num', '87,450,000', ['amount', 'card']),
    token('word', 'ریال'),
    token('nl', '\n'),
    token('num', '*4421', ['card']),
    token('nl', '\n'),
    token('num', '1405/09/08', ['date']),
  ];
  const roles: Role[] = [
    'fixed',
    'fixed',
    'fixed',
    'keyword_in',
    'fixed',
    'amount',
    'fixed',
    'fixed',
    'fixed',
    'rest',
    'fixed',
    'fixed',
    'card',
    'fixed',
    'date',
  ];

  it('joins fixed runs and covers the rest of a line', () => {
    expect(buildParts(tokens, roles)).toEqual([
      { kind: 'fixed', text: 'بانک ملت\n' },
      { kind: 'keyword_in', text: 'واریز' },
      { kind: 'fixed', text: ':' },
      { kind: 'amount' },
      { kind: 'fixed', text: 'ریال\nمانده' },
      { kind: 'ignore', shape: 'line' },
      { kind: 'fixed', text: '\n' },
      { kind: 'card' },
      { kind: 'fixed', text: '\n' },
      { kind: 'date', shape: 'ymd' },
    ]);
  });

  it('puts saved parts back on the sample, and gives up on a sample that changed', () => {
    const parts = buildParts(tokens, roles);
    const back = rolesFromParts(tokens, parts);
    // The covered «ریال» after the balance comes back as fixed: only the mark that starts the rest counts.
    expect(back).toEqual(roles);
    expect(rolesFromParts(tokens.slice(0, -1), parts)).toBeNull();
  });

  it("reads an older template's keyword as money in", () => {
    const parts = buildParts(tokens, roles).map((part) =>
      part.kind === 'keyword_in' ? { ...part, kind: 'keyword' as const } : part,
    );
    expect(rolesFromParts(tokens, parts)).toEqual(roles);
  });

  it('asks for exactly one direction word', () => {
    expect(missingRoles(roles)).toEqual([]);
    expect(missingRoles(roles.map((role) => (role === 'keyword_in' ? 'fixed' : role)))).toEqual([
      'direction',
    ]);
    const both = roles.map((role, index) => (index === 0 ? 'keyword_out' : role));
    expect(missingRoles(both)).toEqual(['direction']);
  });
});
