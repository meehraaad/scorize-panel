import { type UseQueryResult } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Notice } from '@/components/ui/Notice';
import { SectionCard } from '@/components/ui/SectionCard';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { type CashPrice, type PaymentData } from '../api';
import { usePayCash } from '../mutations';

/**
 * Cash for a contract instalment (lang docs/contract-activation.md, "Cash"), under the invoice
 * screen's method choice like the receipt form: the person is told who they hand it to (the
 * invoice's seller), picks the currency (the contract's own, or tomans at today's rate), and says
 * they paid. The invoice then waits for the seller to accept it.
 */
export function CashForm({
  payment,
  prices,
  currency,
  onCurrency,
}: {
  payment: PaymentData;
  /** The page's `cashPricesQuery`: the luxe card shows the picked currency's amount too. */
  prices: UseQueryResult<CashPrice[]>;
  /** The currency handed over: the contract's own first, any other at today's rate. */
  currency: string | null;
  onCurrency: (currency: string) => void;
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const pay = usePayCash();
  const all = prices.data ?? [];
  const chosen = all.find((row) => row.currency === currency);
  const seller = payment.cash_seller ?? payment.seller;
  const amountOf = (row: CashPrice) =>
    f.price(row.amount, row.currency, (value) => t('amount', { amount: value }));

  const send = () => {
    if (!chosen) return;
    pay.mutate(
      { id: payment.id, currency: chosen.currency },
      { onError: () => toast.error(t('payment.cash.error')) },
    );
  };

  return (
    <SectionCard
      variant="panel"
      id="payment-cash-title"
      title={t('payment.cash.title')}
      subtitle={t('payment.cash.subtitle')}
    >
      {prices.isPending ? (
        <SkeletonRows rows={2} />
      ) : prices.isError ? (
        <Notice tone="error">{t('payment.cash.loadError')}</Notice>
      ) : !chosen || !seller ? (
        <Notice tone="warn">{t('payment.cash.none')}</Notice>
      ) : (
        <>
          {all.length > 1 && (
            <ChoiceGroup
              legend={t('payment.cash.currency')}
              look="pills"
              value={chosen.currency}
              onChange={onCurrency}
              options={all.map((row) => ({
                value: row.currency,
                label: f.amountParts(1, row.currency, t('payment.cash.toman')).unit,
              }))}
            />
          )}
          <p className="m-0 text-body">
            {t('payment.cash.handOver', { amount: amountOf(chosen), holder: seller })}
          </p>
          <p className="m-0 text-small leading-6 text-text-2">{t('payment.cash.note')}</p>
          <Button size="lg" shape="rounded" disabled={pay.isPending} onClick={send}>
            {pay.isPending ? t('payment.cash.sending') : t('payment.cash.confirm')}
          </Button>
        </>
      )}
    </SectionCard>
  );
}
