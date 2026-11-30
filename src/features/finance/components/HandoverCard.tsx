import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import type { Handover } from '../api';
import { financeError } from '../errors';
import { sideName, useFinanceFormat } from '../format';
import { useAcceptHandover, useCancelHandover } from '../mutations';

export type HandoverOutcome = 'accepted' | 'refused' | 'cancelled' | 'conflict';

/**
 * A handover still waiting (canvas board 7). For its receiver: «گرفتم، قبول» moves the money,
 * «نگرفتم» calls it off; when the receiver recorded it out of someone's box, that giver confirms
 * («دادم، تأیید» / «ندادم»). For the others: who it waits for, and «لغو». Calling off asks once
 * more first. A colleague who answered first leaves it a `conflict` (the list refreshes). `flat`:
 * inside the popup's own frame.
 */
export function HandoverCard({
  handover,
  flat = false,
  onDone,
}: {
  handover: Handover;
  flat?: boolean;
  onDone?: (outcome: HandoverOutcome) => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const accept = useAcceptHandover();
  const cancel = useCancelHandover();
  const busy = accept.isPending || cancel.isPending;
  const [confirming, setConfirming] = useState(false);
  const amount = m.money(handover.amount, handover.currency);
  const forMe = handover.may_accept;
  const giver = forMe && handover.answer_as === 'giver';

  const failed = (error: unknown) => {
    const key = financeError(error);
    if (key === 'errors.not_waiting' || key === 'errors.missing') {
      toast.info(t('errors.not_waiting'));
      onDone?.('conflict');
    } else toast.error(t(key));
  };
  const take = () =>
    accept.mutate(handover.id, {
      onSuccess: () => {
        toast.success(t('cash.accepted', { amount }));
        onDone?.('accepted');
      },
      onError: failed,
    });
  const callOff = () =>
    cancel.mutate(
      {
        id: handover.id,
        reason: forMe ? t(giver ? 'cash.notGivenReason' : 'cash.refusedReason') : undefined,
      },
      {
        onSuccess: () => {
          setConfirming(false);
          toast.success(t(forMe ? 'cash.refused' : 'cash.cancelled'));
          onDone?.(forMe ? 'refused' : 'cancelled');
        },
        onError: failed,
      },
    );

  return (
    <article
      className={`flex flex-col gap-3 ${flat ? 'gap-4' : 'sm:flex-row sm:items-center sm:gap-4'} ${
        flat
          ? ''
          : `rounded-card-sm bg-surface px-5 py-4 ${forMe ? 'shadow-[inset_0_0_0_1.5px_var(--warn)]' : 'shadow-panel'}`
      }`}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="self-start">
          <Chip tone={forMe ? 'warn' : 'neutral'} small>
            {forMe
              ? t('cash.waitingForYou')
              : t('cash.waitingFor', {
                  name: sideName(handover.answer_as === 'giver' ? handover.from : handover.to),
                })}
          </Chip>
        </span>
        <p className="m-0 leading-7">
          {giver
            ? t('cash.tookFromYou', { name: handover.created_by.name, amount })
            : forMe
              ? t('cash.gaveYou', { name: sideName(handover.from), amount })
              : t('cash.gave', {
                  from: sideName(handover.from),
                  to: sideName(handover.to),
                  amount,
                })}
          <span className="text-text-2">
            {' '}
            {t('cash.when', { when: f.dateTime(handover.created_at) })}
          </span>
        </p>
        {(handover.rate || handover.note) && (
          <p className="m-0 text-sm leading-6 text-text-2">
            {handover.rate &&
              t('cash.rateLine', {
                rate: m.toman(handover.rate),
                unit: t(`currency.${handover.currency}`),
              })}
            {handover.rate && handover.note && ' '}
            {handover.note && t('cash.noteLine', { note: handover.note })}
          </p>
        )}
      </div>
      {confirming ? (
        <InlineConfirm
          message={t(
            forMe ? (giver ? 'cash.confirmNotGiven' : 'cash.confirmRefuse') : 'cash.confirmCancel',
          )}
          confirmLabel={t(forMe ? (giver ? 'cash.notGiven' : 'cash.refuse') : 'cash.cancel')}
          cancelLabel={t('cash.keep')}
          pending={cancel.isPending}
          onConfirm={callOff}
          onCancel={() => setConfirming(false)}
        />
      ) : (
        (forMe || handover.may_cancel) && (
          <div
            className={`flex flex-wrap gap-2 ${flat ? '[&>button]:flex-1' : 'max-sm:[&>button]:flex-1'}`}
          >
            {forMe && (
              <Button disabled={busy} onClick={take}>
                {t(giver ? 'cash.confirmGiven' : 'cash.accept')}
              </Button>
            )}
            {handover.may_cancel && (
              <Button
                variant={forMe ? 'quiet' : 'outline'}
                disabled={busy}
                onClick={() => setConfirming(true)}
              >
                {t(forMe ? (giver ? 'cash.notGiven' : 'cash.refuse') : 'cash.cancel')}
              </Button>
            )}
          </div>
        )
      )}
    </article>
  );
}
