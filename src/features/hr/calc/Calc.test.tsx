import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getResponse, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { hrPayHandlers } from '@/mocks/hrPay';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { payMonth } from '../pay/api';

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

describe('«تغییر» on a person’s «حقوق و محاسبه»', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('changes a group rule for that person only, from this month, with a reason', async () => {
    const user = userEvent.setup();
    localStorage.setItem('scorize.mock.session', String(AMIR));
    const rule = {
      id: 900,
      name: 'جریمه‌ی تاخیر',
      scope: 'all',
      position: null,
      team: null,
      staff: null,
      effect: 'penalty',
      basis: 'kpi',
      kpi: null,
      calculator: '',
      method: 'per_unit',
      steps: [],
      amount: 50000,
      above: 0,
      minimum: null,
      amount_unit: 'toman',
      pooled: false,
      trial: false,
      starts: null,
      ends: null,
      replaces: null,
      reason: '',
    };
    let sent: Record<string, unknown> | null = null;
    server.use(
      http.get('/api/hr/v1/staff/:id/overview/', async ({ request }) => {
        const original = await getResponse(hrPayHandlers, request);
        const body = (await original?.json()) as { pay?: Record<string, unknown> };
        if (body.pay) body.pay.rules = [{ ...rule, month_amount: null }];
        return HttpResponse.json(body);
      }),
      http.get('/api/hr/v1/staff/:id/pay/', () => HttpResponse.json({ kpis: [], rules: [rule] })),
      http.get('/api/hr/v1/pay-rules/:id/versions/', () =>
        HttpResponse.json({ versions: [rule] }),
      ),
      http.post('/api/hr/v1/pay-rules/', async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ ...sent, id: 901 }, { status: 201 });
      }),
    );
    renderApp('/hr/staff/3');
    await user.click(await screen.findByRole('button', { name: 'حقوق و محاسبه' }));
    const penalties = await screen.findByRole('region', { name: 'جریمه‌ها' });
    expect(within(penalties).getByText('جریمه‌ی تاخیر')).toBeInTheDocument();
    await user.click(within(penalties).getByRole('button', { name: 'تغییر' }));

    const dialog = await screen.findByRole('dialog');
    const only = within(dialog).getByRole('radio', { name: /^فقط / });
    expect(only).toBeChecked();
    await user.type(within(dialog).getByLabelText(/^دلیل/), 'توافق جدا');
    await user.click(within(dialog).getByRole('button', { name: /^ذخیره برای/ }));

    await waitFor(() => expect(sent).not.toBeNull());
    const { year, month } = payMonth(0);
    expect(sent).toMatchObject({
      scope: 'person',
      staff: 3,
      replaces: 900,
      reason: 'توافق جدا',
      starts: `${String(year)}-${String(month).padStart(2, '0')}`,
      ends: null,
      amount: 50000,
    });
  });
});
