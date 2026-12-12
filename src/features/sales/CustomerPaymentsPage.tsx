import { useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from '@/lib/router/searchParams';
import { InvoiceCard } from '@/components/invoice/InvoiceCard';
import { SellerBar } from '@/components/invoice/SellerBar';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Card } from '@/components/ui/Card';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { SelectField, TextAreaField } from '@/components/ui/Choices';
import { EmptyState } from '@/components/ui/EmptyState';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { Notice } from '@/components/ui/Notice';
import { PageColumns } from '@/components/ui/PageColumns';
import { TOMAN, useFormat } from '@/lib/i18n/useFormat';
import { useConfirmReceipt } from '@/lib/sales/api';
import { toast } from '@/lib/toast';
import { safeHref } from '@/lib/url';
import {
  paymentsQuery,
  type PaymentMethod,
  type PaymentRow,
  type PaymentStatus,
  type PaymentsData,
} from './api';
import { usePaymentAction } from './api/paymentsMutations';
import { useCustomerId } from './useCustomerId';
import { inFlight, useSalesFormat } from './format';

const TONE: Record<PaymentStatus, ChipTone> = {
  pending: 'neutral',
  paid: 'good',
  paid_by_receipt: 'good',
  expired: 'neutral',
  failed: 'danger',
  pending_receipt: 'warn',
  receipt_declined: 'danger',
};

const COLUMNS = ['number', 'what', 'amount', 'method', 'status', 'date'] as const;

/**
 * The customer's invoices, and what a seller can do with one: confirm or decline a receipt, change
 * the method or destination account, text the invoice. Same actions as the old crm payments page.
 */
