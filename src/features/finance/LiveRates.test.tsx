import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { queryClient } from '@/lib/api/queryClient';
import i18n from '@/lib/i18n';
import { setLiveMock } from '@/mocks/financeSettings';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';
import { onDesktop } from '@/test/viewport';

const AMIR = 6; // manages every account (src/mocks/financeSettings.ts)
const FATEMEH = 8; // reviewer: reads the rates

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
  sessionStorage.setItem(`scorize.handovers.seen.${String(id)}`, '1');
  sessionStorage.setItem(`scorize.explanations.seen.${String(id)}`, '1');
};

/** The header's pill, by the start of its name. */
const pill = () => screen.findByRole('button', { name: /^نرخ ارز: هر دلار/ });

describe('live rates (the finance header bubble)', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('shows a viewer the dollar and every currency, without a refresh', async () => {
    const user = userEvent.setup();
    onDesktop();
    loginAs(FATEMEH);
    renderApp('/finance/settings');
    const button = await pill();
    expect(button).toHaveAccessibleName(
      'نرخ ارز: هر دلار ۱۰۵٬۰۰۰ تومان. ۳۰۰ تومان بالاتر از دیروز',
    );
    await user.click(button);
    const list = await screen.findByRole('list', { name: 'نرخ ارز به تومان' });
    expect(within(list).getByText('۱۱۳٬۴۰۰ تومان')).toBeInTheDocument();
    expect(within(list).getByText('۷۶٬۶۵۰ تومان')).toBeInTheDocument();
    // No pound rate yet.
    const pound = within(list).getByText('پوند').closest('li') as HTMLElement;
    expect(within(pound).getByText('—', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /به‌روزرسانی/ })).toBeNull();
    // Esc closes it and gives focus back to the pill.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('list', { name: 'نرخ ارز به تومان' })).toBeNull();
    expect(button).toHaveFocus();
  });

  it('lets a manager refresh three times a day, then says the quota is used up', async () => {
    const user = userEvent.setup();
    onDesktop();
    loginAs(AMIR);
    // Not the settings page: its key card has the same button.
    renderApp('/finance/transactions');
    await user.click(await pill());
    for (const left of ['۳', '۲', '۱']) {
      await user.click(
        await screen.findByRole('button', {
          name: `به‌روزرسانی نرخ‌ها؛ ${left} بار دیگر برای امروز`,
        }),
      );
      expect(await toasts().findAllByText('نرخ‌ها به‌روز شد.')).not.toHaveLength(0);
    }
    expect(
      await screen.findByRole('button', { name: 'به‌روزرسانی دستی امروز تمام شد' }),
    ).toBeDisabled();
    // Before noon today's call is still to come.
    expect(
      screen.getByText(new Date().getHours() < 12 ? /^نرخ بعدی امروز ساعت/ : /^نرخ بعدی فردا ساعت/),
    ).toBeInTheDocument();
  });

  it('says so when another manager used up the day first (429), and reads the count again', async () => {
    const user = userEvent.setup();
    onDesktop();
    loginAs(AMIR);
    renderApp('/finance/transactions');
    await user.click(await pill());
    await screen.findByRole('button', { name: /به‌روزرسانی نرخ‌ها/ });
    // Meanwhile another manager used the last one.
    setLiveMock({ block: 'day' });
    await user.click(screen.getByRole('button', { name: /به‌روزرسانی نرخ‌ها/ }));
    expect(await toasts().findByText('سهم به‌روزرسانی امروز تمام شد.')).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'به‌روزرسانی دستی امروز تمام شد' }),
    ).toBeDisabled();
  });

  it("says when the month's refreshes are used up", async () => {
    const user = userEvent.setup();
    onDesktop();
    loginAs(AMIR);
    renderApp('/finance/transactions');
    await user.click(await pill());
    await screen.findByRole('button', { name: /به‌روزرسانی نرخ‌ها/ });
    setLiveMock({ block: 'month' });
    await user.click(screen.getByRole('button', { name: /به‌روزرسانی نرخ‌ها/ }));
    expect(await toasts().findByText('سهم به‌روزرسانی این ماه تمام شد.')).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'به‌روزرسانی دستی این ماه تمام شد' }),
    ).toBeDisabled();
  });

  it('dates a currency Navasan stopped pricing, under its price', async () => {
    const user = userEvent.setup();
    onDesktop();
    setLiveMock({ staleCurrency: 'eur' });
    loginAs(FATEMEH);
    renderApp('/finance/transactions');
    await user.click(await pill());
    const list = await screen.findByRole('list', { name: 'نرخ ارز به تومان' });
    const euro = within(list).getByText('یورو').closest('li') as HTMLElement;
    expect(within(euro).getByText(/^نرخِ /)).toBeInTheDocument();
    const dollar = within(list).getByText('دلار').closest('li') as HTMLElement;
    expect(within(dollar).queryByText(/^نرخِ /)).toBeNull();
  });

  it('tells an unchanged rate from an unknown change', async () => {
    const user = userEvent.setup();
    onDesktop();
    loginAs(FATEMEH);
    server.use(
      http.get('/api/finance/v1/rates/live/', async () => {
        const { live } = await import('@/mocks/financeSettings');
        const body = live();
        body.rates = body.rates.map((rate) =>
          rate.currency === 'usd'
            ? { ...rate, change: 0 }
            : rate.currency === 'eur'
              ? { ...rate, change: null }
              : rate,
        );
        return HttpResponse.json(body);
      }),
    );
    renderApp('/finance/transactions');
    const button = await pill();
    expect(button).toHaveAccessibleName('نرخ ارز: هر دلار ۱۰۵٬۰۰۰ تومان. بدون تغییر از دیروز');
    await user.click(button);
    const list = await screen.findByRole('list', { name: 'نرخ ارز به تومان' });
    const row = (name: string) => within(list).getByText(name).closest('li') as HTMLElement;
    expect(within(row('دلار')).getByText('بدون تغییر از دیروز')).toBeInTheDocument();
    expect(within(row('یورو')).getByText('تغییر نامعلوم')).toBeInTheDocument();
    expect(within(row('دلار کانادا')).getByText(/بالاتر از دیروز/)).toBeInTheDocument();
  });

  it('warns a manager why the last call failed, and offers to try again', async () => {
    const user = userEvent.setup();
    onDesktop();
    setLiveMock({ status: 'failing', error: 'unauthorized', error_at: new Date().toISOString() });
    loginAs(AMIR);
    // Not the settings page: its key card says the same.
    renderApp('/finance/transactions');
    const button = await pill();
    expect(button).toHaveAccessibleName(/دریافت نرخ ناموفق بود$/);
    await user.click(button);
    const popup = await screen.findByRole('region', { name: 'نرخ ارز به تومان' });
    expect(await within(popup).findByRole('alert')).toHaveTextContent(/کلید نوسان نامعتبر است/);
    expect(within(popup).getByRole('button', { name: /به‌روزرسانی نرخ‌ها/ })).toHaveTextContent(
      'دوباره امتحان کن (۳)',
    );
  });

  it('tells a viewer only that the rates are old when a call failed', async () => {
    const user = userEvent.setup();
    onDesktop();
    setLiveMock({ status: 'failing', error: 'unauthorized', error_at: new Date().toISOString() });
    loginAs(FATEMEH);
    renderApp('/finance/settings');
    await user.click(await pill());
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/آخرین دریافت نرخ ناموفق بود/);
    expect(alert).not.toHaveTextContent(/کلید/);
  });

  it('marks old rates for everyone', async () => {
    const user = userEvent.setup();
    onDesktop();
    setLiveMock({ status: 'stale' });
    loginAs(FATEMEH);
    renderApp('/finance/settings');
    const button = await pill();
    expect(button).toHaveAccessibleName(/نرخ‌ها قدیمی‌اند$/);
    await user.click(button);
    expect(await screen.findByText(/بیش از ۳۶ ساعت/)).toBeInTheDocument();
  });

  it('reminds a manager to renew the key on its day, with the way to the settings', async () => {
    const user = userEvent.setup();
    onDesktop();
    setLiveMock({ remindOn: new Date().toISOString().slice(0, 10) });
    loginAs(AMIR);
    renderApp('/finance/transactions');
    const button = await pill();
    expect(button).toHaveAccessibleName(/موعد تمدید کلید نرخ ارز رسیده$/);
    await user.click(button);
    expect(await screen.findByText(/موعد تمدید کلید نوسان رسیده/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'تنظیمات مالی' })).toHaveAttribute(
      'href',
      '/finance/settings#rate-key',
    );
  });

  it('hides the bubble when the server has no key', async () => {
    setLiveMock({ status: 'not_configured' });
    loginAs(AMIR);
    renderApp('/finance/settings');
    expect(await screen.findByRole('heading', { name: 'تنظیمات مالی', level: 1 })).toBeVisible();
    expect(await screen.findByText(/روی این سرور تنظیم نشده/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^نرخ ارز: هر دلار/ })).toBeNull();
  });

  it('opens a sheet on a phone', async () => {
    const user = userEvent.setup();
    loginAs(FATEMEH);
    renderApp('/finance/settings');
    await user.click(await pill());
    const sheet = await screen.findByRole('dialog', { name: 'نرخ ارز به تومان' });
    expect(within(sheet).getByText('۱۰۵٬۰۰۰ تومان')).toBeInTheDocument();
  });
});

