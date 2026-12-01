import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { CopyButton } from '@/components/ui/CopyButton';
import { Icon } from '@/components/ui/Icon';
import { IconLink } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { Bone } from '@/components/ui/Skeleton';
import { TOMAN, useFormat } from '@/lib/i18n/useFormat';
import { useDisplayName } from '@/lib/i18n/useDisplayName';
import { CHANNEL_ICON } from '@/lib/sales/api';
import { messageHref } from '@/lib/sales/messageLink';
import { toast } from '@/lib/toast';
import { safeHref } from '@/lib/url';
import {
  paymentsQuery,
  productsQuery,
  type CustomerData,
  type PaymentStatus,
  type SaleResult,
} from '../api';
import { usePaymentAction } from '../api/paymentsMutations';
import { useSalesFormat } from '../format';
import { SaleCard } from './SaleCard';

/** What the form knew when it sold: the agreed total and the standard one (gone after a reload). */
export interface MadeSale {
  result: SaleResult;
  agreed: number;
  standard: number;
}

const SHARE = ['whatsapp', 'telegram'] as const;

const TONE: Record<PaymentStatus, ChipTone> = {
  pending: 'info',
  paid: 'good',
  paid_by_receipt: 'good',
  expired: 'neutral',
  failed: 'danger',
  pending_receipt: 'warn',
  receipt_declined: 'danger',
};

/**
 * The step after a sale (canvas "Seller invoice flow", Handoff): the invoice is made and waits for
 * the customer. Its link as text to read out or copy, opening it, sending it again, the amounts,
 * and where a card transfer goes. The top comes from the sale's answer at once; the rest from the
 * customer's payments (refreshed by the sale), so a reload (`?sold=`) shows it again without
 * selling twice, and a failed load only reads again.
 */
