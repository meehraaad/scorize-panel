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
    await user.click(await screen.findByRole('link', { name: 'حقوق و محاسبه' }));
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
      http.get('/api/hr/v1/pay-rules/:id/versions/', () => HttpResponse.json({ versions: [rule] })),
      http.post('/api/hr/v1/pay-rules/', async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ ...sent, id: 901 }, { status: 201 });
      }),
    );
    renderApp('/hr/staff/3');
    await user.click(await screen.findByRole('button', { name: 'حقوق و محاسبه' }));
    const penalties = await screen.findByRole('region', { name: 'جریمه‌ها' });
    expect(within(penalties).getByText('جریمه‌ی تاخیر')).toBeInTheDocument();
    await user.click(within(penalties).getByRole('button', { name: /^تغییر «/ }));

    const dialog = await screen.findByRole('dialog');
    const only = within(dialog).getByRole('radio', { name: /^فقط / });
    expect(only).toBeChecked();
    await user.type(within(dialog).getByLabelText(/^دلیل/), 'توافق جدا');
    // Save waits for Django's preview of exactly this change
    expect(await within(dialog).findByRole('region', { name: /^اثرش روی/ })).toBeInTheDocument();
    const save = within(dialog).getByRole('button', { name: /^ذخیره برای/ });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);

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

