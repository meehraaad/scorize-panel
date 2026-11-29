import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';

const AMIR = 6; // superuser: every expense key, holds the Mellat account (src/mocks/financeOutgoing.ts)
const FATEMEH = 8; // finance reviewer, no expense key

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('money out («خروجی‌ها»)', () => {
  beforeEach(async () => {
    localStorage.clear();
    // The once-a-session popup (src/app/explanations) stays out of these page tests.
    sessionStorage.setItem('scorize.explanations.seen.6', '1');
    await i18n.changeLanguage('fa');
  });

  it('lists the withdrawals waiting for an explanation first', async () => {
    loginAs(AMIR);
    renderApp('/finance/outgoing');
    expect(await screen.findByRole('heading', { name: 'خروجی‌ها', level: 1 })).toBeInTheDocument();
    const list = screen.getByRole('list');
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText(/صاحب حساب: امیر عابدی/)).toBeInTheDocument();
    expect(within(list).getByText(/همین هزینه است؟ خرید پذیرایی جلسه/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^نیاز به توضیح\s*۲/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const view = screen.getByRole('group', { name: 'نمای خروجی‌ها' });
    await userEvent.setup().click(within(view).getByRole('button', { name: 'همه' }));
    await waitFor(() => {
      expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(5);
    });
    expect(screen.getByText('اجارهٔ آذر دفتر', { exact: false })).toBeInTheDocument();
  });

  it('explains a withdrawal with a category and one line', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/outgoing');
    await user.click(await screen.findByRole('button', { name: /^توضیح، −۲۵۰٬۰۰۰/ }));
    const dialog = await screen.findByRole('dialog', { name: 'این پول برای چه بود؟' });
    const save = within(dialog).getByRole('button', { name: 'ثبت توضیح' });
    expect(save).toBeDisabled();
    await user.click(within(dialog).getByText('هزینه‌های دفتری'));
    await user.type(within(dialog).getByLabelText('یک خط توضیح'), 'کاغذ و کارتریج');
    await user.click(save);
    expect(await toasts().findByText(/توضیح ثبت شد/)).toBeInTheDocument();
    await waitFor(() => {
      expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(1);
    });
  });

  it('links a withdrawal to the manual expense booked for it', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/outgoing');
    await user.click(await screen.findByRole('button', { name: /^بررسی، / }));
    const dialog = await screen.findByRole('dialog', { name: 'این پول برای چه بود؟' });
    expect(within(dialog).getByText('خرید پذیرایی جلسه')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'بله، همین است' }));
    expect(await toasts().findByText(/دوبار شمرده نمی‌شود/)).toBeInTheDocument();
  });

  it('says so when a colleague explained it first', async () => {
    server.use(
      http.post('/api/finance/v1/outgoing/:id/explain/', () =>
        HttpResponse.json({ detail: 'Conflict.', code: 'explained' }, { status: 409 }),
      ),
    );
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/outgoing');
    await user.click(await screen.findByRole('button', { name: /^توضیح، / }));
    const dialog = await screen.findByRole('dialog', { name: 'این پول برای چه بود؟' });
    await user.click(within(dialog).getByText('اجاره'));
    await user.type(within(dialog).getByLabelText('یک خط توضیح'), 'اجاره');
    await user.click(within(dialog).getByRole('button', { name: 'ثبت توضیح' }));
    expect(await toasts().findByText(/همکارتان همین حالا توضیحش را داد/)).toBeInTheDocument();
  });

  it('offers the waiting withdrawal when a manual expense has its amount', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/outgoing');
    await user.click(await screen.findByRole('button', { name: 'ثبت هزینه' }));
    const dialog = await screen.findByRole('dialog', { name: 'ثبت هزینه' });
    await user.type(within(dialog).getByLabelText('عنوان'), 'شیرینی');
    await user.selectOptions(within(dialog).getByLabelText('از حساب'), '1');
    await user.type(within(dialog).getByLabelText('مبلغ'), '250000');
    await user.click(within(dialog).getByText('هزینه‌های دفتری'));
    await user.click(within(dialog).getByRole('button', { name: 'ثبت هزینه' }));
    expect(await within(dialog).findByText('پیامک همین برداشت آمده؟')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'همان است' }));
    expect(await toasts().findByText('هزینه ثبت شد.')).toBeInTheDocument();
  });

  it('shows an expense with its history', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/outgoing?tab=all&source=manual');
    const row = (await screen.findByText(/کاغذ و کارتریج/)).closest('li') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: /^جزئیات/ }));
    const dialog = await screen.findByRole('dialog', { name: 'هزینه' });
    await user.clear(within(dialog).getByLabelText('عنوان'));
    await user.type(within(dialog).getByLabelText('عنوان'), 'کارتریج');
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره' }));
    expect(await toasts().findByText('تغییرها ذخیره شد.')).toBeInTheDocument();
  });

  it('keeps people without an expense key out', async () => {
    loginAs(FATEMEH);
    renderApp('/finance/outgoing');
    expect(
      await screen.findByRole('heading', { name: 'بررسی رسیدها', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'خروجی‌ها' })).toBeNull();
  });
});