export function SaleHandoff({
  customer,
  id,
  made,
}: {
  customer: CustomerData;
  id: number;
  made: MadeSale | null;
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const named = useDisplayName();
  const payments = useQuery(paymentsQuery(customer.id));
  const { data: catalogue } = useQuery(productsQuery);
  const action = usePaymentAction(customer.id);
  const row = payments.data?.results.find((item) => item.id === id);
  const sale = made?.result.payment === id ? made : null;

  if (!row && !sale) {
    if (payments.isPending) return <HandoffSkeleton />;
    return (
      <LoadFailed id={id} retry={() => void payments.refetch()} pending={payments.isFetching} />
    );
  }

  const status: PaymentStatus = row?.status ?? sale?.result.status ?? 'pending';
  const amount = row?.amount ?? sale?.result.amount ?? 0;
  const currency = row?.currency ?? sale?.result.currency ?? TOMAN;
  const method = row?.method ?? sale?.result.method ?? 'online';
  const saleLink = sale ? sale.result.link : null;
  const link = status === 'pending' ? (row ? row.link : saleLink) : null;
  const money = (value: number) => s.exact(value, currency);
  const accounts = catalogue?.accounts ?? [];
  // Receipt first: the account the sale went to. Online first: the default sellable account,
  // which the server kept for a switch to transfer (the same order as `default_sellable`).
  const transfer =
    method === 'receipt' ? accounts.find((item) => item.id === row?.wallet) : accounts[0];
  const credit = sale ? sale.agreed - amount : 0;
  const shareText = link ? t('sell.done.shareText', { url: link }) : '';

  return (
    <div className="flex flex-col gap-[18px]">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-11 flex-none items-center justify-center rounded-[14px] bg-good-tint text-good"
        >
          <Icon name="check" size={22} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <span className="text-sm leading-6 text-text-2">
            {t(status === 'pending' ? 'sell.done.unpaid' : 'sell.done.lead', {
              name: named(customer.name),
              id: f.digits(String(id)),
            })}
          </span>
          <Chip tone={TONE[status]} small>
            {status === 'pending' ? t('sell.done.waiting') : t(`payments.status.${status}`)}
          </Chip>
        </span>
      </div>

      {link && (
        <div className="flex flex-col gap-2">
          <span id="sale-link-label" className="font-bold">
            {t('sell.done.link')}
          </span>
          <div className="flex items-center gap-2.5 rounded-2xl bg-canvas py-2 ps-4 pe-2 shadow-[inset_0_0_0_1px_var(--line-2)]">
            <span
              aria-labelledby="sale-link-label"
              dir="ltr"
              className="min-w-0 flex-1 text-start font-mono text-[15px] leading-6 font-semibold break-all select-all"
            >
              {link}
            </span>
            <CopyButton text={link} label={t('sell.done.copy')} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={safeHref(link)}
              target="_blank"
              rel="noreferrer"
              className={buttonClass('outline', 'h-11 gap-2 px-4 text-sm')}
            >
              {t('sell.done.open')}
            </a>
            {SHARE.map((channel) => {
              const href = messageHref(channel, customer.phone, shareText);
              return (
                href && (
                  <IconLink
                    key={channel}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    icon={CHANNEL_ICON[channel]}
                    aria-label={t('sell.done.share', { channel: t(`channel.${channel}`) })}
                  />
                )
              );
            })}
          </div>
        </div>
      )}

      {status === 'pending' && currency === TOMAN && (
        <div className="flex items-center justify-between gap-2 rounded-[14px] py-1 ps-3.5 pe-1.5 text-sm shadow-[inset_0_0_0_1px_var(--hair)]">
          <span className="min-w-0 flex-1 py-2 leading-6 text-text-2">
            {row?.factor
              ? t('sell.done.smsSent', { when: f.timeAgo(row.factor.sent_at) })
              : t('sell.done.smsQueued')}
          </span>
          <button
            type="button"
            disabled={action.isPending}
            onClick={() =>
              action.mutate(
                { payment: id, action: { kind: 'factor' } },
                {
                  onSuccess: () => toast.success(t('payments.done.factor')),
                  onError: () => toast.error(t('error')),
                },
              )
            }
            className="min-h-11 flex-none rounded-[10px] px-2 font-semibold text-primary-text disabled:opacity-50"
          >
            {t('sell.done.resend')}
          </button>
        </div>
      )}

      <dl className="m-0 flex flex-col gap-2.5 rounded-[20px] bg-canvas p-4 text-sm lg:p-[18px]">
        {row ? (
          row.lines.map((line, index) => (
            <div key={`${String(index)}-${line.label}`} className="flex justify-between gap-3">
              <dt>{line.label}</dt>
              <dd className="m-0 tabular-nums">{money(line.amount)}</dd>
            </div>
          ))
        ) : payments.isError ? (
          <RetryLines retry={() => void payments.refetch()} pending={payments.isFetching} />
        ) : (
          <Bone className="h-3.5 w-3/5" />
        )}
        {sale && (
          <div className="flex justify-between gap-3 pt-2.5 shadow-[inset_0_1px_0_var(--hair)]">
            <dt className="text-text-2">
              {sale.agreed === sale.standard
                ? t('sell.done.agreed')
                : t('sell.done.agreedFrom', { standard: f.number(sale.standard) })}
            </dt>
            <dd className="m-0 tabular-nums">{money(sale.agreed)}</dd>
          </div>
        )}
        {credit > 0 && (
          <div className="flex justify-between gap-3">
            <dt className="text-text-2">{t('sell.done.credit')}</dt>
            <dd dir="ltr" className="m-0 text-good tabular-nums">
              −{f.number(credit)}
            </dd>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-3 pt-2.5 shadow-[inset_0_1px_0_var(--hair)]">
          <dt className="text-[15px] font-bold">{t('sell.payable')}</dt>
          <dd className="m-0 font-display text-section font-extrabold tabular-nums">
            {money(amount)}
          </dd>
        </div>
      </dl>

      {status === 'paid' && amount === 0 ? (
        <p className="m-0 text-sm leading-7 text-text-2">{t('sell.done.paidByCredit')}</p>
      ) : status === 'pending' && method === 'receipt' && transfer ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm text-text-2">{t('sell.done.receiptFirst')}</span>
          <SaleCard
            account={transfer}
            amount={t('sell.previewAmount', { amount: money(amount) })}
          />
        </div>
      ) : status === 'pending' && currency === TOMAN ? (
        <p className="m-0 text-sm leading-7 text-text-2">
          {transfer
            ? t('sell.done.onlineFirst', {
                bank: transfer.bank || transfer.title,
                tail: f.digits(transfer.tail),
              })
            : t('sell.done.onlineOnly')}
        </p>
      ) : null}
    </div>
  );
}

function HandoffSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <Bone className="h-[18px] w-3/5" />
      <Bone className="h-[52px] w-full rounded-2xl" />
      <Bone className="h-3.5 w-2/5" />
    </div>
  );
}

function LoadFailed({ id, retry, pending }: { id: number; retry: () => void; pending: boolean }) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  return (
    <div className="flex flex-col gap-3">
      <Notice tone="error">{t('sell.done.loadFailed', { id: f.digits(String(id)) })}</Notice>
      <Button variant="outline" className="self-start" disabled={pending} onClick={retry}>
        {t('sell.done.retry')}
      </Button>
    </div>
  );
}

function RetryLines({ retry, pending }: { retry: () => void; pending: boolean }) {
  const { t } = useTranslation('sales');
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-danger">{t('sell.done.linesFailed')}</span>
      <Button variant="outline" disabled={pending} onClick={retry}>
        {t('sell.done.retry')}
      </Button>
    </div>
  );
}
