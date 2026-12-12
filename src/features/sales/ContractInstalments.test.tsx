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
    expect(within(card).queryByRole('radio', { name: 'آنلاین' })).not.toBeInTheDocument();
    expect(within(card).queryByRole('radio', { name: 'کارت‌به‌کارت' })).not.toBeInTheDocument();
    await user.click(
      await within(card).findByRole('button', { name: 'تحویل نقدی قسط دوم به صندوق' }),
    );
    expect(
      await toasts().findByText('نقد در صندوق شما ثبت شد و قسط پرداخت شد.'),
    ).toBeInTheDocument();
  });

  it('an approved contract shows what activates it, and the seller picks how it is signed', async () => {
    const user = userEvent.setup();
    renderApp(`${KIAN}/money`);
    const hero = await screen.findByRole('region', {
      name: 'قرارداد تأیید شد و منتظر امضای مشتری است',
    });
    const checks = within(hero).getByRole('list', { name: 'چه چیزی قرارداد را فعال می‌کند' });
    expect(within(checks).getByText('هنوز امضا نشده')).toBeInTheDocument();
    expect(within(checks).getByText('پیش‌پرداخت پرداخت نشده')).toBeInTheDocument();
    const steps = within(hero).getByRole('list', { name: 'مسیر قرارداد' });
    expect(within(steps).getByText('امضا').closest('li')).toHaveAttribute('aria-current', 'step');

    const signing = screen.getByRole('region', { name: 'امضای قرارداد' });
    // By post needs the address.
    await user.click(within(signing).getByRole('radio', { name: /امضا با پست/ }));
    await user.click(within(signing).getByRole('button', { name: 'ثبت روش امضا' }));
    expect(
      within(signing).getByText('نشانی را بنویسید تا قرارداد به آن پست شود.'),
    ).toBeInTheDocument();
    // The code: the customer signs in their panel (the seller's own code entry is off).
    await user.click(within(signing).getByRole('radio', { name: /امضا با کد پیامکی/ }));
    await user.click(within(signing).getByRole('button', { name: 'ثبت روش امضا' }));
    expect(await toasts().findByText('روش امضا ثبت شد.')).toBeInTheDocument();
    expect(
      await within(signing).findByText(/مشتری کد امضا را در پنل خودش می‌گیرد/),
    ).toBeInTheDocument();
    expect(within(hero).getByText('امضا با کد پیامکی')).toBeInTheDocument();
  });

  it('at the office: the signed scan moves the contract on to the prepayment', async () => {
    const user = userEvent.setup();
    renderApp(`${KIAN}/money`);
    const signing = await screen.findByRole('region', { name: 'امضای قرارداد' });
    await user.click(within(signing).getByRole('radio', { name: /امضا در دفتر/ }));
    await user.click(within(signing).getByRole('button', { name: 'ثبت روش امضا' }));
    await user.upload(
      await within(signing).findByLabelText('قرارداد امضاشده'),
      new File(['%PDF-1.4'], 'signed.pdf', { type: 'application/pdf' }),
    );
    expect(
      await screen.findByRole('region', { name: 'قرارداد امضا شد و منتظر پیش‌پرداخت است' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'امضای قرارداد' })).not.toBeInTheDocument();
  });
});
