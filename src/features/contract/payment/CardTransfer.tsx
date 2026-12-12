import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { useFormat } from '@/lib/i18n/useFormat';
import { paymentQuery, type PaymentData } from '../api';
import { useMinutesLeft } from './money';
import { Dock } from './parts';

/** How often the page asks whether the bank's SMS paid it. */
const CHECK_EVERY_MS = 8_000;

/**
 * Card transfer with its own amount (canvas "Customer invoice payment redesign", card transfer):
 * the exact amount with its last digits in plum and where they come from (the invoice plus the
 * person's own code), then the card to pay into and how long the amount is held. «واریز کردم»
 * turns it to the waiting state. The finance phones forward each bank SMS; the one with this exact
 * amount pays the invoice, and the page turns to the result by itself. A receipt is still there
 * when nothing arrives.
 */
export function CardTransfer({
  payment,
  backing,
  onBack,
  onReceipt,
}: {
  payment: PaymentData;
  backing: boolean;
  onBack: () => void;
  onReceipt: () => void;
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const left = useMinutesLeft(payment);
  // Fills the page's own cache: once paid, the page shows the result instead of this screen.
  useQuery({ ...paymentQuery(payment.id), refetchInterval: CHECK_EVERY_MS });
  const [sent, setSent] = useState(false);
  const { bank } = payment;
  const hold =
    left === null
      ? null
      : left > 120 && payment.expires_at
        ? t('payment.transfer.holdUntil', { date: f.dateTime(payment.expires_at) })
        : t('payment.transfer.holdMinutes', { minutes: f.number(left) });
  const holdLine = hold && (
    <span className="flex items-center gap-1.5 text-small text-text-2">
      <Icon name="clock" size={15} className="flex-none" />
      {hold}
    </span>
  );

  return (
    <>
      <button
        type="button"
        onClick={onBack}
        disabled={backing}
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-small text-text-2 disabled:opacity-50"
      >
        <Icon name="chevronStart" size={16} />
        {t('payment.transfer.back')}
      </button>
      <PageHeader title={t('payment.transfer.title')} />
      {bank.changed_at && (
        <Notice tone="info">
          {t('payment.receipt.changed', { date: f.date(bank.changed_at) })}
        </Notice>
      )}

      {sent ? (
        <section
          role="status"
          className="flex flex-col items-center gap-3 py-6 text-center lg:mx-auto lg:w-full lg:max-w-[440px]"
        >
          <span
            aria-hidden="true"
            className="size-16 animate-spin rounded-full border-[3px] border-line-2 border-t-primary motion-reduce:animate-none"
          />
          <b className="mt-3 text-title font-semibold">{t('payment.transfer.waiting')}</b>
          <p className="m-0 max-w-[320px] text-body leading-7 text-text-2">
            {t('payment.transfer.waitingText', { amount: f.number(payment.amount) })}
          </p>
          {holdLine}
          <Dock>
            <Button size="lg" shape="rounded" variant="outline" onClick={() => setSent(false)}>
              {t('payment.transfer.details')}
            </Button>
            {payment.receipt_allowed && (
              <button
                type="button"
                onClick={onReceipt}
                className="min-h-11 text-small font-semibold text-primary-text"
              >
                {t('payment.transfer.receipt')}
              </button>
            )}
          </Dock>
        </section>
      ) : (
        <div className="flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-x-20">
          <section aria-labelledby="transfer-amount" className="flex flex-col gap-5">
            <span className="flex flex-col gap-2">
              <span id="transfer-amount" className="text-small text-text-2">
                {t('payment.transfer.step1')}
              </span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Amount amount={payment.amount} />
                <span className="text-lead text-text-2">{t('payment.transfer.unit')}</span>
                <CopyButton
                  text={String(payment.amount)}
                  label={t('payment.transfer.copyAmount')}
                />
              </span>
            </span>
            <dl className="m-0 flex flex-col border-t border-hair">
              <div className="flex min-h-12 items-center justify-between gap-3 border-b border-hair text-body">
                <dt className="text-text-2">{t('payment.transfer.base')}</dt>
                <dd className="m-0 tabular-nums">
                  {f.number(payment.amount - payment.transfer_extra)}
                </dd>
              </div>
              <div className="flex min-h-12 items-center justify-between gap-3 border-b border-hair text-body">
                <dt className="text-text-2">{t('payment.transfer.tail')}</dt>
                <dd dir="ltr" className="m-0 font-semibold text-primary-text tabular-nums">
                  {`+${f.number(payment.transfer_extra)}`}
                </dd>
              </div>
            </dl>
            <p className="m-0 text-small leading-6 text-text-2">{t('payment.transfer.exact')}</p>
          </section>

          <section aria-labelledby="transfer-card" className="flex flex-col gap-4">
            <h2 id="transfer-card" className="m-0 text-small font-semibold text-text-2">
              {t('payment.transfer.to')}
            </h2>
            <div className="flex aspect-[1.7] flex-col justify-between gap-3 rounded-[22px] p-5 shadow-[inset_0_0_0_1px_var(--line-2)]">
              <span className="flex items-center justify-between gap-2">
                <span className="text-body font-semibold">{bank.bank}</span>
                <CopyButton
                  text={bank.card.replace(/\s/g, '')}
                  label={t('payment.transfer.copyCard')}
                />
              </span>
              <span
                dir="ltr"
                className="text-center text-lead font-medium tracking-[.08em] tabular-nums"
              >
                {f.digits(bank.card)}
              </span>
              <span className="text-small text-text-2">
                {t('payment.transfer.holder', { name: bank.holder })}
              </span>
            </div>
            {holdLine}
            <Dock>
              <Button size="lg" shape="rounded" onClick={() => setSent(true)}>
                {t('payment.transfer.sent')}
              </Button>
            </Dock>
          </section>
        </div>
      )}
    </>
  );
}

/** The amount, left to right like the banking app shows it, its last three digits in plum. */
function Amount({ amount }: { amount: number }) {
  const f = useFormat();
  const text = f.number(amount);
  // Under 1,000 there's no group to point at: the whole amount is the code.
  const split = amount >= 1000 ? text.length - 3 : 0;

  return (
    <span dir="ltr" className="text-display font-semibold tracking-[-0.02em] tabular-nums">
      {text.slice(0, split)}
      <span className="text-primary-text">{text.slice(split)}</span>
    </span>
  );
}
