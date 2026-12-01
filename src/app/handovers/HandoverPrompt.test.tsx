import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { seedTakenFromOffice } from '@/mocks/financeCash';
import { toasts } from '@/test/toasts';

const MARYAM = 611; // holds a dollar box; Amir handed her $2,000 (src/mocks/financeCash.ts)
const NIMA = 3; // holds none
const AMIR = 6; // superuser, holds the office box

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('the handover popup', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('asks the receiver after the withdrawals, and accepting moves the money', async () => {
    const user = userEvent.setup();
    loginAs(MARYAM);
    renderApp('/');
    // Her withdrawals ask first; «بعداً» there, then the cash.
    const withdrawals = await screen.findByRole('dialog', { name: 'این پول برای چه بود؟' });
    await user.click(within(withdrawals).getByRole('button', { name: 'بعداً' }));
    const popup = await screen.findByRole('dialog', { name: 'پول را گرفتید؟' });
    expect(within(popup).getByText(/امیر عابدی .* به شما تحویل داد/)).toBeInTheDocument();
    await user.click(within(popup).getByRole('button', { name: 'دریافت کردم' }));
    expect(await toasts().findByText(/به صندوق شما آمد/)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'پول را گرفتید؟' })).toBeNull();
    });
  });

  it('«نگرفتم» calls it off', async () => {
    const user = userEvent.setup();
    loginAs(MARYAM);
    sessionStorage.setItem(`scorize.explanations.seen.${String(MARYAM)}`, '1');
    renderApp('/');
    const popup = await screen.findByRole('dialog', { name: 'پول را گرفتید؟' });
    await user.click(within(popup).getByRole('button', { name: 'دریافت نکردم' }));
    const confirm = within(popup).getByRole('group', { name: /پول به دستتان نرسیده/ });
    await user.click(within(confirm).getByRole('button', { name: 'دریافت نکردم' }));
    expect(await toasts().findByText('تحویل لغو شد و پولی جابه‌جا نشد.')).toBeInTheDocument();
  });

  it('asks the giver when the receiver recorded it out of their box', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    sessionStorage.setItem(`scorize.explanations.seen.${String(AMIR)}`, '1');
    // Maryam records $300 taken out of Amir's office box into hers: Amir confirms it, not she.
    seedTakenFromOffice();
    renderApp('/');
    const popup = await screen.findByRole('dialog', { name: 'این پول را دادید؟' });
    expect(
      within(popup).getByText(/مریم صادقی ثبت کرده که .* از صندوق شما گرفته/),
    ).toBeInTheDocument();
    expect(within(popup).getByRole('button', { name: 'تحویل دادم' })).toBeInTheDocument();
    expect(within(popup).getByRole('button', { name: 'تحویل ندادم' })).toBeInTheDocument();
    await user.click(within(popup).getByRole('button', { name: 'تحویل دادم' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'این پول را دادید؟' })).toBeNull();
    });
  });

  it('never shows for someone handed nothing', async () => {
    loginAs(NIMA);
    renderApp('/');
    await screen.findByRole('main');
    expect(screen.queryByRole('dialog', { name: 'پول را گرفتید؟' })).toBeNull();
  });
});
