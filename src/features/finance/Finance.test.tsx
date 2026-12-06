import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';
import {
  buildParts,
  guessOther,
  missingRoles,
  otherWordOf,
  rolesFromParts,
  templateProblem,
  type Role,
} from './smsParts';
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

  it('shows holdings to reports-only staff without requesting accounts', async () => {
    loginAs(FATEMEH);
    const paths: string[] = [];
    const track = ({ request }: { request: Request }) => paths.push(new URL(request.url).pathname);
    server.events.on('request:start', track);
    try {
      renderApp('/finance/accounts?view=accounts');
      expect(
        await screen.findByRole('heading', { name: 'دارایی‌ها', level: 1 }),
      ).toBeInTheDocument();
      expect(await screen.findByRole('heading', { name: 'ذخیره‌ها' })).toBeInTheDocument();
      expect(paths).toContain('/api/finance/v1/assets/');
      expect(paths).not.toContain('/api/finance/v1/overview/');
      expect(paths).not.toContain('/api/finance/v1/accounts/');
    } finally {
      server.events.removeListener('request:start', track);
    }
  });

  it('loads the waiting tab without fetching the month report', async () => {
    loginAs(AMIR);
    const paths: string[] = [];
    const track = ({ request }: { request: Request }) => paths.push(new URL(request.url).pathname);
    server.events.on('request:start', track);
    try {
      renderApp('/finance/transactions?tab=waiting');
      expect(
        await screen.findByRole('heading', { name: 'تراکنش‌ها', level: 1 }),
      ).toBeInTheDocument();
      expect(paths).toContain('/api/finance/v1/transactions/');
      expect(paths).not.toContain('/api/finance/v1/month/');
    } finally {
      server.events.removeListener('request:start', track);
    }
  });

  it('confirms a receipt with its matching deposit', async () => {
    const user = userEvent.setup();
    loginAs(AMIR); // holds the Mellat account the money went to
    renderApp('/finance/transactions?tab=waiting');
    // Phones (the tests' width) open a receipt in a sheet.
    await user.click(await screen.findByRole('button', { name: /^سارا محمدی/ }));
    const sheet = await screen.findByRole('dialog', { name: /^سارا محمدی/ });
    // The sheet's title names the customer: the detail doesn't repeat it.
    expect(within(sheet).queryByText('سارا محمدی')).toBeNull();
    expect(
      within(sheet).getByText(/پیام بانک با همین مبلغ به همین حساب رسیده/),
    ).toBeInTheDocument();
    expect(within(sheet).getByText(/مشاورهٔ یک‌ساعتهٔ آلمان · فاکتور/)).toBeInTheDocument();
    expect(within(sheet).getByText(/فروشنده: نیما رستمی/)).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'تأیید و فعال کردن خرید' }));
    expect(await toasts().findByText('تأیید شد و خرید فعال شد.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^سارا محمدی/ })).toBeNull();
    });
  });

  it('compares a receipt with its deposit even when the deposit is not on the list', async () => {
    // The deposits list doesn't have it (older, or past its first page): the row carries it.
    server.use(
      http.get('/api/finance/v1/deposits/', () =>
        HttpResponse.json({ count: 0, page_size: 30, results: [] }),
      ),
    );
    loginAs(AMIR);
    renderApp('/finance/transactions?tab=waiting&open=r48217');
    const sheet = await screen.findByRole('dialog', { name: /^سارا محمدی/ });
    const compare = within(sheet).getByRole('table', { name: 'مقایسه با پیام بانک' });
    expect(within(compare).queryByText('نیامده')).toBeNull();
    expect(within(sheet).getByRole('button', { name: 'تأیید و فعال کردن خرید' })).toBeEnabled();
  });

  it('shows another holder’s receipt read only, naming who decides', async () => {
    loginAs(FATEMEH); // holds the Saman account; this money went to Amir's Mellat account
    renderApp('/finance/transactions?tab=waiting&open=r48220');
    const sheet = await screen.findByRole('dialog', { name: 'نگار صادقی' });
    expect(within(sheet).getByText('۲ واریز با همین مبلغ')).toBeInTheDocument();
    expect(
      within(sheet).getByText(
        'فقط امیر عابدی، دارندهٔ حسابی که پول به آن رفته، تأیید یا رد می‌کند.',
      ),
    ).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'انتخاب واریز و تأیید' })).toBeDisabled();
    expect(within(sheet).getByRole('button', { name: 'رد با دلیل' })).toBeDisabled();
    // The list names who it waits for.
    expect(screen.getAllByText('منتظر امیر عابدی').length).toBeGreaterThan(0);
  });

  it('confirms with the deposit the reviewer picks when two have the same amount', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/transactions?tab=waiting&open=r48220');
    const sheet = await screen.findByRole('dialog', { name: /^نگار صادقی/ });
    const confirm = within(sheet).getByRole('button', { name: 'انتخاب واریز و تأیید' });
    expect(confirm).toBeDisabled();
    const picks = within(sheet).getByRole('group', { name: 'کدام واریز مال این فاکتور است' });
    await user.click(within(picks).getAllByRole('radio')[1] as HTMLElement);
    await user.click(confirm);
    expect(await toasts().findByText('تأیید شد و خرید فعال شد.')).toBeInTheDocument();
  });

  it('narrows the list to one account and finds a customer', async () => {
    const user = userEvent.setup();
    loginAs(FATEMEH);
    renderApp('/finance/transactions?tab=waiting');
    expect(await screen.findByRole('button', { name: /^سارا محمدی/ })).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'حساب' }), '2');
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^سارا محمدی/ })).toBeNull();
    });
    expect(screen.getByRole('button', { name: /^امیر رستمی/ })).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'حساب' }), '');
    await user.type(screen.getByRole('searchbox', { name: 'جستجو' }), 'سارا{Enter}');
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^امیر رستمی/ })).toBeNull();
    });
    expect(screen.getByRole('button', { name: /^سارا محمدی/ })).toBeInTheDocument();
  });

  it('declines a receipt only with a reason', async () => {
    const user = userEvent.setup();
    loginAs(FATEMEH);
    renderApp('/finance/transactions?tab=waiting&open=r48209');
    const sheet = await screen.findByRole('dialog', { name: /^امیر رستمی/ });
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
    renderApp('/finance/transactions?tab=waiting&open=d904');
    const sheet = await screen.findByRole('dialog', { name: /^واریز ۹۰۴/ });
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
    renderApp('/finance/transactions?tab=waiting&open=d901');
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
    renderApp('/finance/transactions?tab=waiting&open=d901');
    const sheet = await screen.findByRole('dialog', { name: /^واریز ۹۰۱/ });
    expect(within(sheet).getByText('سارا محمدی')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'وصل و تأیید' }));
    expect(await toasts().findByText('واریز به فاکتور وصل و پرداخت تأیید شد.')).toBeInTheDocument();
  });

  it('opens a received payment from its row, and sends the old received page to it', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/received');
    await user.click(await screen.findByRole('button', { name: /^مریم توکلی/ }));
    const panel = await screen.findByRole('dialog', { name: 'مریم توکلی' });
    expect(await within(panel).findByText('مشاورهٔ یک‌ساعتهٔ کانادا')).toBeInTheDocument();
    expect(within(panel).getByText('تخفیف «AUTUMN»')).toBeInTheDocument();
    expect(within(panel).getByText(/پیام بانک از «آیفون دفتر»/)).toBeInTheDocument();
  });

  it('turns auto-settle on for an account and logs who did it', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/accounts/1');
    expect(
      await screen.findByRole('heading', { name: 'ملت، حساب اصلی', level: 1 }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: /تأیید خودکار با پیام بانک/ }));
    expect(await toasts().findByText('ذخیره شد.')).toBeInTheDocument();
    expect(await screen.findByText('سقف تأیید خودکار')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'سابقهٔ تغییرات' }));
    const history = await screen.findByRole('dialog', { name: /سابقهٔ تغییرات/ });
    expect(await within(history).findByText(/تأیید خودکار \(امیر عابدی\)/)).toBeInTheDocument();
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
    renderApp('/finance/accounts?view=accounts');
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
    renderApp('/finance/accounts/2');
    expect(
      await screen.findByRole('heading', { name: 'سامان، فروش', level: 1 }),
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

  const IN_SMS = 'بانک ملت\nواریز:12,000,000ریال\nحساب:*4421\nمانده:87,450,000\n0908-14:32';
  const OUT_SMS = IN_SMS.replace('واریز', 'برداشت');

  /** Opens the setup popup of an account and goes to the step with `heading`. */
  async function openSetup(path: string, goTo = 0) {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp(path);
    const phones = await screen.findByRole('region', { name: 'پیامک بانک' });
    await user.click(within(phones).getByRole('button', { name: 'اتصال گوشی' }));
    const popup = await screen.findByRole('dialog', { name: 'اتصال گوشی و پیامک' });
    for (let step = 0; step < goTo; step += 1)
      await user.click(within(popup).getByRole('button', { name: 'بعدی' }));
    return { user, phones, popup };
  }

  it('opens the setup popup straight from «اتصال گوشی» and makes the code on step 3', async () => {
    const sent: unknown[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST' && request.url.endsWith('/devices/pairings/'))
        void request
          .clone()
          .json()
          .then((body: unknown) => sent.push(body));
    });
    const { popup } = await openSetup('/finance/accounts/2?section=phones', 2);
    expect(within(popup).getByText(/مرحلهٔ ۳ از ۶/)).toBeInTheDocument();
    const code = await within(popup).findByLabelText('کد اتصال');
    expect(code).toHaveTextContent('4829 1736');
    expect(within(popup).getByRole('button', { name: 'کپی کد اتصال' })).toBeInTheDocument();
    expect(within(popup).getByText(/۱۵ دقیقه و فقط یک بار/)).toBeInTheDocument();
    // The code belongs to this account's setup: the phone it pairs becomes the setup's phone.
    await waitFor(() => {
      expect(sent).toEqual([{ wallets: [2], setup: 2 }]);
    });
    server.events.removeAllListeners();
  });

  it('shows a connected phone and re-pairs it from its row, on the code step', async () => {
    const sent: unknown[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST' && request.url.endsWith('/devices/pairings/'))
        void request
          .clone()
          .json()
          .then((body: unknown) => sent.push(body));
    });
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/accounts/1?section=phones');
    const phones = await screen.findByRole('region', { name: 'پیامک بانک' });
    expect(within(phones).getByText(/۲ پیام خوانده نشد/)).toBeInTheDocument();
    await user.click(within(phones).getByRole('button', { name: 'اتصال دوباره‌ی آیفون دفتر' }));
    const popup = await screen.findByRole('dialog', { name: 'اتصال گوشی و پیامک' });
    expect(await within(popup).findByLabelText('کد اتصال')).toHaveTextContent('4829 1736');
    // A re-pair names only the phone: it keeps its own accounts.
    await waitFor(() => {
      expect(sent).toEqual([{ device: 1, setup: 1 }]);
    });
    server.events.removeAllListeners();
  });

  it('downloads the signed Shortcut in the first step once it is there', async () => {
    server.use(
      http.head('/api/finance/v1/devices/shortcut/', () => new HttpResponse(null, { status: 200 })),
    );
    const { popup } = await openSetup('/finance/accounts/2?section=phones');
    const link = await within(popup).findByRole('link', {
      name: 'دانلود فایل scorize-sms.shortcut',
    });
    expect(link).toHaveAttribute('href', '/api/finance/v1/devices/shortcut/');
    expect(link).toHaveAttribute('download', 'scorize-sms.shortcut');
  });

  it('says the file is not signed yet in the first step', async () => {
    const { popup } = await openSetup('/finance/accounts/2?section=phones');
    expect(await within(popup).findByText(/فایل میانبر هنوز آماده نیست/)).toBeInTheDocument();
    expect(within(popup).queryByRole('link', { name: /scorize-sms/ })).toBeNull();
  });

  it('uses the stored template that reads the two pasted messages', async () => {
    const { user, popup } = await openSetup('/finance/accounts/2?section=phones', 5);
    await user.type(within(popup).getByLabelText('نمونهٔ واریز'), IN_SMS);
    await user.type(within(popup).getByLabelText('نمونهٔ برداشت'), OUT_SMS);
    await user.click(within(popup).getByRole('button', { name: 'بررسی پیامک‌ها' }));
    expect(await within(popup).findByText('این قالب هر دو پیامک را می‌خواند:')).toBeInTheDocument();
    expect(within(popup).getByRole('radio', { name: /بانک ملت/ })).toBeChecked();
    await user.click(within(popup).getByRole('button', { name: 'استفاده از این قالب' }));
    expect(await toasts().findByText('قالب برای این حساب فعال شد.')).toBeInTheDocument();
    expect(
      await within(popup).findByText(/هر دو پیامک را می‌خواند و برای این حساب فعال است/),
    ).toBeInTheDocument();
    // This account has no phone yet: the popup says so rather than waiting for a message.
    expect(within(popup).getByText(/گوشی هنوز وصل نیست/)).toBeInTheDocument();
  });

  it('makes the template in the popup when no stored one reads the messages', async () => {
    const { user, popup } = await openSetup('/finance/accounts/2?section=phones', 5);
    const bank = 'بانک تازه\nواریز:5,000,000ریال\nحساب:*7777';
    await user.type(within(popup).getByLabelText('نمونهٔ واریز'), bank);
    await user.type(within(popup).getByLabelText('نمونهٔ برداشت'), bank.replace('واریز', 'برداشت'));
    await user.click(within(popup).getByRole('button', { name: 'بررسی پیامک‌ها' }));
    expect(await within(popup).findByText('قالبی پیدا نشد؛ همین‌جا بسازید')).toBeInTheDocument();
    // Mark the three things, then both messages are read and it can be saved.
    const mark = async (text: string, role: string) => {
      await user.click(await within(popup).findByRole('button', { name: new RegExp(`^${text}،`) }));
      await user.click(within(popup).getByRole('radio', { name: role }));
    };
    await mark('واریز', 'نشانهٔ واریز');
    await mark('5,000,000', 'مبلغ');
    await mark('\\*7777', 'کارت یا حساب');
    expect(await within(popup).findByText('واریز: خوانده می‌شود')).toBeInTheDocument();
    expect(await within(popup).findByText('برداشت: خوانده می‌شود')).toBeInTheDocument();
    await user.click(within(popup).getByRole('button', { name: 'ذخیره و فعال کردن' }));
    expect(await toasts().findByText('قالب برای این حساب فعال شد.')).toBeInTheDocument();
  });

  it('drops the old “reads” answer the moment the template changes', async () => {
    const { user, popup } = await openSetup('/finance/accounts/2?section=phones', 5);
    const bank = 'بانک تازه\nواریز:5,000,000ریال\nحساب:*7777';
    await user.type(within(popup).getByLabelText('نمونهٔ واریز'), bank);
    await user.type(within(popup).getByLabelText('نمونهٔ برداشت'), bank.replace('واریز', 'برداشت'));
    await user.click(within(popup).getByRole('button', { name: 'بررسی پیامک‌ها' }));
    for (const [text, role] of [
      ['واریز', 'نشانهٔ واریز'],
      ['5,000,000', 'مبلغ'],
      ['\\*7777', 'کارت یا حساب'],
    ] as const) {
      await user.click(await within(popup).findByRole('button', { name: new RegExp(`^${text}،`) }));
      await user.click(within(popup).getByRole('radio', { name: role }));
    }
    const save = within(popup).getByRole('button', { name: 'ذخیره و فعال کردن' });
    await waitFor(() => {
      expect(save).toBeEnabled();
    });
    await user.click(within(popup).getByRole('radio', { name: 'تومان' }));
    // Before the new check answers: no green “reads”, nothing to activate.
    expect(save).toBeDisabled();
    expect(within(popup).queryByText('واریز: خوانده می‌شود')).toBeNull();
    await waitFor(() => {
      expect(save).toBeEnabled();
    });
  });

  it('shows only the account’s own phones', async () => {
    loginAs(AMIR);
    renderApp('/finance/accounts/2?section=phones');
    const phones = await screen.findByRole('region', { name: 'پیامک بانک' });
    expect(within(phones).queryByText('آیفون دفتر')).toBeNull();
    expect(
      within(phones).getByText(/هنوز گوشی‌ای پیامک این حساب را نمی‌فرستد/),
    ).toBeInTheDocument();
  });

  it('keeps the popup open when the code can not be made', async () => {
    server.use(
      http.post('*/finance/v1/devices/pairings/', () =>
        HttpResponse.json({ detail: 'x' }, { status: 503 }),
      ),
    );
    const { popup } = await openSetup('/finance/accounts/2?section=phones', 2);
    expect(await toasts().findByText('انجام نشد. دوباره امتحان کنید.')).toBeInTheDocument();
    expect(popup).toBeInTheDocument();
    // Not left on «making»: a retry is there.
    expect(await within(popup).findByRole('button', { name: 'تلاش دوباره' })).toBeInTheDocument();
    expect(within(popup).queryByText('در حال ساختن کد…')).toBeNull();
  });

  it('makes the code on a retry in place after it failed once', async () => {
    let calls = 0;
    server.use(
      http.post('*/finance/v1/devices/pairings/', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ detail: 'x' }, { status: 503 })
          : HttpResponse.json({
              device: 1,
              code: '4829 1736',
              expires_at: new Date(Date.now() + 900_000).toISOString(),
            });
      }),
    );
    const { user, popup } = await openSetup('/finance/accounts/2?section=phones', 2);
    await user.click(await within(popup).findByRole('button', { name: 'تلاش دوباره' }));
    expect(await within(popup).findByLabelText('کد اتصال')).toHaveTextContent('4829 1736');
  });

  it('takes the server’s normalised samples as saved, so the check carries on', async () => {
    const { user, popup } = await openSetup('/finance/accounts/2?section=phones', 5);
    const persian = (text: string) =>
      text.replace(/\d/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)] ?? digit);
    await user.type(within(popup).getByLabelText('نمونهٔ واریز'), persian(IN_SMS));
    await user.type(within(popup).getByLabelText('نمونهٔ برداشت'), persian(OUT_SMS));
    await user.click(within(popup).getByRole('button', { name: 'بررسی پیامک‌ها' }));
    expect(await within(popup).findByText('این قالب هر دو پیامک را می‌خواند:')).toBeInTheDocument();
  });

  it('gives a cash box no phones tab', async () => {
    loginAs(AMIR);
    renderApp('/finance/accounts/3?section=phones');
    expect(
      await screen.findByRole('heading', { name: 'صندوق دلار دفتر', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'پیامک بانک' })).toBeNull();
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

  it('adds the banks’ ready templates once, as drafts', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/settings/templates');
    const ready = await screen.findByRole('region', { name: 'قالب‌های آمادهٔ بانک‌ها' });
    expect(within(ready).getByText(/۲ قالب هنوز اضافه نشده/)).toBeInTheDocument();
    await user.click(within(ready).getByRole('button', { name: 'افزودن قالب‌های آماده' }));
    expect(await toasts().findByText('۲ قالب پیش‌نویس اضافه شد.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /بانک پاسارگاد/ })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'قالب‌های آمادهٔ بانک‌ها' })).toBeNull();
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
    // One template reads the bank's withdrawals too: the same message with «برداشت».
    expect(await screen.findByText('همین پیام به‌صورت برداشت (خروجی):')).toBeInTheDocument();
    expect(screen.getByText('خوانده می‌شود')).toBeInTheDocument();
    // A saved draft that reads its sample can be activated.
    expect(screen.getByRole('button', { name: 'فعال کردن قالب' })).toBeEnabled();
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
      { kind: 'direction', in: 'واریز' },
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
      part.kind === 'direction' ? { kind: 'keyword' as const, text: part.in ?? '' } : part,
    );
    expect(rolesFromParts(tokens, parts)).toEqual(roles);
  });

  it('keeps both of the bank’s words in one direction part', () => {
    const parts = buildParts(tokens, roles, 'برداشت');
    expect(parts[1]).toEqual({ kind: 'direction', in: 'واریز', out: 'برداشت' });
    expect(rolesFromParts(tokens, parts)).toEqual(roles);
    expect(otherWordOf(parts, 'keyword_in')).toBe('برداشت');
    // The same template opened on a withdrawal sample marks its word as money out.
    const out = tokens.map((item) => (item.text === 'واریز' ? token('word', 'برداشت') : item));
    const back = rolesFromParts(out, parts);
    expect(back?.[3]).toBe('keyword_out');
    expect(otherWordOf(parts, 'keyword_out')).toBe('واریز');
    expect(guessOther('واریز')).toBe('برداشت');
    expect(guessOther('-')).toBe('+');
  });

  it('says which mark to change when the marks make no template', () => {
    expect(templateProblem(tokens, roles, 'برداشت')).toBeNull();
    const twoDates = roles.map((role, index) => (index === 12 ? 'date' : role));
    expect(templateProblem(tokens, twoDates, 'برداشت')).toBe('dateTwice');
    const twoBalances = roles.map((role, index) => (index === 5 || index === 9 ? 'balance' : role));
    expect(templateProblem(tokens, twoBalances, '')).toBe('twice');
    expect(templateProblem(tokens, roles, 'واریز')).toBe('sameWords');
    expect(templateProblem(tokens, roles, 'واریز از')).toBe('sameWords');
  });

  it('joins a direction word of several tokens', () => {
    const words = [token('word', 'انتقال'), token('word', 'به'), token('num', '5,000', ['amount'])];
    expect(buildParts(words, ['keyword_in', 'keyword_in', 'amount'], 'برداشت از')).toEqual([
      { kind: 'direction', in: 'انتقال به', out: 'برداشت از' },
      { kind: 'amount' },
    ]);
    expect(missingRoles(['keyword_in', 'keyword_in', 'amount', 'card'])).toEqual([]);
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
