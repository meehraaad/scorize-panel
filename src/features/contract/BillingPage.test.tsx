import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';

const SARA = 1; // 4 instalments: 60M and 30M paid, 45M due (invoice 501), 45M after the visa
const MARYAM = 2; // no applicant file, no payments

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('billing page («مالی»)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('shows what is left, the next instalment, every instalment and the payments', async () => {
    loginAs(SARA);
    renderApp('/billing');
    await screen.findByRole('heading', { name: 'مالی', level: 1 });

    const hero = screen.getByRole('region', { name: 'باقی‌مانده' });
    expect(hero).toHaveTextContent('۹۰٬۰۰۰٬۰۰۰ تومان');
    expect(hero).toHaveTextContent('۲ از ۴');
    expect(within(hero).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    expect(hero).toHaveTextContent('قسط ۲');
    expect(within(hero).getByRole('link', { name: 'پرداخت' })).toHaveAttribute(
      'href',
      '/payments/501',
    );

    const instalments = screen.getByRole('region', { name: 'اقساط' });
    expect(within(instalments).getAllByRole('listitem')).toHaveLength(4);

    const history = screen.getByRole('region', { name: 'پرداخت‌ها' });
    const links = within(history).getAllByRole('link');
    // Newest first: only what was paid, is in review or was declined.
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      expect.arrayContaining(['/payments/503', '/payments/504', '/payments/505', '/payments/506']),
    );
    expect(links.map((link) => link.getAttribute('href'))).not.toContain('/payments/507');
    expect(within(history).getByText('رد شد')).toBeInTheDocument();
    expect(within(history).getByText('در حال بررسی')).toBeInTheDocument();
  });

  it('without a contract shows only purchases', async () => {
    loginAs(MARYAM);
    renderApp('/billing');
    await screen.findByRole('heading', { name: 'مالی', level: 1 });
    expect(screen.queryByRole('region', { name: 'باقی‌مانده' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'اقساط' })).not.toBeInTheDocument();
    expect(screen.getByText('هنوز پرداختی ثبت نشده است.')).toBeInTheDocument();
  });

  it('is in «بیشتر» on phones', async () => {
    loginAs(SARA);
    renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: 'بیشتر' }));
    const sheet = await screen.findByRole('dialog', { name: 'بیشتر' });
    expect(within(sheet).getByRole('link', { name: 'مالی' })).toHaveAttribute('href', '/billing');
  });
});
