import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Choices';
import { Notice } from '@/components/ui/Notice';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import type { CustomerInstalment } from '../api';
import { instalmentCashBoxesQuery, useHandOverCash } from '../api/instalmentCash';
import { useSalesFormat } from '../format';

/**
 * Cash the customer says they handed the seller (declared in their panel): the seller picks the cash
 * box they gave it to, and that box's holder confirms it; only then is the instalment paid. The seller
 * can't change the declaration's method: only the customer can, from their own panel.
 */
export function CashHandOver({
  instalment,
  cash,
  onClose,
}: {
  instalment: CustomerInstalment;
  /** What the customer declared; absent when the seller records cash the customer gave them. */
  cash?: { currency: string; amount: number; at: string };
  onClose?: () => void;
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const boxes = useQuery(instalmentCashBoxesQuery(instalment.id));
  const hand = useHandOverCash();
  const [picked, setPicked] = useState<string | null>(null);
  const list = boxes.data ?? [];
  const chosen =
    list.find((box) => String(box.id) === picked) ?? (list.length === 1 ? list[0] : undefined);

  const send = () => {
    if (!chosen) return;
    hand.mutate(
      { instalment: instalment.id, box: chosen.id },
      {
        onSuccess: ({ status }) => {
          toast.success(
            t(status === 'paid' ? 'payments.cash.donePaid' : 'payments.cash.doneReview'),
          );
          onClose?.();
        },
        onError: () => toast.error(t('payments.cash.failed')),
      },
    );
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-row-highlight px-4 py-3">
      {cash ? (
        <>
          <b className="text-body">
            {t('payments.cash.declared', { amount: s.exact(cash.amount, cash.currency) })}
          </b>
          <span className="text-small text-text-2">
            {t('payments.cash.declaredAt', { date: f.dateTime(cash.at) })}
          </span>
        </>
      ) : (
        <b className="text-body">{t('payments.cash.recordTitle', { title: instalment.title })}</b>
      )}
      {boxes.isError ? (
        <Notice tone="error">{t('payments.cash.loadError')}</Notice>
      ) : list.length === 0 && !boxes.isPending ? (
        <Notice tone="warn">{t('payments.cash.noBox')}</Notice>
      ) : (
        <>
          <SelectField
            label={t('payments.cash.box')}
            value={chosen ? String(chosen.id) : ''}
            onChange={setPicked}
            options={[
              ...(chosen ? [] : [{ value: '', label: t('payments.cash.pick') }]),
              ...list.map((box) => ({
                value: String(box.id),
                label: t('payments.cash.boxLine', {
                  name: box.name,
                  holder: box.holder,
                  currency: box.currency,
                }),
              })),
            ]}
          />
          <span className="text-small leading-6 text-text-2">{t('payments.cash.note')}</span>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!chosen || hand.isPending} onClick={send}>
              {hand.isPending ? t('payments.cash.sending') : t('payments.cash.send')}
            </Button>
            {onClose && (
              <Button variant="outline" disabled={hand.isPending} onClick={onClose}>
                {t('cancel')}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
