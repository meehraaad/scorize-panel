import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getResponse, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { handlers } from '@/mocks/handlers';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';

const NIMA = 3;
const ERFAN = '/sales/customers/105';
/** Approved, waiting for his signature (src/mocks/handoff.ts, src/mocks/agreement.ts). */
const KIAN = '/sales/customers/112';

describe('sales customer, contract and instalments', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
    localStorage.setItem('scorize.mock.session', String(NIMA));
  });

  it('hands an instalment’s cash to a box; its holder confirms it', async () => {
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money`);
    const card = await screen.findByRole('region', { name: 'قسط‌های قرارداد' });
    await user.click(within(card).getByRole('button', { name: 'پرداخت قسط دوم' }));
    await user.click(within(card).getByRole('radio', { name: 'نقدی' }));
    const boxes = await within(card).findByRole('group', { name: 'به کدام صندوق تحویل می‌دهید؟' });
    // The seller's own box first: confirmed at once.
    expect(within(boxes).getByRole('radio', { name: /صندوق نیما/ })).toBeChecked();
    await user.click(within(boxes).getByRole('radio', { name: /صندوق دفتر مرکزی/ }));
    expect(within(card).getByText(/سارا محمدی یک کار تازه می‌گیرد/)).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'تحویل نقدی قسط دوم به صندوق' }));
    expect(
      await toasts().findByText('نقد به صندوق تحویل شد و منتظر تأیید سارا محمدی است.'),
    ).toBeInTheDocument();
    expect(await within(card).findByText('رسید منتظر بررسی')).toBeInTheDocument();
  });

  it('cash the customer declared stays cash: the seller only picks the box', async () => {
    server.use(
      http.get('/api/sales/v1/customers/:id/payments/', async ({ request }) => {
        const answer = await getResponse(handlers, request);
        const data = (await answer?.json()) as {
          instalments: { payment: Record<string, unknown> | null }[];
        };
        return HttpResponse.json({
          ...data,
          instalments: data.instalments.map((row, index) =>
            index === 1 && row.payment
              ? {
                  ...row,
                  payment: {
                    ...row.payment,
                    cash: { currency: 'IRT', amount: 40_000_000, at: '2026-12-10T09:00:00Z' },
                  },
                }
              : row,
          ),
        });
      }),
    );
    const user = userEvent.setup();
    renderApp(`${ERFAN}/money`);
    const card = await screen.findByRole('region', { name: 'قسط‌های قرارداد' });
    expect(within(card).getByText('مشتری گفته نقدی داده')).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'پرداخت قسط دوم' }));
    expect(within(card).getByText(/فقط خود مشتری می‌تواند آن را پس بگیرد/)).toBeInTheDocument();
    expect(within(card).getByRole('radio', { name: 'آنلاین' })).toBeDisabled();
    expect(within(card).getByRole('radio', { name: 'کارت‌به‌کارت' })).toBeDisabled();
    expect(within(card).getByRole('radio', { name: 'نقدی' })).toBeChecked();
    await user.click(
      await within(card).findByRole('button', { name: 'تحویل نقدی قسط دوم به صندوق' }),
    );
    expect(
      await toasts().findByText('نقد در صندوق شما ثبت شد و قسط پرداخت شد.'),
    ).toBeInTheDocument();
  });

  it('an approved contract waits for a signature; the seller picks the code or paper', async () => {
    const user = userEvent.setup();
    renderApp(`${KIAN}/money`);
    const contract = await screen.findByRole('region', { name: 'ایتالیا' });
    expect(within(contract).getByText('منتظر امضا')).toBeInTheDocument();
    expect(within(contract).getByText('مبلغ قرارداد')).toBeInTheDocument();
    const steps = within(contract).getByRole('list', { name: 'مسیر قرارداد' });
    expect(within(steps).getByText('امضا').closest('li')).toHaveAttribute('aria-current', 'step');
    expect(
      within(contract).getByRole('heading', { name: 'قرارداد آماده‌ی امضاست' }),
    ).toBeInTheDocument();

    // On paper: at the office is saved at once; by post waits for the address.
    await user.click(within(contract).getByRole('radio', { name: 'چاپ و امضای کاغذی' }));
    expect(await toasts().findByText('روش امضا ثبت شد.')).toBeInTheDocument();
    await user.click(within(contract).getByRole('radio', { name: 'امضا با پست' }));
    await user.click(within(contract).getByRole('button', { name: 'ثبت روش امضا' }));
    expect(
      within(contract).getByText('نشانی را بنویسید تا قرارداد به آن پست شود.'),
    ).toBeInTheDocument();

    // The code: the customer signs in their panel (the seller's own code entry is off).
    await user.click(within(contract).getByRole('button', { name: 'امضا با کد به‌جای کاغذ' }));
    expect(within(contract).getByRole('radio', { name: 'امضا با کد پیامکی' })).toBeChecked();
    expect(
      await within(contract).findByText(/مشتری آن را در پنل خودش وارد می‌کند/),
    ).toBeInTheDocument();
  });

  it('at the office: the signed scan moves the contract on to the prepayment', async () => {
    // His prepayment not paid yet.
    server.use(
      http.get('/api/sales/v1/customers/:id/payments/', async ({ request }) => {
        const answer = await getResponse(handlers, request);
        const data = (await answer?.json()) as { instalments: { number: number }[] };
        return HttpResponse.json({
          ...data,
          instalments: data.instalments.map((row) =>
            row.number === 0 ? { ...row, state: 'due' } : row,
          ),
        });
      }),
    );
    const user = userEvent.setup();
    renderApp(`${KIAN}/money`);
    const contract = await screen.findByRole('region', { name: 'ایتالیا' });
    await user.click(within(contract).getByRole('radio', { name: 'چاپ و امضای کاغذی' }));
    await user.upload(
      await within(contract).findByLabelText('قرارداد امضاشده'),
      new File(['%PDF-1.4'], 'signed.pdf', { type: 'application/pdf' }),
    );
    expect(
      await within(contract).findByRole('heading', { name: 'قرارداد امضا شد' }),
    ).toBeInTheDocument();
    const needs = within(contract).getByRole('list', { name: 'چه چیزی قرارداد را فعال می‌کند' });
    expect(within(needs).getByText('با اسکن کاغذی')).toBeInTheDocument();
    expect(within(needs).getByText(/هنوز ثبت نشده/)).toBeInTheDocument();
    expect(within(contract).queryByRole('radio', { name: 'چاپ و امضای کاغذی' })).toBeNull();
    // «Record the prepayment» opens it among the instalments.
    await user.click(within(contract).getByRole('button', { name: 'ثبت پیش‌پرداخت' }));
    const instalments = screen.getByRole('region', { name: 'قسط‌های قرارداد' });
    expect(
      await within(instalments).findByRole('group', { name: /روش پرداخت/ }),
    ).toBeInTheDocument();
  });
});