describe('the key card, the read-only rates and the live handover rate', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('shows the key card to managers only', async () => {
    loginAs(FATEMEH);
    renderApp('/finance/settings');
    await screen.findByRole('list', { name: 'نرخ ارزها' });
    expect(screen.queryByRole('region', { name: 'کلید نرخ ارز (نوسان)' })).toBeNull();
  });

  it('lets a manager fetch the first rates from the key card, with no bubble yet', async () => {
    const user = userEvent.setup();
    setLiveMock({ noRates: true });
    loginAs(AMIR);
    renderApp('/finance/settings');
    const card = await screen.findByRole('region', { name: 'کلید نرخ ارز (نوسان)' });
    expect(screen.queryByRole('button', { name: /^نرخ ارز: هر دلار/ })).toBeNull();
    await user.click(await within(card).findByRole('button', { name: /به‌روزرسانی نرخ‌ها/ }));
    expect(await toasts().findAllByText('نرخ‌ها به‌روز شد.')).not.toHaveLength(0);
    expect(await pill()).toBeInTheDocument();
  });

  it('follows a reminder date moved elsewhere while the draft is untouched', async () => {
    loginAs(AMIR);
    setLiveMock({ remindOn: '2027-02-24' });
    renderApp('/finance/settings');
    const card = await screen.findByRole('region', { name: 'کلید نرخ ارز (نوسان)' });
    const save = within(card).getByRole('button', { name: 'ذخیرهٔ تاریخ' });
    expect(save).toBeDisabled();
    // Another manager set it.
    setLiveMock({ remindOn: '2027-03-10' });
    await queryClient.invalidateQueries({ queryKey: ['finance', 'settings'] });
    await waitFor(() => {
      expect(
        within(card).getByRole('button', { name: 'پاک کردن یادآوری تمدید کلید' }),
      ).toBeVisible();
    });
    expect(save).toBeDisabled();
  });

  it('saves the key renewal reminder', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    setLiveMock({ remindOn: '2027-02-24' });
    renderApp('/finance/settings');
    const card = await screen.findByRole('region', { name: 'کلید نرخ ارز (نوسان)' });
    expect(within(card).getByText('به‌روزرسانی دستی امروز: ۳ مانده')).toBeInTheDocument();
    const save = within(card).getByRole('button', { name: 'ذخیرهٔ تاریخ' });
    expect(save).toBeDisabled();
    await user.click(
      await within(card).findByRole('button', { name: 'پاک کردن یادآوری تمدید کلید' }),
    );
    await user.click(save);
    expect(await toasts().findByText('تاریخ یادآوری ذخیره شد.')).toBeInTheDocument();
    await waitFor(() => {
      expect(save).toBeDisabled();
    });
  });

  it('shows the rates from Navasan, with nothing to type and no templates card', async () => {
    loginAs(AMIR);
    renderApp('/finance/settings');
    const rates = await screen.findByRole('list', { name: 'نرخ ارزها' });
    expect(within(rates).getByText('۱ یورو = ۱٫۰۸ دلار')).toBeInTheDocument();
    expect(within(rates).queryByRole('button', { name: 'ثبت نرخ' })).toBeNull();
    // The bank-SMS templates have their own tab.
    expect(screen.queryByRole('region', { name: 'قالب پیامک بانک‌ها' })).toBeNull();
  });

  it('starts a dollar handover from the live rate, not counted as a change', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/accounts?view=accounts');
    await user.click(await screen.findByRole('button', { name: 'انتقال' }));
    const dialog = await screen.findByRole('dialog', { name: 'انتقال' });
    await user.selectOptions(
      within(dialog).getByLabelText('از حساب'),
      'صندوق دفتر، امیر عابدی · دلار',
    );
    await user.selectOptions(within(dialog).getByLabelText('به'), 'صندوق مریم، مریم صادقی · دلار');
    const rate = within(dialog).getByLabelText('نرخ هر دلار به تومان (اختیاری)');
    expect(rate).toHaveValue('105,000');
    expect(within(dialog).getByText(/از نرخ زنده \(.*\) پر شد/)).toBeInTheDocument();
  });

  it('starts no handover rate from old or failing rates', async () => {
    const user = userEvent.setup();
    setLiveMock({ status: 'failing', error: 'network', error_at: new Date().toISOString() });
    loginAs(AMIR);
    renderApp('/finance/accounts?view=accounts');
    await user.click(await screen.findByRole('button', { name: 'انتقال' }));
    const dialog = await screen.findByRole('dialog', { name: 'انتقال' });
    await user.selectOptions(
      within(dialog).getByLabelText('از حساب'),
      'صندوق دفتر، امیر عابدی · دلار',
    );
    await user.selectOptions(within(dialog).getByLabelText('به'), 'صندوق مریم، مریم صادقی · دلار');
    expect(within(dialog).getByLabelText('نرخ هر دلار به تومان (اختیاری)')).toHaveValue('');
    expect(within(dialog).queryByText(/از نرخ زنده/)).toBeNull();
  });

  it('keeps the handover rate first read, even when the rates are read again', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    let sent: unknown;
    server.use(
      http.post('/api/finance/v1/handovers/', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ detail: 'stop here' }, { status: 400 });
      }),
    );
    renderApp('/finance/accounts?view=accounts');
    await user.click(await screen.findByRole('button', { name: 'انتقال' }));
    const dialog = await screen.findByRole('dialog', { name: 'انتقال' });
    await user.selectOptions(
      within(dialog).getByLabelText('از حساب'),
      'صندوق دفتر، امیر عابدی · دلار',
    );
    await user.selectOptions(within(dialog).getByLabelText('به'), 'صندوق مریم، مریم صادقی · دلار');
    const rate = within(dialog).getByLabelText('نرخ هر دلار به تومان (اختیاری)');
    expect(rate).toHaveValue('105,000');
    // The dollar moved meanwhile.
    server.use(
      http.get('/api/finance/v1/rates/live/', async () => {
        const { live } = await import('@/mocks/financeSettings');
        const body = live();
        body.rates = body.rates.map((rate) =>
          rate.currency === 'usd' ? { ...rate, toman: 120_000 } : rate,
        );
        return HttpResponse.json(body);
      }),
    );
    await queryClient.refetchQueries({ queryKey: ['finance', 'rates', 'live'] });
    expect(rate).toHaveValue('105,000');
    await user.type(within(dialog).getByLabelText('مبلغ'), '10');
    await user.click(within(dialog).getByRole('button', { name: 'ثبت انتقال' }));
    await waitFor(() => {
      expect(sent).toMatchObject({ rate: 105_000 });
    });
  });

  it('shows foreign accounts and cash in tomans too, never a toman one', async () => {
    loginAs(AMIR);
    renderApp('/finance/accounts?view=accounts');
    const dollars = await screen.findByRole('region', { name: 'دلار نقد' });
    expect(within(dollars).getByText(/≈ .* تومان/)).toBeInTheDocument();
    const tomans = screen.queryByRole('region', { name: 'تومان نقد' });
    if (tomans) expect(within(tomans).queryByText(/≈ .* تومان/)).toBeNull();
  });
});
