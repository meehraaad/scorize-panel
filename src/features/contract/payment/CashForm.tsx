import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { SectionCard } from '@/components/ui/SectionCard';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { cashBoxesQuery, type CashBox, type PaymentData } from '../api';
import { usePayCash } from '../mutations';

/**
 * Cash for a contract instalment (lang docs/contract-activation.md, "Cash"): the person picks whose
 * cash box they hand it to, sees what to hand over there (a foreign instalment in its own currency
 * or in tomans at today's rate), and the invoice waits for that holder to confirm it.
 */
export function CashForm({ payment, onBack }: { payment: PaymentData; onBack: () => void }) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const boxes = useQuery(cashBoxesQuery(payment.id));
  const pay = usePayCash();
  const [picked, setPicked] = useState<string | null>(null);
  const amountOf = (box: CashBox) =>
    f.price(box.amount, box.currency, (value) => t('amount', { amount: value }));
  const list = boxes.data ?? [];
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
    <>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-small text-text-2"
      >
        <Icon name="chevronStart" size={16} />
        {t('payment.cash.back')}
      </button>
      <PageHeader title={t('payment.cash.title')} subtitle={t('payment.cash.subtitle')} />
      <SectionCard variant="panel" id="payment-cash-title" title={t('payment.cash.whom')}>
        {boxes.isPending ? (
          <SkeletonRows rows={2} />
        ) : boxes.isError ? (
          <Notice tone="error">{t('payment.cash.loadError')}</Notice>
        ) : list.length === 0 ? (
          <Notice tone="warn">{t('payment.cash.none')}</Notice>
        ) : (
          <>
            <ChoiceGroup
              legend={t('payment.cash.whom')}
              hideLegend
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
            <Button size="lg" shape="rounded" disabled={!chosen || pay.isPending} onClick={send}>
              {pay.isPending ? t('payment.cash.sending') : t('payment.cash.confirm')}
            </Button>
          </>
        )}
      </SectionCard>
    </>
  );
}
