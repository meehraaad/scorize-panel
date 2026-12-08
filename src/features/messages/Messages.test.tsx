import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { http, HttpResponse } from 'msw';
import { addOwnReadyMessage } from '@/mocks/messages';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';

const AMIR = 6; // superuser: both keys (src/mocks/messages.ts)
const NIMA = 3; // seller: no key
const REZA = 4; // sales manager: no messages key

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('messages section', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('lists the automatic messages by area and edits one with the variable buttons', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/founders/messages');
    expect(
      await screen.findByRole('heading', { name: 'پیام‌های خودکار', level: 1 }),
    ).toBeInTheDocument();
    const list = screen.getByRole('region', { name: 'فهرست پیام‌های خودکار' });
    expect(within(list).getByRole('heading', { name: 'مشاوره و وبینار' })).toBeInTheDocument();
    expect(
      within(list).getByRole('button', { name: 'باز کردن پیام کد ورود (پیامک)' }),
    ).toHaveTextContent('فقط نمایش');

    await user.click(
      within(list).getByRole('button', { name: 'باز کردن پیام قرارداد شما آماده است' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'قرارداد شما آماده است' });
    const box = await within(dialog).findByLabelText('متن پیام');
    await user.clear(box);
    await user.type(box, 'سلام ');
    await user.click(
      within(within(dialog).getByRole('group', { name: 'افزودن متغیر' })).getByRole('button', {
        name: 'نام',
      }),
    );
    expect(box).toHaveValue('سلام {token}');
    expect(within(dialog).getByRole('region', { name: 'پیش‌نمایش با یک نمونه' })).toHaveTextContent(
      'سلام سارا',
    );

    // A variable the message doesn't have can't be saved.
    await user.type(box, ' {{phone}');
    expect(within(dialog).getByText(/این پیام متغیر \{phone\} ندارد/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'ذخیره' })).toBeDisabled();
    await user.clear(box);
    await user.type(box, 'سلام {{token}، خوش آمدید');
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره' }));
    expect(await toasts().findByText('ذخیره شد.')).toBeInTheDocument();
    expect(
      within(await within(dialog).findByRole('region', { name: 'تاریخچه‌ی تغییرها' })).getByText(
        'سلام {token}، خوش آمدید',
      ),
    ).toBeInTheDocument();
  });

  it('makes a ready message for both places with the session variables', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/founders/messages/ready');
    await user.click(await screen.findByRole('button', { name: 'پیام تازه' }));
    const dialog = await screen.findByRole('dialog', { name: 'پیام آماده‌ی تازه' });
    await user.click(within(dialog).getByRole('radio', { name: 'هر دو' }));
    await user.type(within(dialog).getByLabelText('نام پیام'), 'یادآوری جلسه');
    const variables = within(dialog).getByRole('group', { name: 'افزودن متغیر' });
    await user.click(await within(variables).findByRole('button', { name: 'نام کوچک مشتری' }));
    await user.click(within(variables).getByRole('button', { name: 'ساعت جلسه' }));
    await user.click(within(variables).getByRole('button', { name: 'خلاصه‌ی آخرین تماس یا جلسه' }));
    expect(within(dialog).getByLabelText('متن پیام')).toHaveValue(
      '{first_name}{meeting_time}{summary}',
    );
    expect(within(dialog).getByRole('region', { name: 'پیش‌نمایش با یک نمونه' })).toHaveTextContent(
      'سارا۱۷:۰۰',
    );
    await user.click(within(dialog).getByRole('button', { name: 'ساختن پیام' }));
    expect(await toasts().findByText('پیام آماده ساخته شد.')).toBeInTheDocument();
    // Listed with the sellers' ones and the ticket replies.
    const row = await screen.findByRole('button', { name: 'باز کردن پیام آماده‌ی یادآوری جلسه' });
    expect(row).toHaveTextContent('در تیکت هم');
    await user.click(screen.getByRole('button', { name: 'جواب تیکت' }));
    expect(
      await screen.findByRole('button', { name: 'باز کردن پیام آماده‌ی یادآوری جلسه' }),
    ).toHaveTextContent('برای فروشنده‌ها هم');
  });

  it('says which messages are on and filters the off ones', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/founders/messages');
    const list = await screen.findByRole('region', { name: 'فهرست پیام‌های خودکار' });
    expect(
      within(list).getByRole('button', { name: 'باز کردن پیام قرارداد شما آماده است' }),
    ).toHaveTextContent('روشن');
    await user.click(screen.getByRole('button', { name: /^خاموش/ }));
    expect(
      within(list).getByRole('button', { name: 'باز کردن پیام یادآوری نهایی مشاوره حضوری' }),
    ).toHaveTextContent('خاموش');
    expect(
      within(list).queryByRole('button', { name: 'باز کردن پیام قرارداد شما آماده است' }),
    ).toBeNull();
  });

  it('shows an SMS-only message as Kavenegar text, not as an editable box', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/founders/messages');
    await user.click(
      await screen.findByRole('button', { name: 'باز کردن پیام یادآوری نهایی مشاوره حضوری' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'یادآوری نهایی مشاوره حضوری' });
    expect(
      await within(dialog).findByText(/قالب «consultation-reservation-final-reminder»/),
    ).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('متن پیام')).toBeNull();
    expect(
      within(dialog).getByRole('region', { name: 'متن پیامک (نسخه‌ای از قالب کاوه‌نگار)' }),
    ).toBeInTheDocument();
  });

  it('adds a ready ticket reply', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/founders/messages/ready');
    expect(
      await screen.findByRole('heading', { name: 'پیام‌های آماده', level: 1 }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'جواب تیکت' }));
    expect(
      await screen.findByRole('button', { name: 'باز کردن پیام آماده‌ی مدارک رسید' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'پیام تازه' }));
    const dialog = await screen.findByRole('dialog', { name: 'پیام آماده‌ی تازه' });
    await user.type(within(dialog).getByLabelText('نام پیام'), 'پیگیری');
    await user.click(within(dialog).getByRole('button', { name: 'نام مشتری' }));
    await user.click(within(dialog).getByRole('button', { name: 'ساختن پیام' }));
    expect(await toasts().findByText('پیام آماده ساخته شد.')).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'باز کردن پیام آماده‌ی پیگیری' }),
    ).toBeInTheDocument();
  });

  it("lists colleagues' own ready messages with who made each, to read only", async () => {
    // Founders > messages > ready was empty: the team's messages are each seller's own.
    addOwnReadyMessage(NIMA, 'پیگیری نیما');
    addOwnReadyMessage(REZA, 'پیگیری رضا');
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/founders/messages/ready');
    const nima = await screen.findByRole('button', { name: 'باز کردن پیام آماده‌ی پیگیری نیما' });
    expect(within(nima).getByText('ساخته‌ی نیما رستمی')).toBeInTheDocument();
    expect(within(nima).getByText('شخصی')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'باز کردن پیام آماده‌ی پیگیری رضا' }),
    ).toHaveTextContent(/ساخته‌ی رضا کامرانی/);
    expect(
      screen.getByRole('button', { name: 'باز کردن پیام آماده‌ی بعد از تماس اول' }),
    ).toHaveTextContent('ساخته‌ی مدیریت');

    // Only the colleagues' own, then only the shared ones
    const scopes = screen.getByRole('group', { name: 'پیام‌های چه کسی' });
    await user.click(within(scopes).getByRole('button', { name: 'شخصی همکاران' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /بعد از تماس اول/ })).toBeNull();
    });
    expect(screen.getByRole('button', { name: /پیگیری نیما/ })).toBeInTheDocument();
    await user.click(within(scopes).getByRole('button', { name: 'مشترک' }));
    expect(await screen.findByRole('button', { name: /بعد از تماس اول/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /پیگیری نیما/ })).toBeNull();

    // Read-only: only its maker changes it
    await user.click(within(scopes).getByRole('button', { name: 'همه' }));
    await user.click(await screen.findByRole('button', { name: /پیگیری نیما/ }));
    const dialog = await screen.findByRole('dialog', { name: 'پیگیری نیما' });
    expect(within(dialog).getByText(/فقط خودش در تنظیماتش/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /ذخیره|حذف/ })).toBeNull();

    // Ticket replies have no colleagues' own: a filtered empty list, not an error
    await user.click(within(dialog).getByRole('button', { name: 'بستن' }));
    await user.click(screen.getByRole('button', { name: 'جواب تیکت' }));
    await user.click(within(scopes).getByRole('button', { name: 'شخصی همکاران' }));
    expect(
      await screen.findByText(
        'پیام‌های شخصی همکاران فقط برای واتس‌اپ و پیامک فروشنده است، نه جواب تیکت.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('tells a failed list from an empty one, and retries', async () => {
    let fail = true;
    server.use(
      http.get('/api/messages/v1/ready/', () =>
        fail ? HttpResponse.json({ detail: 'boom' }, { status: 500 }) : HttpResponse.json([]),
      ),
    );
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/founders/messages/ready');
    const alert = await screen.findByRole('alert', {}, { timeout: 5000 });
    expect(alert).toHaveTextContent('این بخش بارگذاری نشد');
    expect(screen.queryByText('هنوز پیام آماده‌ای ساخته نشده است.')).toBeNull();
    fail = false;
    await user.click(within(alert).getByRole('button', { name: 'تلاش دوباره' }));
    expect(await screen.findByText('هنوز پیام آماده‌ای ساخته نشده است.')).toBeInTheDocument();
  });

  it('keeps people without a key out', async () => {
    loginAs(NIMA);
    const router = renderApp('/founders/messages');
    await screen.findByRole('heading', { name: /^سلام نیما، / });
    expect(router.state.location.pathname).toBe('/sales');
  });

  it('lives in the management panel, and its earlier addresses still work', async () => {
    loginAs(AMIR);
    const router = renderApp('/sales/manager/messages/ready');
    expect(
      await screen.findByRole('heading', { name: 'پیام‌های آماده', level: 1 }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/founders/messages/ready');
    const nav = screen.getAllByRole('navigation', { name: 'منوی پنل مدیریت' })[0];
    expect(nav).toBeDefined();
    expect(within(nav as HTMLElement).getByRole('link', { name: 'پیام‌ها' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav as HTMLElement).getByRole('link', { name: 'دسترسی‌ها' })).toBeInTheDocument();
  });

  it('leaves the sales manager area to sales', async () => {
    loginAs(REZA);
    const router = renderApp('/sales/manager');
    const tabs = await screen.findByRole('navigation', { name: 'بخش‌های مدیریت فروش' });
    expect(within(tabs).queryByRole('link', { name: 'پیام‌ها' })).toBeNull();
    // No messages key: no management panel either.
    await router.navigate('/founders/messages');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/sales');
    });
  });
});
