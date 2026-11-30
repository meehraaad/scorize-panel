import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';

const AMIR = 6; // superuser: reads the report and explains gaps (src/mocks/financeFlow.ts)
const FATEMEH = 8; // the reports key only: reads, can't explain

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('balance check («گردش و مغایرت»)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('shows an open gap with the messages between its two balances', async () => {
    loginAs(FATEMEH);
    renderApp('/finance/flow');
    expect(
      await screen.findByRole('heading', { name: 'گردش حساب‌ها', level: 1 }),
    ).toBeInTheDocument();
    const gap = screen.getByRole('region', { name: /۱٬۲۰۰٬۰۰۰ تومان رفته که پیامکش نیامده/ });
    const chain = within(gap).getByRole('list', { name: 'پیامک‌های بانک، به ترتیب' });
    // The last balance that fitted, a deposit, a withdrawal, what it should have been, the bank's figure.
    expect(within(chain).getAllByRole('listitem')).toHaveLength(5);
    expect(within(chain).getByText('باید می‌شد')).toBeInTheDocument();
    expect(within(gap).getByText(/صاحب حساب، مریم صادقی، خبر دارد/)).toBeInTheDocument();
    // Fatemeh reads; only the holder or an account manager explains.
    expect(within(gap).queryByRole('button', { name: 'توضیح اختلاف' })).not.toBeInTheDocument();
    expect(screen.getByText('با بانک می‌خواند')).toBeInTheDocument();
    expect(screen.getByText('بانک مانده نمی‌فرستد؛ مقایسه ممکن نیست')).toBeInTheDocument();
    expect(screen.getByText(/جابه‌جایی بین حساب‌های خودمان/)).toBeInTheDocument();
  });

  it('keeps each currency apart', async () => {
    const user = userEvent.setup();
    loginAs(FATEMEH);
    renderApp('/finance/flow');
    const currencies = await screen.findByRole('group', { name: 'واحد پول' });
    await user.click(within(currencies).getByRole('button', { name: /دلار/ }));
    expect(await screen.findByText('پیامک بانک ندارد؛ فقط دفتر خودمان')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /پیامکش نیامده/ })).not.toBeInTheDocument();
    expect(screen.queryByText('با بانک می‌خواند')).not.toBeInTheDocument();
  });

  it('explains a gap with a reason', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/flow');
    await user.click(await screen.findByRole('button', { name: 'توضیح اختلاف' }));
    const dialog = await screen.findByRole('dialog', { name: 'توضیح اختلاف' });
    expect(within(dialog).getByText(/۱٬۲۰۰٬۰۰۰ تومان کم/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'ثبت توضیح' }));
    expect(within(dialog).getByText('چند کلمه دلیل بنویسید.')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('دلیل'), 'کارمزد ساتنا که پیامک ندارد');
    await user.click(within(dialog).getByRole('button', { name: 'ثبت توضیح' }));
    expect(await toasts().findByText('توضیح ثبت شد.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'توضیح اختلاف' })).not.toBeInTheDocument();
    });
    expect(
      screen.getByText(/اختلاف توضیح داده شد: «کارمزد ساتنا که پیامک ندارد»، امیر عابدی/),
    ).toBeInTheDocument();
  });
});