describe('phase 5: the calculation and the change sheet', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  const key = ({ year, month }: { year: number; month: number }) =>
    `${String(year)}-${String(month).padStart(2, '0')}`;

  /** The person page's month with `change` applied to its pay payload. */
  const overview = (change: (pay: Record<string, unknown>) => void) =>
    http.get('/api/hr/v1/staff/:id/overview/', async ({ request }) => {
      const original = await getResponse(hrPayHandlers, request);
      const body = (await original?.json()) as { pay?: Record<string, unknown> };
      if (body.pay) change(body.pay);
      return HttpResponse.json(body);
    });

  it('numbers every step, says when there are no KPIs and never prints «−۰»', async () => {
    const user = userEvent.setup();
    localStorage.setItem('scorize.mock.session', String(AMIR));
    server.use(
      overview((pay) => {
        pay.kpis = [];
        pay.score = null;
      }),
    );
    renderApp('/hr/staff/3');
    await user.click(await screen.findByRole('button', { name: 'حقوق و محاسبه' }));
    const score = await screen.findByRole('region', { name: 'امتیاز KPI' });
    expect(within(score).getByText(/شاخصی تعریف نشده/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'کسورات و خالص' })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('−۰');
  });

  it('counts the coming changes in a tile that leads to them', async () => {
    const user = userEvent.setup();
    localStorage.setItem('scorize.mock.session', String(AMIR));
    const next = payMonth(1);
    const starts = `${String(next.year)}-${String(next.month).padStart(2, '0')}`;
    server.use(
      overview((pay) => {
        pay.changes = [
          {
            kind: 'kpi',
            id: 1,
            name: 'تماس موفق',
            starts,
            before: { target: 80 },
            after: { target: 100, worst: 0 },
          },
          {
            kind: 'kpi',
            id: 2,
            name: 'قرارداد',
            starts,
            before: { target: 4 },
            after: { target: 5, worst: 0 },
          },
        ];
      }),
    );
    renderApp('/hr/staff/3');
    await user.click(await screen.findByRole('button', { name: 'حقوق و محاسبه' }));
    const tile = await screen.findByRole('link', { name: /^۲ تغییر از / });
    expect(tile).toHaveAttribute('href', '#calc-changes');
    expect(tile).toHaveTextContent(/تغییرهای/);
    expect(document.getElementById('calc-changes')).toHaveTextContent('تماس موفق');
  });

  it('saves a KPI share for that person and sends no weight', async () => {
    const user = userEvent.setup();
    localStorage.setItem('scorize.mock.session', String(AMIR));
    const kpi = {
      id: 950,
      name: 'قراردادهای بسته‌شده',
      metric: 'manual',
      params: {},
      direction: 'higher',
      target: 8,
      worst: 0,
      cap: 100,
      weight: 2,
      unit: 'قرارداد',
      trial: false,
      scope: 'position',
      position: 1,
      team: null,
      staff: null,
      starts: null,
      ends: null,
      replaces: null,
      reason: '',
    };
    let sent: Record<string, unknown> | null = null;
    server.use(
      overview((pay) => {
        pay.kpis = [{ ...kpi, detail: null }];
      }),
      http.get('/api/hr/v1/staff/:id/pay/', () =>
        HttpResponse.json({
          kpis: [{ ...kpi, share: 50, reach: 4 }],
          rules: [],
          everyone: 18,
          first_open: key(payMonth(0)),
        }),
      ),
      http.get('/api/hr/v1/kpis/:id/versions/', () => HttpResponse.json({ versions: [kpi] })),
      http.post('/api/hr/v1/kpis/', async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ ...sent, id: 951 }, { status: 201 });
      }),
    );
    renderApp('/hr/staff/3');
    await user.click(await screen.findByRole('button', { name: 'حقوق و محاسبه' }));
    const score = await screen.findByRole('region', { name: 'امتیاز KPI' });
    await user.click(within(score).getByRole('button', { name: /^تغییر «/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByText(/۴ نفر/).length).toBeGreaterThan(0);
    const share = within(dialog).getByLabelText(/سهم در امتیاز کل/);
    await user.clear(share);
    await user.type(share, '40');
    expect(within(dialog).getByText(/= ۱۰۰٪/)).toBeInTheDocument();
    const save = within(dialog).getByRole('button', { name: /^ذخیره برای/ });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);
    await waitFor(() => expect(sent).not.toBeNull());
    expect(sent).toMatchObject({
      scope: 'person',
      staff: 3,
      replaces: 950,
      share: 40,
      share_for: 3,
    });
    expect(sent).not.toHaveProperty('weight');
  });

  it('starts from the first open month and says a paid month is refused', async () => {
    const user = userEvent.setup();
    localStorage.setItem('scorize.mock.session', String(AMIR));
    const next = payMonth(1);
    const rule = {
      id: 960,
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
      overview((pay) => {
        pay.rules = [{ ...rule, month_amount: null }];
      }),
      http.get('/api/hr/v1/staff/:id/pay/', () =>
        HttpResponse.json({
          kpis: [],
          rules: [{ ...rule, reach: 18 }],
          everyone: 18,
          first_open: key(next),
        }),
      ),
      http.get('/api/hr/v1/pay-rules/:id/versions/', () => HttpResponse.json({ versions: [rule] })),
      http.post('/api/hr/v1/pay-rules/', async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ detail: 'paid', code: 'month_closed' }, { status: 409 });
      }),
    );
    renderApp('/hr/staff/3');
    await user.click(await screen.findByRole('button', { name: 'حقوق و محاسبه' }));
    const penalties = await screen.findByRole('region', { name: 'جریمه‌ها' });
    await user.click(within(penalties).getByRole('button', { name: /^تغییر «/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByText(/۱۸ نفر/).length).toBeGreaterThan(0);
    const save = within(dialog).getByRole('button', { name: /^ذخیره برای/ });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);
    await waitFor(() => expect(sent).not.toBeNull());
    expect(sent).toMatchObject({ starts: key(next) });
    expect(
      await screen.findByText('این ماه پرداخت شده و دیگر عوض نمی‌شود؛ ماه بعدی را انتخاب کنید.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('adds a one-off for that person from «افزودن به …»', async () => {
    const user = userEvent.setup();
    localStorage.setItem('scorize.mock.session', String(AMIR));
    renderApp('/hr/staff/3');
    await user.click(await screen.findByRole('button', { name: 'حقوق و محاسبه' }));
    await user.click(await screen.findByRole('button', { name: '+ یک‌باره' }));
    const dialog = await screen.findByRole('dialog', { name: 'افزودن' });
    expect(
      await within(dialog).findByRole('radio', { name: /پاداش، جریمه یا مساعده/ }),
    ).toBeChecked();
  });
});
