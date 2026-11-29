import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextAreaField } from '@/components/ui/TextField';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import type { BalanceGap, FlowAccount } from '../api';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { useExplainGap } from '../mutations';

const MIN_NOTE = 3;

/**
 * Why a balance gap is fine (a bank fee with no SMS, a message deleted on the phone…): one reason,
 * kept with who gave it. It closes the gap and its task; it never moves money.
 */
export default function GapDialog({
  gap,
  account,
  onClose,
}: {
  gap: BalanceGap;
  account: FlowAccount;
  onClose: () => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const explain = useExplainGap();
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const short = note.trim().length < MIN_NOTE;

  const submit = () => {
    setTried(true);
    if (short) return;
    explain.mutate(
      { id: gap.id, note: note.trim() },
      {
        onSuccess: () => {
          toast.success(t('flow.dialog.saved'));
          onClose();
        },
        onError: (error) => {
          const key = financeError(error);
          if (key === 'errors.not_open') {
            toast.info(t(key));
            onClose();
          } else toast.error(t(key));
        },
      },
    );
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('flow.dialog.title')}
      closeLabel={t('close')}
      footer={
        <>
          <Button disabled={explain.isPending} onClick={submit}>
            {t('flow.dialog.save')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <p className="m-0 font-display text-[34px] leading-tight font-bold text-danger tabular-nums lg:text-[40px]">
          {t(gap.difference < 0 ? 'flow.dialog.short' : 'flow.dialog.over', {
            amount: m.money(Math.abs(gap.difference), account.account.currency),
          })}
        </p>
        <p className="m-0 text-sm leading-6 text-text-2">
          {t('flow.dialog.where', {
            account: m.account(account.account),
            start: t('flow.dayTime', {
              day: f.dateShort(gap.before.at),
              time: f.time(gap.before.at),
            }),
            end: t('flow.dayTime', { day: f.dateShort(gap.after.at), time: f.time(gap.after.at) }),
          })}
        </p>
      </div>
      <p className="m-0 text-sm leading-6 text-text-2">{t('flow.dialog.text')}</p>
      <TextAreaField
        label={t('flow.dialog.note')}
        hint={t('flow.dialog.hint')}
        rows={3}
        maxLength={500}
        value={note}
        error={tried && short ? t('flow.dialog.needed') : undefined}
        onChange={(event) => setNote(event.target.value)}
      />
    </Dialog>
  );
}
