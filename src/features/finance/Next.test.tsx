import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { queryClient } from '@/lib/api/queryClient';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';
import { splitProfit } from './closeSplit';
import { closeQuery, partnersQuery, type CloseData, type Partner } from './nextApi';
import { parsePercent } from './percent';

const AMIR = 6; // every key, a superuser (src/mocks/handlers.ts)
const FATEMEH = 8; // reads the reports only
const CLOSE_PATH = '/finance/close/1405-08';
const closeKey = closeQuery('1405-08').queryKey;
const REVIEW = 'پیش‌نویس به‌روز را بازبینی کردم';

function refreshReserve(reserve: number) {
  act(() => {
    queryClient.setQueryData(
      closeKey,
      (draft: CloseData | undefined) =>
        draft && {
          ...draft,
          items: [],
          reserve_percent: String(reserve),
          split: splitProfit(draft.figures?.profit ?? 0, reserve, draft.shares ?? {}),
        },
    );
  });
}

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
  // The once-a-session popups (withdrawals to explain, handovers) stay out of these tests.
  sessionStorage.setItem(`scorize.explanations.seen.${String(id)}`, '1');
  sessionStorage.setItem(`scorize.handovers.seen.${String(id)}`, '1');
};

describe('the finance redesign’s next phases', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('splits the profit: the reserve first, whole units, the rest to the reserve', () => {
    expect(splitProfit(1001, 20, { 1: '50', 2: '50' })).toEqual({
      reserve: 201,
      distributable: 800,
      partners: { 1: 400, 2: 400 },
    });
    expect(splitProfit(-5, 20, { 1: '100' }).partners).toEqual({});
  });

  it('uses exact hundredths for the reserve and partner percentages', () => {
    expect(splitProfit(1_000_000, 0, { 1: '16.06', 2: '83.94' })).toEqual({
      reserve: 0,
      distributable: 1_000_000,
      partners: { 1: 160_600, 2: 839_400 },
    });
    expect(splitProfit(1_000_000, 16.06, { 1: '100' }).reserve).toBe(160_600);
  });

  it('distinguishes an explicit zero from invalid reserve text', () => {
    expect(parsePercent('۱۲٫۵')).toBe(1250);
    expect(parsePercent('.۵')).toBe(50);
    expect(parsePercent('٠')).toBe(0);
    for (const bad of ['', ' ', '-1', '۱۲a', '12.123', '100.01', '1e1'])
      expect(parsePercent(bad)).toBeNull();
  });

  it('shows the net worth and the holdings, and adds one', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/accounts?view=all');
    // One page: the money, its net worth in a line, and the holdings under it.
    expect(await screen.findByText('ارزش خالص شرکت')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'نقد در دست ما' })).toBeInTheDocument();
    expect(await screen.findByText('سکهٔ امامی')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /ثبت دارایی/ }));
    const dialog = await screen.findByRole('dialog', { name: 'ثبت دارایی' });
    await user.type(within(dialog).getByLabelText('عنوان'), 'ودیعهٔ رهن دفتر');
    await user.type(within(dialog).getByLabelText('مبلغ'), '3000000000');
    await user.click(within(dialog).getByRole('button', { name: 'ثبت دارایی' }));
    expect(await toasts().findByText('دارایی ثبت شد.')).toBeInTheDocument();
    expect(await screen.findByText('ودیعهٔ رهن دفتر')).toBeInTheDocument();
  });

  it('keeps an account holder on the accounts view', async () => {
    localStorage.setItem('scorize.mock.session', '7');
    renderApp('/finance/accounts?view=all');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText('ارزش خالص شرکت')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'ذخیره‌ها' })).toBeNull();
  });

  it('closes a month once its open item is settled, then shows what was booked', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp(CLOSE_PATH);
    const items = await screen.findByRole('region', { name: '۲. باز مانده‌ها' });
    const close = screen.getByRole('button', { name: /و ثبت پرداخت‌ها/ });
    expect(close).toBeDisabled();
    await user.click(within(items).getByRole('button', { name: 'به ماه بعد برو' }));
    expect(await within(items).findByText(/به ماه بعد رفت/)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /و ثبت پرداخت‌ها/ })).toBeEnabled();
    });
    const reserve = screen.getByLabelText('درصد ذخیره');
    await user.clear(reserve);
    expect(close).toBeDisabled();
    await user.type(reserve, '۱۲٫۵');
    expect(close).toBeEnabled();
    expect(screen.getAllByLabelText('مبلغ')[0]).toHaveValue('10,500');
    await user.clear(reserve);
    await user.type(reserve, '20');
    await user.click(screen.getByRole('button', { name: /و ثبت پرداخت‌ها/ }));
    expect(await toasts().findByText(/بسته شد/)).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'پرداخت‌های ثبت‌شده' })).toBeInTheDocument();
  });

  it('keeps edits on their partner when a reopened payout disappears', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp(CLOSE_PATH);
    await waitFor(() => expect(screen.getAllByLabelText('مبلغ')[1]).toHaveValue('672,000,000'));
    const [first] = screen.getAllByLabelText('مبلغ');
    if (!first) throw new Error('Missing first payout');
    await user.clear(first);
    await user.type(first, '123');
    expect(first).toHaveValue('123');
    queryClient.setQueryData(
      closeQuery('1405-08').queryKey,
      (draft) => draft && { ...draft, state: 'reopened' as const, paid: { 1: 9600 } },
    );
    await waitFor(() => expect(screen.getAllByLabelText('مبلغ')).toHaveLength(1));
    expect(screen.getByLabelText('مبلغ')).toHaveValue('672,000,000');
  });

  it('closes with the new server reserve when the field is untouched', async () => {
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    server.use(
      http.post('*/api/finance/v1/closes/1405-08/close/', async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ state: 'closed', payouts: 2 });
      }),
    );
    loginAs(AMIR);
    renderApp(CLOSE_PATH);
    const reserve = await screen.findByLabelText('درصد ذخیره');
    expect(reserve).toHaveValue('20');

    refreshReserve(30);
    await waitFor(() => expect(reserve).toHaveValue('30'));
    expect(screen.queryByRole('button', { name: REVIEW })).toBeNull();
    const close = screen.getByRole('button', { name: /و ثبت پرداخت‌ها/ });
    await waitFor(() => expect(close).toBeEnabled());
    await user.click(close);
    expect(await toasts().findByText(/بسته شد/)).toBeInTheDocument();
    expect(bodies).toMatchObject([
      {
        reserve_percent: '30',
        legs: [
          { partner: 1, amount: 8_400 },
          { partner: 2, amount: 588_000_000 },
        ],
      },
    ]);
  });

  it.each(['reserve', 'payout'])('requires review after a refresh with a %s edit', async (edit) => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp(CLOSE_PATH);
    const reserve = await screen.findByLabelText('درصد ذخیره');
    const close = screen.getByRole('button', { name: /و ثبت پرداخت‌ها/ });
    refreshReserve(20);
    await waitFor(() => expect(close).toBeEnabled());
    if (edit === 'reserve') {
      await user.clear(reserve);
      await user.type(reserve, '25');
    } else {
      const [payout] = screen.getAllByLabelText('مبلغ');
      if (!payout) throw new Error('Missing first payout');
      await user.clear(payout);
      await user.type(payout, '123');
    }

    refreshReserve(30);
    const review = await screen.findByRole('button', { name: REVIEW });
    expect(reserve).toHaveValue(edit === 'reserve' ? '25' : '30');
    expect(close).toBeDisabled();
    expect(screen.getByText(/پیش‌فرض ذخیره اکنون ۳۰٪ است/)).toBeInTheDocument();
    await user.click(review);
    expect(close).toBeEnabled();
  });

  it('lets a reader see a close but not make it', async () => {
    loginAs(FATEMEH);
    renderApp(CLOSE_PATH);
    expect(await screen.findByText('فقط صاحبان شرکت ماه را می‌بندند.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'به ماه بعد برو' })).toBeNull();
  });

  it('saves partners’ shares only when they add up to 100', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/settings/partners');
    const form = await screen.findByRole('region', { name: 'سهم‌های تازه از یک ماه به بعد' });
    const save = within(form).getByRole('button', { name: 'ثبت سهم‌ها' });
    expect(save).toBeEnabled();
    const first = within(form).getByLabelText('مهراد');
    await user.clear(first);
    await user.type(first, '50');
    expect(save).toBeDisabled();
    const second = within(form).getByLabelText('حسین');
    await user.clear(second);
    await user.type(second, '50');
    await user.click(save);
    expect(await toasts().findByText('سهم‌ها ثبت شد.')).toBeInTheDocument();
  });

  it('saves localized decimal shares using an exact total and rejects invalid input', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/settings/partners');
    const form = await screen.findByRole('region', { name: 'سهم‌های تازه از یک ماه به بعد' });
    const thirdPartner: Partner = {
      id: 3,
      name: 'مینا',
      role: 'partner',
      user: null,
      preference: [],
      is_active: true,
    };
    act(() => {
      queryClient.setQueryData(
        partnersQuery.queryKey,
        (data) =>
          data && {
            ...data,
            partners: [...data.partners, thirdPartner],
          },
      );
    });
    const first = within(form).getByLabelText('مهراد');
    const second = within(form).getByLabelText('حسین');
    const third = await within(form).findByLabelText('مینا');
    const save = within(form).getByRole('button', { name: 'ثبت سهم‌ها' });
    await user.clear(third);
    expect(third).toBeInvalid();
    expect(save).toBeDisabled();

    await user.clear(first);
    await user.type(first, '۳۲٫۱۲');
    await user.clear(second);
    await user.type(second, '٣٣٫٣٣');
    await user.type(third, '34,551');
    expect(third).toBeInvalid();
    expect(save).toBeDisabled();
    await user.type(third, '{Backspace}');
    expect(save).toBeEnabled();
    await user.click(save);
    expect(await toasts().findByText('سهم‌ها ثبت شد.')).toBeInTheDocument();
  });

  it('pastes a missed SMS: reads it first, then saves it', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/accounts/2');
    await user.click(await screen.findByRole('button', { name: 'پیامک جاافتاده را بچسبانید' }));
    const dialog = await screen.findByRole('dialog', { name: 'پیامک جاافتاده را بچسبانید' });
    await user.type(
      within(dialog).getByLabelText(/متن پیامک/),
      'بانک سامان{enter}واریز:85,000,000{enter}حساب:*0981',
    );
    await user.click(within(dialog).getByRole('button', { name: 'بخوان' }));
    const read = await screen.findByRole('dialog', { name: 'این خوانده شد' });
    expect(within(read).getByText(/۸٬۵۰۰٬۰۰۰/)).toBeInTheDocument();
    await user.click(within(read).getByRole('button', { name: 'ثبت پیامک' }));
    expect(await toasts().findByText('پیامک ثبت شد و اختلاف با بانک بسته شد.')).toBeInTheDocument();
  });
});
