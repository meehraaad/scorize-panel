import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/Card';
import { CopyButton } from '@/components/ui/CopyButton';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { useFormat } from '@/lib/i18n/useFormat';
import { paymentQuery, type PaymentData } from '../api';
import { useMinutesLeft } from './money';

/** How often the page asks whether the bank's SMS paid it. */
const CHECK_EVERY_MS = 8_000;

/**
 * Card transfer with its own amount (canvas "Invoice redesign", card to card): the card to pay
 * into and the exact amount, its last digits pointed out by a hand-drawn arrow, then a waiting
 * panel. The finance phones forward each bank SMS; the one with this exact amount pays the invoice,
 * and the page turns to the result by itself. A receipt is still there when nothing arrives.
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
  const { bank } = payment;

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
      <PageHeader
        title={t('payment.transfer.title')}
        actions={
          left !== null && (
            <span className="inline-flex items-center gap-1 text-small whitespace-nowrap text-warn">
              <Icon name="clock" size={15} />
              {t('payment.buy.minutesLeft', { minutes: f.number(left) })}
            </span>
          )
        }
      />
      {bank.changed_at && (
        <Notice tone="info">
          {t('payment.receipt.changed', { date: f.date(bank.changed_at) })}
        </Notice>
      )}

      <Card className="flex flex-col gap-4 p-5 lg:p-7">
        <Step n={1} title={t('payment.transfer.step1')} />
        <div className="flex flex-col gap-3 rounded-[24px] p-5 text-on-hero shadow-luxe bg-luxe-soft">
          <span className="flex items-center justify-between gap-2 text-small text-on-hero-2">
            <span>{bank.bank}</span>
            <span>{t('payment.transfer.holder', { name: bank.holder })}</span>
          </span>
          <span className="flex items-center gap-2">
            <span
              dir="ltr"
              className="min-w-0 flex-1 text-lead font-bold tracking-[.04em] tabular-nums rtl:text-end"
            >
              {f.digits(bank.card)}
            </span>
            <CopyButton
              text={bank.card.replace(/\s/g, '')}
              label={t('payment.transfer.copyCard')}
              tone="inherit"
            />
          </span>
        </div>

        <div className="flex flex-col items-center gap-1 rounded-[24px] bg-canvas px-4 pt-4 pb-16">
          <span className="text-small text-text-2">{t('payment.transfer.amount')}</span>
          <span className="flex items-center gap-2">
            <Amount amount={payment.amount} label={t('payment.transfer.tail')} />
            <span className="text-body font-medium text-text-2">{t('payment.transfer.unit')}</span>
            <CopyButton text={String(payment.amount)} label={t('payment.transfer.copyAmount')} />
          </span>
        </div>
        <p className="m-0 text-small leading-6 text-text-2">{t('payment.transfer.exact')}</p>
      </Card>

      <Card className="flex flex-col gap-4 p-5 lg:p-7">
        <Step n={2} title={t('payment.transfer.step2')} />
        <div role="status" className="flex items-center gap-4 rounded-[24px] bg-tint p-4">
          <span
            aria-hidden="true"
            className="size-10 flex-none animate-spin rounded-full border-[3px] border-line-2 border-t-primary motion-reduce:animate-none"
          />
          <span className="flex min-w-0 flex-col gap-0.5">
            <b className="text-body">{t('payment.transfer.waiting')}</b>
            <span className="text-small leading-6 text-text-2">
              {t('payment.transfer.waitingText')}
            </span>
          </span>
        </div>
        <p className="m-0 text-small leading-6 text-text-2">{t('payment.transfer.leave')}</p>
        {payment.receipt_allowed && (
          <button
            type="button"
            onClick={onReceipt}
            className="min-h-11 self-start text-small font-semibold text-primary-text"
          >
            {t('payment.transfer.receipt')}
          </button>
        )}
      </Card>
    </>
  );
}

function Step({ n, title }: { n: number; title: string }) {
  const f = useFormat();
  return (
    <h2 className="m-0 flex items-center gap-2.5 text-lead font-bold">
      <span
        aria-hidden="true"
        className="flex size-7 flex-none items-center justify-center rounded-full bg-tint text-small text-primary-text"
      >
        {f.number(n)}
      </span>
      {title}
    </h2>
  );
}

/**
 * The amount, left to right like the banking app shows it, its last three digits in plum with a
 * hand-drawn arrow and what they are under it.
 */
function Amount({ amount, label }: { amount: number; label: string }) {
  const f = useFormat();
  const text = f.number(amount);
  // Under 1,000 there's no group to point at: the whole amount is the code.
  const split = amount >= 1000 ? text.length - 3 : 0;

  return (
    <span dir="ltr" className="text-title font-bold tabular-nums">
      {text.slice(0, split)}
      <span className="relative inline-block text-primary-text">
        {text.slice(split)}
        <span
          aria-hidden="true"
          className="absolute end-0 top-full flex flex-col items-end pt-0.5 text-primary-text"
        >
          <svg width="46" height="30" viewBox="0 0 46 30" fill="none" className="me-2">
            <path
              d="M4 27c9 1 22-2 28-9 4-4 5-9 5-14"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M31 8.5 37 2.5l4.5 7"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span dir="rtl" className="text-small font-semibold whitespace-nowrap">
            {label}
          </span>
        </span>
      </span>
    </span>
  );
}
