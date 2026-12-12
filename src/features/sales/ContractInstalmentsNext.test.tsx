import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { SIGN_CODE } from '@/mocks/agreement';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';

// Not in Django yet (docs/backend-changes.md CI1, CI2): switch them on.
vi.mock('@/lib/applicant/onServer', async (original) => {
  const { ON_SERVER } = await original<{ ON_SERVER: Record<string, boolean> }>();
  return { ON_SERVER: { ...ON_SERVER, salesSignCode: true, instalmentShortcut: true } };
});

const NIMA = 3;
const ERFAN = '/sales/customers/105';
const KIAN = '/sales/customers/112';

describe('sales customer, signing with the code and exact transfers', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
    localStorage.setItem('scorize.mock.session', String(NIMA));
  });

  it('signs with the code the customer reads out, beside the seller', async () => {
    const user = userEvent.setup();
    renderApp(`${KIAN}/money`);
    const contract = await screen.findByRole('region', { name: 'ایتالیا' });
    await user.click(within(contract).getByRole('radio', { name: 'امضا با کد پیامکی' }));
    expect(await toasts().findByText('روش امضا ثبت شد.')).toBeInTheDocument();
    await user.click(within(contract).getByRole('button', { name: /فرستادن کد به/ }));
    await user.type(await within(contract).findByLabelText(/کدی که به/), SIGN_CODE);
    await user.click(within(contract).getByRole('button', { name: 'امضای قرارداد' }));
    expect(await toasts().findByText('قرارداد امضا شد.')).toBeInTheDocument();
    expect(
      await within(contract).findByRole('heading', { name: 'قرارداد امضا شد' }),
    ).toBeInTheDocument();
    expect(within(contract).getByText(/با کد پیامکی ·/)).toBeInTheDocument();
  });

  it('makes an exact amount for a transfer to an account whose bank SMS are read', async () => {
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money`);
    const card = await screen.findByRole('region', { name: 'قسط‌های قرارداد' });
    await user.click(within(card).getByRole('button', { name: 'پرداخت قسط دوم' }));
    await user.click(within(card).getByRole('radio', { name: 'کارت‌به‌کارت' }));
    expect(within(card).getByText('شناسایی خودکار')).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'ساختن مبلغ دقیق' }));
    expect(
      await toasts().findByText('مبلغ دقیق آماده است؛ آن را برای مشتری بفرستید.'),
    ).toBeInTheDocument();
    const exact = await within(card).findByRole('group', { name: 'مبلغ دقیق برای واریز' });
    expect(within(exact).getByText(/پیامک‌های بانک تا .* بررسی می‌شوند/)).toBeInTheDocument();
    expect(within(exact).getByRole('button', { name: 'کپی مبلغ' })).toBeInTheDocument();
    // Another account: its receipt instead.
    await user.click(within(card).getByRole('radio', { name: /حساب دوم/ }));
    expect(within(card).getByRole('form', { name: 'رسید قسط دوم' })).toBeInTheDocument();
  });
});
