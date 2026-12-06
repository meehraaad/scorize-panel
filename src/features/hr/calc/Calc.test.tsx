import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';

const AMIR = 6; // holds can_manage_support_staff (src/mocks/hr.ts)

describe('«حقوق و محاسبه»', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('shows my month worked out step by step once I give my password', async () => {
    const user = userEvent.setup();
    localStorage.setItem('scorize.mock.session', String(AMIR));
    renderApp('/me');
    await user.click(await screen.findByRole('button', { name: 'حقوق و محاسبه' }));
    await user.type(await screen.findByLabelText('رمز عبور'), 'password123');
    await user.click(screen.getByRole('button', { name: 'باز کردن' }));
    const score = await screen.findByRole('region', { name: 'امتیاز KPI' });
    expect(within(score).getByText('تماس موفق')).toBeInTheDocument();
    expect(within(score).getAllByText('هدف (۱۰۰٪)').length).toBeGreaterThan(0);
    expect(screen.getByRole('region', { name: 'پاداش‌ها' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'جریمه‌ها' })).toBeInTheDocument();
  });
});