export default function CustomerPaymentsPage() {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const { data } = useSuspenseQuery(paymentsQuery(useCustomerId()));
  const [params, setParams] = useSearchParams();
  const selected =
    data.results.find((row) => String(row.id) === params.get('payment')) ?? data.results[0];
  // Back from a sale's handoff (`?focus=1`): its row comes into view, marked for a moment.
  const focus = params.get('focus') === '1';
  const focusedRow = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    if (!focus) return;
    focusedRow.current?.scrollIntoView({ block: 'center' });
    const timer = setTimeout(
      () =>
        setParams(
          (current) => {
            current.delete('focus');
            return current;
          },
          { replace: true },
        ),
      2400,
    );
    return () => clearTimeout(timer);
  }, [focus, setParams]);

  if (!selected) return <EmptyState variant="card">{t('payments.empty')}</EmptyState>;

  const pick = (row: PaymentRow) =>
    setParams(
      (current) => {
        current.set('payment', String(row.id));
        return current;
      },
      { replace: true },
    );

  return (
    <PageColumns
      asideLabel={t('payments.detail')}
      main={
        <Card aria-labelledby="payments-title">
          <h2
            id="payments-title"
            className="m-0 px-5 pt-5 pb-3 font-display text-xl font-bold lg:px-8 lg:pt-7"
          >
            {t('payments.title')}
          </h2>
          <div className="relative overflow-x-auto pb-2">
            <table className="w-full min-w-[640px] border-collapse">
              <thead>
                <tr className="text-[13px] text-text-2">
                  {COLUMNS.map((column) => (
                    <th
                      key={column}
                      scope="col"
                      className="px-3 py-2 text-start font-medium first:ps-5 last:pe-5 lg:first:ps-8 lg:last:pe-8"
                    >
                      {t(`payments.column.${column}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.results.map((row) => {
                  const current = row.id === selected.id;
                  return (
                    <tr
                      key={row.id}
                      ref={current ? focusedRow : undefined}
                      data-marked={(current && focus) || undefined}
                      className={`shadow-[inset_0_1px_0_var(--hair)] transition-shadow duration-500 data-marked:shadow-[inset_0_0_0_2px_var(--primary)] ${current ? 'bg-row-highlight' : 'hover:bg-canvas'}`}
                    >
                      <td className="px-3 py-3 ps-5 lg:ps-8">
                        <button
                          type="button"
                          aria-pressed={current}
                          aria-label={t('payments.open', {
                            id: f.digits(String(row.id)),
                            what: row.what,
                          })}
                          onClick={() => pick(row)}
                          className="inline-flex min-h-11 items-center font-semibold text-primary-text tabular-nums hover:underline"
                        >
                          <span dir="ltr">#{f.digits(String(row.id))}</span>
                        </button>
                      </td>
                      <td className="px-3 py-3 text-sm">{row.what}</td>
                      <td className="px-3 py-3 text-sm font-semibold tabular-nums">
                        {s.exact(row.amount, row.currency)}
                      </td>
                      <td className="px-3 py-3 text-sm text-text-2">
                        {t(`payments.method.${row.method}`)}
                      </td>
                      <td className="px-3 py-3">
                        <Chip tone={TONE[row.status]} small>
                          {t(`payments.status.${row.status}`)}
                        </Chip>
                      </td>
                      <td className="px-3 py-3 pe-5 text-sm text-text-2 lg:pe-8">
                        {f.dateShort(row.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      }
      aside={<PaymentDetail key={selected.id} payment={selected} wallets={data.wallets} />}
    />
  );
}

function PaymentDetail({
  payment,
  wallets,
}: {
  payment: PaymentRow;
  wallets: PaymentsData['wallets'];
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const customer = useCustomerId();
  const confirm = useConfirmReceipt();
  const action = usePaymentAction(customer);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const wallet = wallets.find((item) => item.id === payment.wallet)?.name ?? '';
  const paid = payment.status === 'paid' || payment.status === 'paid_by_receipt';
  // The invoice SMS says toman: another currency's invoice is sent by its link (owner, phase 2).
  const toman = payment.currency === TOMAN;
  const link = payment.link ?? (payment.pay_url || null);
  const amount = f.amountParts(payment.amount, payment.currency, t('payments.invoice.toman'));
  const { instalment } = payment;
  const caption = instalment
    ? instalment.number === 0
      ? t('payments.invoice.prepayment', { id: f.digits(String(payment.id)) })
      : t('payments.invoice.instalment', {
          id: f.digits(String(payment.id)),
          n: f.number(instalment.number),
          count: f.number(instalment.count),
        })
    : t('payments.invoice.caption', { id: f.digits(String(payment.id)), what: payment.what });

  return (
    <Card aria-labelledby="payment-detail" className="flex flex-col gap-5 pb-5 lg:pb-7">
      <InvoiceCard
        bare
        headingId="payment-detail"
        caption={caption}
        amount={amount.amount}
        unit={amount.unit}
        status={{ label: t(`payments.status.${payment.status}`), tone: TONE[payment.status] }}
        lines={payment.lines.map((line) => ({
          label: line.label,
          amount: s.exact(line.amount, payment.currency),
        }))}
        payable={{ label: t('payments.payable'), value: s.exact(payment.amount, payment.currency) }}
        footer={
          payment.status === 'pending' && (
            <SellerBar
              sent={s.invoiceSms(payment.factor)}
              opened={payment.factor?.opened ? t('payments.invoice.opened') : null}
              notSent={t('payments.invoice.notSent')}
              linkOnly={t('payments.invoice.linkOnly')}
              send={
                toman
                  ? {
                      label: t(payment.factor ? 'payments.invoice.resend' : 'payments.sendFactor'),
                      pending: action.isPending || s.smsInFlight(payment.factor),
                      onSend: () =>
                        action.mutate(
                          { payment: payment.id, action: { kind: 'factor' } },
                          {
                            onSuccess: () => toast.success(t('payments.done.factor')),
                            onError: (error) =>
                              toast.error(
                                t(inFlight(error) ? 'payments.invoice.inFlight' : 'error'),
                              ),
                          },
                        ),
                    }
                  : undefined
              }
              link={link ? { url: link, label: t('payments.copyLink') } : undefined}
            />
          )
        }
      />
      <div className="flex flex-col gap-5 px-5 lg:px-7">
        {payment.status === 'pending' && !toman && (
          <p className="m-0 text-small leading-7 text-text-2">{t('payments.invoice.noSms')}</p>
        )}
        {payment.status === 'pending_receipt' && payment.receipt && (
          <div className="flex flex-col gap-3 rounded-2xl bg-warn-tint p-4">
            <span className="text-sm font-semibold text-warn">{t('payments.receipt.waiting')}</span>
            <a
              href={safeHref(payment.receipt.url)}
              target="_blank"
              rel="noreferrer"
              className={buttonClass('outline', 'self-start text-sm')}
            >
              {t('payments.receipt.view')}
            </a>
            <span className="text-xs leading-6 text-neutral">
              {t('payments.receipt.meta', { wallet, when: f.timeAgo(payment.receipt.uploaded_at) })}
            </span>
            {declining ? (
              <InlineConfirm
                message={t('payments.receipt.declineConfirm')}
                confirmLabel={t('payments.receipt.decline')}
                cancelLabel={t('cancel')}
                pending={action.isPending}
                onCancel={() => setDeclining(false)}
                onConfirm={() =>
                  action.mutate(
                    { payment: payment.id, action: { kind: 'decline', reason: reason.trim() } },
                    {
                      onSuccess: () => toast.success(t('payments.receipt.declined')),
                      onError: () => toast.error(t('error')),
                    },
                  )
                }
              >
                <TextAreaField
                  label={t('payments.receipt.reason')}
                  hint={t('payments.receipt.reasonHint')}
                  rows={2}
                  maxLength={1000}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </InlineConfirm>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={confirm.isPending}
                  onClick={() =>
                    confirm.mutate(
                      { customer, payment: payment.id },
                      {
                        onSuccess: () => toast.success(t('payments.receipt.confirmed')),
                        onError: () => toast.error(t('error')),
                      },
                    )
                  }
                >
                  {t('payments.receipt.confirm')}
                </Button>
                <Button variant="danger" onClick={() => setDeclining(true)}>
                  {t('payments.receipt.decline')}
                </Button>
              </div>
            )}
            <span className="text-xs text-neutral">{t('payments.receipt.declineNote')}</span>
          </div>
        )}

        {payment.status === 'pending' && payment.instalment && payment.method === 'cash' && (
          <Notice tone="info">{t('payments.cash.locked')}</Notice>
        )}
        {payment.status === 'pending' &&
          toman &&
          !(payment.instalment && payment.method === 'cash') && (
            <div className="flex flex-col gap-4">
              <SelectField
                label={t('payments.methodLabel')}
                value={payment.method === 'cash' ? 'receipt' : payment.method}
                onChange={(method: PaymentMethod) =>
                  action.mutate(
                    { payment: payment.id, action: { kind: 'method', method } },
                    {
                      onSuccess: () => toast.success(t('payments.done.method')),
                      onError: () => toast.error(t('error')),
                    },
                  )
                }
                options={(['online', 'receipt'] as const).map((value) => ({
                  value,
                  label: t(`payments.methodOption.${value}`),
                }))}
              />
              {payment.method === 'receipt' && wallets.length > 0 && (
                <SelectField
                  label={t('payments.wallet')}
                  value={String(payment.wallet)}
                  onChange={(value) =>
                    action.mutate(
                      {
                        payment: payment.id,
                        action: { kind: 'wallet', wallet: Number(value) },
                      },
                      {
                        onSuccess: () => toast.success(t('payments.done.wallet')),
                        onError: () => toast.error(t('error')),
                      },
                    )
                  }
                  options={wallets.map((item) => ({
                    value: String(item.id),
                    label: item.name,
                  }))}
                />
              )}
            </div>
          )}

        {paid && (
          <Notice tone="success">
            {payment.reference
              ? t('payments.paidRef', { reference: payment.reference })
              : t('payments.paid')}
          </Notice>
        )}
        {payment.status === 'receipt_declined' && (
          <Notice tone="info">{t('payments.declinedNote')}</Notice>
        )}
      </div>
    </Card>
  );
}
