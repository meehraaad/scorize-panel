import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Notice } from '@/components/ui/Notice';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import type { Deposit } from '../api';
import { financeError } from '../errors';
import { DEPOSIT_TONE, useFinanceFormat } from '../format';
import { useDismissDeposit, useLinkDeposit } from '../mutations';

const ReasonDialog = lazy(() => import('./ReasonDialog'));

/**
 * A bank deposit no invoice took by itself: what the bank said, the open card transfers it could
 * prove, and linking it to one (that confirms the payment, so the same rule applies: never one's own
 * sale) or putting it aside with a reason. Its text is not shown here, only what it said.
 */
export function DepositDetail({
  deposit,
  onDone,
  inSheet = false,
}: {
  deposit: Deposit;
  onDone: () => void;
  /** In a phone's sheet, whose title names the item. */
  inSheet?: boolean;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const link = useLinkDeposit();
  const dismiss = useDismissDeposit();
  const [dismissing, setDismissing] = useState(false);
  const failed = (error: unknown) => toast.error(t(financeError(error)));
  const locked = !deposit.mine;
  const facts = [
    { key: 'amount' as const, value: m.toman(deposit.amount) },
    {
      key: 'raw' as const,
      value: t(`unit.${deposit.raw_unit}`, { amount: f.number(deposit.raw_amount) }),
    },
    { key: 'account' as const, value: m.account(deposit.account) },
    {
      key: 'bankTime' as const,
      value: deposit.occurred_at ? f.dateTime(deposit.occurred_at) : t('deposits.noTime'),
    },
    { key: 'arrived' as const, value: f.dateTime(deposit.received_at) },
    { key: 'device' as const, value: deposit.device },
    ...(deposit.template ? [{ key: 'template' as const, value: deposit.template }] : []),
    ...(deposit.balance != null
      ? [{ key: 'balance' as const, value: m.toman(deposit.balance) }]
      : []),
    ...(deposit.reference
      ? [{ key: 'reference' as const, value: f.digits(deposit.reference) }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="self-start">
            <Chip tone={DEPOSIT_TONE[deposit.state]}>{t(`deposits.state.${deposit.state}`)}</Chip>
          </span>
          {!inSheet && (
            <h2 className="m-0 font-display text-[22px] font-extrabold">
              {t('deposits.rowLabel', { id: f.digits(String(deposit.id)) })}
            </h2>
          )}
        </div>
        <span className="flex flex-col items-end">
          <strong className="text-[30px] leading-[1.1] font-extrabold tabular-nums">
            {f.number(deposit.amount)}
          </strong>
          <span className="text-[13px] text-text-2">{t('currency.toman')}</span>
        </span>
      </div>
      <dl className="m-0 grid overflow-hidden rounded-2xl text-[13px] shadow-[inset_0_0_0_1px_var(--hair)] sm:grid-cols-[auto_1fr]">
        {facts.map((fact) => (
          <div
            key={fact.key}
            className="contents [&:first-child>*]:border-t-0 [&>*]:border-t [&>*]:border-hair"
          >
            <dt className="px-4 py-2.5 text-text-2">{t(`deposits.fact.${fact.key}`)}</dt>
            <dd className="m-0 px-4 py-2.5 font-semibold tabular-nums">{fact.value}</dd>
          </div>
        ))}
      </dl>
      <p className="m-0 text-sm leading-7 text-text-2">{t(`deposits.hint.${deposit.state}`)}</p>
      {!deposit.occurred_at && <Notice tone="warn">{t('deposits.noTimeNote')}</Notice>}

      <div className="flex flex-col gap-2">
        <h3 className="m-0 text-sm font-semibold text-text-2">{t('deposits.suggestions')}</h3>
        {deposit.suggestions.length === 0 ? (
          <span className="text-sm text-text-2">{t('deposits.noSuggestions')}</span>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {deposit.suggestions.map((payment) => (
              <li
                key={payment.id}
                className="flex flex-wrap items-center gap-3 rounded-2xl p-3 shadow-[inset_0_0_0_1px_var(--line-2)]"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold">
                    {payment.customer?.name ?? t('receipts.noCustomer')}
                  </span>
                  <span className="text-xs text-text-2">
                    {m.invoice(payment.id)} · {f.dateTime(payment.created_at)}
                  </span>
                </span>
                <span className="text-sm font-semibold tabular-nums">
                  {m.toman(payment.amount)}
                </span>
                <Button
                  disabled={locked || link.isPending}
                  onClick={() =>
                    link.mutate(
                      { id: deposit.id, payment: payment.id },
                      {
                        onSuccess: () => {
                          toast.success(t('deposits.linked'));
                          onDone();
                        },
                        onError: failed,
                      },
                    )
                  }
                >
                  {t('deposits.link')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {locked && (
        <Notice tone="info">
          {deposit.holder
            ? t('receipts.lockedHolder', { name: deposit.holder })
            : t('receipts.locked')}
        </Notice>
      )}
      <Button
        variant="danger"
        className="self-start"
        disabled={locked || link.isPending}
        onClick={() => setDismissing(true)}
      >
        {t('deposits.dismissAction')}
      </Button>
      {dismissing && (
        <Suspense fallback={null}>
          <ReasonDialog
            title={t('deposits.dismissTitle')}
            subtitle={t('deposits.dismissConfirmLong', {
              amount: m.toman(deposit.amount),
              account: m.account(deposit.account),
            })}
            confirmLabel={t('deposits.dismiss')}
            hint={t('deposits.dismissHint')}
            maxLength={200}
            pending={dismiss.isPending}
            onClose={() => setDismissing(false)}
            onSubmit={(reason) =>
              dismiss.mutate(
                { id: deposit.id, reason },
                {
                  onSuccess: () => {
                    toast.success(t('deposits.dismissed'));
                    setDismissing(false);
                    onDone();
                  },
                  onError: failed,
                },
              )
            }
          />
        </Suspense>
      )}
    </div>
  );
}
