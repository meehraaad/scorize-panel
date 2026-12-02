import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Card } from '@/components/ui/Card';
import { ChoiceGroup } from '@/components/ui/Choices';
import { InvoiceCard } from '@/components/invoice/InvoiceCard';
import { type ChipTone } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { loginHref } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { publicInvoiceQuery, type PublicInvoice } from './api';
import { useMoney } from './payment/money';

/**
 * An invoice by its public link (`/pay/<token>`: the seller's SMS, the bank's return), signed out
 * or as another account (canvas D1–D3). It shows the invoice or its result; paying, receipts and
 * next steps need the login, which comes back here (with the method picked) and on to the payment
 * page. Its owner, signed in, never sees this: the route sends them to the payment page.
 */
export default function PublicInvoicePage() {
  const token = useParams().token ?? '';
  const { t } = useTranslation('contract');
  const { data } = useSuspenseQuery(publicInvoiceQuery(token));
  const { pathname, search } = useLocation();
  const login = loginHref(BASE + pathname + search);

  if (!data) return <NotFound otherAccount={false} />;
  // A seller (any active staff) checking the link they sent: the invoice as the customer sees it,
  // read only; no "wrong account" notice and no logout.
  if (data.other_account && data.staff_view)
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="info">
          <span className="flex flex-col gap-1">
            <b>{t('payment.public.previewTitle', { name: data.customer ?? '' })}</b>
            <span>{t('payment.public.previewText')}</span>
          </span>
        </Notice>
        <Invoice invoice={data} />
      </div>
    );
  // Signed in as another customer: the invoice, read only, and the way to the right account;
  // never a way to pay it from here.
  if (data.other_account)
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="info">
          <span className="flex flex-col gap-1">
            <b>{t('payment.public.otherTitle')}</b>
            <span>{t('payment.public.otherText')}</span>
          </span>
        </Notice>
        <Invoice invoice={data} />
        <Link to="/account" className={buttonClass('outline')}>
          {t('payment.missing.otherAccount')}
        </Link>
      </div>
    );

  return (
    <div className="flex flex-col gap-4" data-synthetic-checkout={data.status}>
      {data.status === 'paid' ? (
        <Paid invoice={data} login={login} />
      ) : data.status === 'failed' ? (
        <Card className="flex flex-col items-center gap-3 p-5 text-center">
          <span
            aria-hidden="true"
            className="flex size-14 items-center justify-center rounded-full bg-danger-tint text-danger"
          >
            <Icon name="alert" size={26} />
          </span>
          <h1 className="m-0 text-xl font-bold">{t('payment.failed.title')}</h1>
          <p className="m-0 text-sm leading-7 text-text-2">{t('payment.failed.refund')}</p>
        </Card>
      ) : null}
      <Invoice invoice={data} />
      {data.status !== 'paid' && (
        <div className="flex flex-col gap-2">
          {data.status === 'unpaid' && data.methods?.length ? (
            <PayIntent methods={data.methods} pathname={pathname} search={search} />
          ) : (
            <>
              <Link to={login} className={buttonClass('primary', '', 'lg', 'rounded')}>
                {data.status === 'failed'
                  ? t('payment.public.loginRetry')
                  : t('payment.public.loginPay')}
              </Link>
              <Link to={login} className={buttonClass('outline')}>
                {t('payment.public.loginReceipt')}
              </Link>
            </>
          )}
          {data.phone && (
            <p className="m-0 text-center text-[13px] leading-6 text-text-2">
              {t('payment.public.withPhone')}{' '}
              <span dir="ltr" className="font-semibold text-text">
                {data.phone}
              </span>{' '}
              {/* A seller's invoice is fixed: no code to enter after the login. */}
              {t(data.seller ? 'payment.public.loginNoteSeller' : 'payment.public.loginNote')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

type Method = 'online' | 'receipt';

/** The login's `next` is a whole site path (with `/panel`), as every other way to the login sends it. */
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/**
 * How they mean to pay, before the login (canvas "Seller invoice flow", Public): the choice rides
 * the login's return (`?method=`) to the payment page, which opens on it. Bank details only after.
 */
function PayIntent({
  methods,
  pathname,
  search,
}: {
  methods: Method[];
  pathname: string;
  search: string;
}) {
  const { t } = useTranslation('contract');
  const [intent, setIntent] = useState<Method>(methods[0] ?? 'online');
  const next = new URLSearchParams(search);
  next.set('method', intent);
  return (
    <>
      {methods.length > 1 && (
        <ChoiceGroup
          legend={t('payment.choose.title')}
          look="cards"
          value={intent}
          onChange={setIntent}
          options={methods.map((value) => ({
            value,
            label: t(`payment.choose.${value}`),
            hint: t(`payment.public.intent.${value}`),
          }))}
        />
      )}
      <Link
        to={loginHref(`${BASE}${pathname}?${next.toString()}`)}
        className={buttonClass('primary', '', 'lg', 'rounded')}
      >
        {intent === 'online' ? t('payment.public.loginPay') : t('payment.public.loginReceipt')}
      </Link>
    </>
  );
}

function Paid({ invoice, login }: { invoice: PublicInvoice; login: string }) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const money = useMoney(invoice.currency);
  return (
    <>
      <Card className="flex flex-col items-center gap-2 p-5 text-center">
        <span
          aria-hidden="true"
          className="flex size-14 items-center justify-center rounded-full bg-good-tint text-good"
        >
          <Icon name="check" size={26} />
        </span>
        <h1 className="m-0 text-xl font-bold">{t('payment.result.paid')}</h1>
        <b className="text-lg tabular-nums">{money(invoice.amount)}</b>
        {invoice.paid_at && (
          <span className="text-[13px] text-text-2">{f.dateTime(invoice.paid_at)}</span>
        )}
        {invoice.ref_id && (
          <span className="text-[13px] text-text-2">
            {t('payment.result.ref')}{' '}
            <span dir="ltr" className="font-semibold text-text">
              {f.digits(invoice.ref_id)}
            </span>
          </span>
        )}
      </Card>
      <Notice tone="info">{t('payment.public.paidLogin')}</Notice>
      <Link to={login} className={buttonClass('primary', '', 'lg', 'rounded')}>
        {t('payment.public.loginContinue')}
      </Link>
    </>
  );
}

const TONE: Record<PublicInvoice['status'], ChipTone> = {
  unpaid: 'warn',
  review: 'info',
  declined: 'danger',
  paid: 'good',
  expired: 'neutral',
  failed: 'danger',
  checking: 'info',
};

/** The invoice itself, the same card every role sees: whose and which, the amount, the lines. */
function Invoice({ invoice }: { invoice: PublicInvoice }) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const money = useMoney(invoice.currency);
  const amount = f.amountParts(invoice.amount, invoice.currency, t('start.toman'));
  const which = invoice.instalment
    ? invoice.instalment.number === 0
      ? t('installments.prepayment')
      : t('payment.public.instalmentOf', {
          n: f.number(invoice.instalment.number ?? 0),
          count: f.number(invoice.instalment.count),
        })
    : null;
  const caption = [
    which ?? t('payment.public.title'),
    invoice.seller && t('payment.public.seller', { name: invoice.seller }),
  ]
    .filter(Boolean)
    .join('، ');
  const totals = [
    ...(invoice.credit_used > 0
      ? [
          { label: t('payment.public.sum'), value: money(invoice.total + invoice.credit_used) },
          { label: t('payment.credit'), value: money(invoice.credit_used), cut: true },
        ]
      : []),
    { label: t('payment.created'), value: f.dateTime(invoice.created_at) },
  ];

  return (
    <InvoiceCard
      headingId="public-invoice"
      level={1}
      caption={caption}
      amount={amount.amount}
      unit={amount.unit}
      status={{ label: t(`payment.public.status.${invoice.status}`), tone: TONE[invoice.status] }}
      lines={invoice.items.map((item) => ({ label: item.label, amount: money(item.amount) }))}
      totals={totals}
      payable={{ label: t('payment.amount'), value: money(invoice.amount) }}
      footer={
        invoice.customer && (
          <span className="text-small text-text-2">
            {t('payment.public.for', { customer: invoice.customer })}
          </span>
        )
      }
    />
  );
}

/** Unknown link, or an invoice of another account (D3). */
function NotFound({ otherAccount }: { otherAccount: boolean }) {
  const { t } = useTranslation('contract');
  return (
    <Card className="flex flex-col items-center gap-3 p-6 text-center">
      <span
        aria-hidden="true"
        className="flex size-14 items-center justify-center rounded-full bg-neutral-tint text-text-2"
      >
        <Icon name="search" size={26} />
      </span>
      <h1 className="m-0 text-xl font-bold">{t('payment.missing.title')}</h1>
      <p className="m-0 text-sm leading-7 text-text-2">{t('payment.missing.text')}</p>
      <Link to="/payments" className={buttonClass('primary')}>
        {t('payment.missing.open')}
      </Link>
      {otherAccount && (
        <Link to="/account" className={buttonClass('outline')}>
          {t('payment.missing.otherAccount')}
        </Link>
      )}
    </Card>
  );
}
