import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';

const AMIR = 6; // manages every account (src/mocks/financeSettings.ts)
const FATEMEH = 8; // reviewer: reads the settings

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
  sessionStorage.setItem(`scorize.handovers.seen.${String(id)}`, '1');
  sessionStorage.setItem(`scorize.explanations.seen.${String(id)}`, '1');
};

describe('finance settings («ارز اصلی و نرخ‌ها»)', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('asks which account in the first step of the connect popup', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/settings');
    await user.click(await screen.findByRole('button', { name: 'اتصال گوشی' }));
    const popup = await screen.findByRole('dialog', { name: 'اتصال گوشی و پیامک' });
    expect(within(popup).getByText(/مرحلهٔ ۱ از ۷/)).toBeInTheDocument();
    // Nothing goes on until an account is picked.
    expect(within(popup).getByRole('button', { name: 'بعدی' })).toBeDisabled();
    await user.click(within(popup).getByRole('radio', { name: /سامان/ }));
    await user.click(within(popup).getByRole('button', { name: 'بعدی' }));
    expect(within(popup).getByText(/سامان، فروش · مرحلهٔ ۲ از ۷/)).toBeInTheDocument();
    expect(within(popup).getByRole('heading', { name: 'نصب میانبر' })).toBeInTheDocument();
  });

  it('shows the main currency and each rate the way it reads best', async () => {
    loginAs(AMIR);
    renderApp('/finance/settings');
    expect(
      await screen.findByRole('heading', { name: 'تنظیمات مالی', level: 1 }),
    ).toBeInTheDocument();
    const rates = screen.getByRole('list', { name: 'نرخ ارزها' });
    expect(within(rates).getByText('۱۰۵٬۰۰۰ تومان = ۱ دلار')).toBeInTheDocument();
    expect(within(rates).getByText('۱ یورو = ۱٫۰۸ دلار')).toBeInTheDocument();
    expect(within(rates).getByText('هنوز نرخی نیست')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'قالب پیام بانک' })).toBeInTheDocument();
  });

  it('enters a rate, and asks again when it is far from the last one', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/settings');
    const rates = await screen.findByRole('list', { name: 'نرخ ارزها' });
    const toman = within(rates).getByText('تومان').closest('li') as HTMLElement;
    await user.click(within(toman).getByRole('button', { name: 'ثبت نرخ' }));
    await user.type(within(toman).getByLabelText('چند تومان = ۱ دلار'), '1000000');
    await user.click(within(toman).getByRole('button', { name: 'ثبت نرخ' }));
    expect(await within(toman).findByText(/خیلی فرق دارد/)).toBeInTheDocument();
    await user.clear(within(toman).getByLabelText('چند تومان = ۱ دلار'));
    await user.type(within(toman).getByLabelText('چند تومان = ۱ دلار'), '110000');
    await user.click(within(toman).getByRole('button', { name: 'ثبت نرخ' }));
    expect(await within(toman).findByText('۱۱۰٬۰۰۰ تومان = ۱ دلار')).toBeInTheDocument();
    expect(within(toman).getByText(/دستی/)).toBeInTheDocument();
    expect(toasts().getByText('نرخ ثبت شد.')).toBeInTheDocument();
  });

  it('changes the main currency', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/settings');
    await user.click(await screen.findByRole('button', { name: 'تغییر' }));
    await user.selectOptions(screen.getByLabelText('ارز اصلی'), 'toman');
    await user.click(screen.getByRole('button', { name: 'ذخیرهٔ ارز اصلی' }));
    const rates = screen.getByRole('list', { name: 'نرخ ارزها' });
    expect(await within(rates).findByText('۱ دلار = ۱۰۵٬۰۰۰ تومان')).toBeInTheDocument();
  });

  it('only reads for someone without the accounts key, and keeps the tabs she may open', async () => {
    loginAs(FATEMEH);
    renderApp('/finance/settings');
    const currency = await screen.findByRole('region', { name: 'ارز اصلی و نرخ‌ها' });
    expect(within(currency).getByText('دلار')).toBeInTheDocument();
    expect(within(currency).queryByRole('button', { name: 'تغییر' })).toBeNull();
    expect(within(currency).queryByRole('button', { name: 'ثبت نرخ' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'قالب پیام بانک' })).toBeNull();
  });
});
