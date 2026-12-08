import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';

const AMIR = 6; // holds the HR and pay keys (src/mocks/hr.ts)

type User = ReturnType<typeof userEvent.setup>;

/** «کارکنان» › «افزودن», on one of its five actions. */
async function openAdd(user: User, kind?: RegExp) {
  await user.click(await screen.findByRole('button', { name: 'افزودن' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'افزودن' }));
  if (kind) await user.click(dialog.getByRole('radio', { name: kind }));
  return dialog;
}

describe('«افزودن»: five actions with a preview first', () => {
  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('scorize.mock.session', String(AMIR));
    await i18n.changeLanguage('fa');
  });

  it('adds a KPI for a position, once', async () => {
    const user = userEvent.setup();
    renderApp('/hr/staff');
    let dialog = await openAdd(user);
    await user.click(dialog.getByRole('radio', { name: 'یک یا چند سمت' }));
    await user.click(await dialog.findByRole('checkbox', { name: /کارشناس فروش/ }));
    expect(await dialog.findByText(/^برای کارشناس فروش: «قراردادهای/)).toBeInTheDocument();
    const button = await dialog.findByRole('button', { name: 'افزودن شاخص' });
    await waitFor(() => expect(button).toBeEnabled());
    expect(dialog.getAllByText(/^سهم /).length).toBeGreaterThan(0);
    await user.click(button);
    expect(await toasts().findByText(/^ثبت شد؛/)).toBeInTheDocument();

    // The same KPI for the same position: the preview says the group has it, and save waits
    dialog = await openAdd(user);
    await user.click(dialog.getByRole('radio', { name: 'یک یا چند سمت' }));
    await user.click(await dialog.findByRole('checkbox', { name: /کارشناس فروش/ }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('این گروه‌ها همین را دارند');
    expect(dialog.getByRole('button', { name: 'افزودن شاخص' })).toBeDisabled();
  });

  it('adds a reward and a penalty rule and shows each person’s effect', async () => {
    const user = userEvent.setup();
    renderApp('/hr/staff');
    let dialog = await openAdd(user, /^قانون جریمه/);
    expect(
      await dialog.findByText(/^برای همه‌ی کارکنان: هر واحد «روزهای دیرکرد»/),
    ).toBeInTheDocument();
    const penalty = await dialog.findByRole('button', { name: 'افزودن قانون جریمه' });
    await waitFor(() => expect(penalty).toBeEnabled());
    await user.click(penalty);
    expect(await toasts().findByText(/^ثبت شد؛/)).toBeInTheDocument();

    dialog = await openAdd(user, /^قانون پاداش/);
    await user.click(dialog.getByRole('radio', { name: 'چند نفر' }));
    await user.click(await dialog.findByRole('checkbox', { name: 'علی رضایی' }));
    const reward = await dialog.findByRole('button', { name: 'افزودن قانون پاداش' });
    await waitFor(() => expect(reward).toBeEnabled());
    expect(dialog.getByText('علی رضایی', { selector: 'span' })).toBeInTheDocument();
    await user.click(reward);
    expect(await toasts().findByText(/^ثبت شد؛/)).toBeInTheDocument();
  });

  it('saves only what the preview shows, and a second save of the same lines is refused', async () => {
    const user = userEvent.setup();
    renderApp('/hr/staff');
    let dialog = await openAdd(user, /^پاداش، جریمه یا مساعده/);
    await user.click(dialog.getByRole('radio', { name: 'چند نفر' }));
    await user.click(await dialog.findByRole('checkbox', { name: 'علی رضایی' }));
    await user.type(dialog.getByLabelText('مبلغ برای هر نفر (تومان)'), '500000');
    // Typed but not previewed yet: save waits
    const button = dialog.getByRole('button', { name: /^افزودن به فیش/ });
    expect(button).toBeDisabled();
    await waitFor(() => expect(button).toBeEnabled());
    expect(dialog.getByText('+۵۰۰٬۰۰۰')).toBeInTheDocument();
    await user.click(button);
    expect(await toasts().findByText('روی فیش‌ها ثبت شد.')).toBeInTheDocument();

    dialog = await openAdd(user, /^پاداش، جریمه یا مساعده/);
    await user.click(dialog.getByRole('radio', { name: 'چند نفر' }));
    await user.click(await dialog.findByRole('checkbox', { name: 'علی رضایی' }));
    await user.type(dialog.getByLabelText('مبلغ برای هر نفر (تومان)'), '500000');
    const again = dialog.getByRole('button', { name: /^افزودن به فیش/ });
    await waitFor(() => expect(again).toBeEnabled());
    await user.click(again);
    expect(await dialog.findByRole('alert')).toHaveTextContent('همین الان ثبت شد');
    // The form keeps what was typed
    expect(dialog.getByLabelText('مبلغ برای هر نفر (تومان)')).toHaveValue('500,000');
  });

  it('pays an advance back in instalments', async () => {
    const user = userEvent.setup();
    renderApp('/hr/staff');
    const dialog = await openAdd(user, /^پاداش، جریمه یا مساعده/);
    await user.click(dialog.getByRole('radio', { name: 'مساعده' }));
    await user.click(dialog.getByRole('radio', { name: 'چند نفر' }));
    await user.click(await dialog.findByRole('checkbox', { name: 'علی رضایی' }));
    await user.type(dialog.getByLabelText('مبلغ برای هر نفر (تومان)'), '9000000');
    await user.click(dialog.getByRole('switch', { name: /برگشت در قسط/ }));
    expect(await dialog.findByText('−۳٬۰۰۰٬۰۰۰ × ۳')).toBeInTheDocument();
    const button = dialog.getByRole('button', { name: 'ثبت مساعده‌ی قسطی' });
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);
    expect(await toasts().findByText(/^مساعده ثبت شد/)).toBeInTheDocument();
  });

  it('changes salaries from a day, sending the salaries it previewed', async () => {
    const user = userEvent.setup();
    renderApp('/hr/staff');
    const dialog = await openAdd(user, /^تغییر حقوق/);
    await user.click(dialog.getByRole('radio', { name: 'چند نفر' }));
    await user.click(await dialog.findByRole('checkbox', { name: 'علی رضایی' }));
    await user.click(dialog.getByRole('radio', { name: 'کل حقوق' }));
    await user.type(dialog.getByLabelText('درصد (منفی برای کم کردن)'), '10');
    const button = dialog.getByRole('button', { name: 'ثبت تغییر حقوق' });
    await waitFor(() => expect(button).toBeEnabled());
    expect(dialog.getByText(/ ← /)).toBeInTheDocument();
    await user.click(button);
    expect(await toasts().findByText('تغییر حقوق ثبت شد.')).toBeInTheDocument();
  });
});
