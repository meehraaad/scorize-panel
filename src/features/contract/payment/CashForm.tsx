import { type UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Notice } from '@/components/ui/Notice';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { type CashBox, type PaymentData } from '../api';
import { usePayCash } from '../mutations';
import { Dock } from './parts';

/**
 * Cash for a contract instalment (lang docs/contract-activation.md, "Cash"), under the invoice
 * screen's method choice like the receipt form, straight on the page's ground: the person picks whose
 * cash box they hand it to, sees what to hand over there (a foreign instalment in its own currency
 * or in tomans at today's rate), and the invoice waits for that holder to confirm it.
 */
export function CashForm({
  payment,
  boxes,
  currency,
  onCurrency,
}: {
  payment: PaymentData;
  /** The page's `cashBoxesQuery`: the luxe card shows the picked currency's amount too. */
  boxes: UseQueryResult<CashBox[]>;
  /** The currency handed over: the contract's own first, any other at today's rate. */
  currency: string | null;
  onCurrency: (currency: string) => void;
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const pay = usePayCash();
  const [picked, setPicked] = useState<string | null>(null);
  const amountOf = (box: CashBox) =>
    f.price(box.amount, box.currency, (value) => t('amount', { amount: value }));
  const all = boxes.data ?? [];
  const currencies = [...new Set(all.map((box) => box.currency))];
  const list = all.filter((box) => box.currency === currency);
  const chosen =
    list.find((box) => String(box.id) === picked) ?? (list.length === 1 ? list[0] : undefined);

  const send = () => {
    if (!chosen) return;
    pay.mutate(
      { id: payment.id, box: chosen.id },
      { onError: () => toast.error(t('payment.cash.error')) },
    );
  };

  return (
    <section aria-labelledby="payment-cash-title" className="flex flex-col gap-4">
      <span className="flex flex-col gap-1">
        <h2 id="payment-cash-title" className="m-0 text-lead font-semibold">
          {t('payment.cash.title')}
        </h2>
        <p className="m-0 text-small leading-6 text-text-2">{t('payment.cash.subtitle')}</p>
      </span>
      {boxes.isPending ? (
        <SkeletonRows rows={2} />
      ) : boxes.isError ? (
        <Notice tone="error">{t('payment.cash.loadError')}</Notice>
      ) : list.length === 0 ? (
        <Notice tone="warn">{t('payment.cash.none')}</Notice>
      ) : (
        <>
          {currencies.length > 1 && (
            <ChoiceGroup
              legend={t('payment.cash.currency')}
              look="pills"
              value={currency}
              onChange={(value) => {
                setPicked(null);
                onCurrency(value);
              }}
              options={currencies.map((code) => ({
                value: code,
                label: f.amountParts(1, code, t('payment.cash.toman')).unit,
              }))}
            />
          )}
          <ChoiceGroup
            legend={t('payment.cash.whom')}
            look="cards"
            value={chosen ? String(chosen.id) : null}
            onChange={setPicked}
            options={list.map((box) => ({
              value: String(box.id),
              label: box.holder,
              hint: t('payment.cash.boxLine', { box: box.name, amount: amountOf(box) }),
            }))}
          />
          {chosen && (
            <p className="m-0 text-body">
              {t('payment.cash.handOver', { amount: amountOf(chosen), holder: chosen.holder })}
            </p>
          )}
          <p className="m-0 text-small leading-6 text-text-2">{t('payment.cash.note')}</p>
          <Dock>
            <Button size="lg" shape="rounded" disabled={!chosen || pay.isPending} onClick={send}>
              {pay.isPending ? t('payment.cash.sending') : t('payment.cash.confirm')}
            </Button>
          </Dock>
        </>
      )}
    </section>
  );
}
