import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import type { Account } from '../api';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { type PastePreview } from '../nextApi';
import { usePaste, usePreviewPaste } from '../nextMutations';

/**
 * «پیامک جاافتاده را بچسبانید» (mockup «صفحه‌های تازه»): a bank SMS the phone missed, pasted from
 * the bank's app by the account's holder. First what was read (nothing kept), then it is saved;
 * it never confirms a purchase by itself, and closes the account's gap when it was the missing
 * message. Django: `accounts/<id>/sms/paste/`.
 */
export default function PasteDialog({
  account,
  onClose,
}: {
  account: Account;
  onClose: () => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const preview = usePreviewPaste();
  const paste = usePaste();
  const [text, setText] = useState('');
  const [read, setRead] = useState<PastePreview | null>(null);
  const failed = (error: unknown) => toast.error(t(financeError(error)));
  const look = () =>
    preview.mutate({ account: account.id, text }, { onSuccess: setRead, onError: failed });
  const save = () =>
    paste.mutate(
      { account: account.id, text },
      {
        onSuccess: (answer) => {
          toast.success(t(answer.gap_closed ? 'paste.gapClosed' : 'paste.saved'));
          onClose();
        },
        onError: failed,
      },
    );
  const incoming = read?.direction === 'in';
  return (
    <Dialog
      open
      onClose={onClose}
      guard={text.trim() !== ''}
      title={read ? t('paste.readTitle') : t('paste.title')}
      closeLabel={t('close')}
      footer={
        read ? (
          <div className="flex w-full gap-2.5">
            <Button variant="outline" size="lg" shape="rounded" onClick={() => setRead(null)}>
              {t('paste.edit')}
            </Button>
            <Button
              size="lg"
              shape="rounded"
              className="flex-1 font-extrabold"
              disabled={read.duplicate || paste.isPending}
              onClick={save}
            >
              {t('paste.save')}
            </Button>
          </div>
        ) : (
          <Button
            variant="dark"
            size="lg"
            shape="rounded"
            className="w-full font-extrabold"
            disabled={!text.trim() || preview.isPending}
            onClick={look}
          >
            {t('paste.read')}
          </Button>
        )
      }
    >
      {read ? (
        <div className="flex flex-col gap-4">
          <div
            className={`flex flex-col items-center gap-1 rounded-[20px] px-4 py-5 text-center ${
              incoming ? 'bg-good-tint text-good' : 'bg-danger-tint text-danger'
            }`}
          >
            <span className="text-[13px]">
              {t(incoming ? 'paste.in' : 'paste.out', { account: m.account(account) })}
            </span>
            <strong className="text-[32px] leading-tight font-extrabold tabular-nums">
              {m.signed(incoming ? '+' : '−', read.amount)}
            </strong>
            <span className="text-[13px]">{t('currency.toman')}</span>
          </div>
          <dl className="m-0 overflow-hidden rounded-2xl text-[13px] shadow-[inset_0_0_0_1px_var(--hair)]">
            <div className="flex justify-between px-4 py-3">
              <dt className="text-text-2">{t('paste.when')}</dt>
              <dd className="m-0 font-bold">
                {read.occurred_at ? f.dateTime(read.occurred_at) : t('paste.noTime')}
              </dd>
            </div>
            <div className="flex justify-between border-t border-hair px-4 py-3">
              <dt className="text-text-2">{t('paste.balance')}</dt>
              <dd className="m-0 font-bold tabular-nums">
                {read.balance === null ? t('paste.noBalance') : m.toman(read.balance)}
              </dd>
            </div>
          </dl>
          {read.duplicate ? (
            <p className="m-0 rounded-2xl bg-warn-tint px-4 py-3 text-[13px] text-warn">
              {t('paste.duplicate')}
            </p>
          ) : (
            <p className="m-0 text-[12px] text-text-2">{t('paste.after')}</p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <TextAreaField
            label={t('paste.text')}
            rows={6}
            maxLength={1000}
            dir="auto"
            value={text}
            disabled={preview.isPending}
            onChange={(event) => setText(event.target.value)}
          />
          <p className="m-0 flex gap-2 text-[12px] leading-6 text-text-2">
            <Icon name="lock" size={16} className="mt-1 flex-none" />
            {t('paste.never')}
          </p>
        </div>
      )}
    </Dialog>
  );
}
