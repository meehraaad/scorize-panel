import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';

const MARYAM = 611; // a seller holding two accounts with two unexplained withdrawals
const NIMA = 3; // a seller holding none

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('the withdrawal popup', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('asks the holder in whatever panel they open, one at a time', async () => {
    const user = userEvent.setup();
    loginAs(MARYAM);
    renderApp('/');
    const popup = await screen.findByRole('dialog', { name: 'این پول برای چه بود؟' });
    expect(within(popup).getByText('۱ از ۲ برداشت منتظر توضیح شما')).toBeInTheDocument();
    await user.click(within(popup).getByText('هزینه‌های دفتری'));
    await user.type(within(popup).getByLabelText('یک خط توضیح'), 'کاغذ');
    await user.click(within(popup).getByRole('button', { name: 'ثبت توضیح' }));
    expect(await toasts().findByText(/برداشت بعدی را نشان می‌دهیم/)).toBeInTheDocument();
    // The next one opens in a fresh sheet; it fits a manual expense: «همین هزینه است؟» first.
    expect(await screen.findByText('۲ از ۲ برداشت منتظر توضیح شما')).toBeInTheDocument();
    const next = screen.getByRole('dialog', { name: 'این پول برای چه بود؟' });
    await user.click(within(next).getByRole('button', { name: 'بله، همین است' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'این پول برای چه بود؟' })).toBeNull();
    });
  });

  it('«بعداً» closes it for the session', async () => {
    const user = userEvent.setup();
    loginAs(MARYAM);
    renderApp('/');
    const popup = await screen.findByRole('dialog', { name: 'این پول برای چه بود؟' });
    await user.click(within(popup).getByRole('button', { name: 'بعداً' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'این پول برای چه بود؟' })).toBeNull();
    });
    cleanup();
    renderApp('/');
    await screen.findByRole('main');
    expect(screen.queryByRole('dialog', { name: 'این پول برای چه بود؟' })).toBeNull();
  });

  it('never shows for someone with nothing to explain', async () => {
    loginAs(NIMA);
    renderApp('/');
    await screen.findByRole('main');
    expect(screen.queryByRole('dialog', { name: 'این پول برای چه بود؟' })).toBeNull();
  });
});
