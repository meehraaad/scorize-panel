import { useQueryClient } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { FileDrop, PickedFile } from '@/components/ui/Files';
import { Notice } from '@/components/ui/Notice';
import { SectionCard } from '@/components/ui/SectionCard';
import { ApiError } from '@/lib/api/client';
import { checkFile, extensionOf, type FileProblem } from '@/lib/files';
import { useFormat } from '@/lib/i18n/useFormat';
import { UploadFailed } from '@/lib/upload';
import {
  hasAccount,
  MAX_RECEIPT_BYTES,
  paymentQuery,
  RECEIPT_TYPES,
  type PaymentData,
} from '../api';
import { useUploadReceipt } from '../mutations';

const RULE = { types: RECEIPT_TYPES, maxBytes: MAX_RECEIPT_BYTES };
const INPUT_ID = 'payment-receipt';
const ERROR_ID = `${INPUT_ID}-error`;

/** Card transfer: the account to pay into (copyable), then the receipt file. */
/** `onOnline`: switch to the bank gateway; absent when it can't take this currency. */
export function ReceiptForm({
  payment,
  onOnline,
}: {
  payment: PaymentData;
  onOnline?: (() => void) | undefined;
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const upload = useUploadReceipt();
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<{ problem: FileProblem; size: number } | null>(null);
  const [pickFirst, setPickFirst] = useState(false);
  // The account shown was turned off before the receipt came: the invoice now shows another card.
  const [moved, setMoved] = useState(false);
  const client = useQueryClient();

  const choose = (picked: File | undefined) => {
    setPickFirst(false);
    if (!picked) return;
    const found = checkFile(picked, RULE);
    setProblem(found ? { problem: found, size: picked.size } : null);
    setFile(found ? null : picked);
  };

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!file) {
      setPickFirst(true);
      return;
    }
    send(file);
  };
  // On success the invoice turns to "in review" and the page shows that instead of this form.
  const send = (picked: File) => {
    setMoved(false);
    upload.mutate(
      {
        id: payment.id,
        file: picked,
        messages: { failed: t('payment.receipt.error'), retry: () => send(picked) },
      },
      {
        onError: (error) => {
          const closed =
            error instanceof UploadFailed &&
            error.errors.some(
              (item) =>
                item instanceof ApiError &&
                (item.body as { code?: unknown } | null)?.code === 'account_closed',
            );
          if (!closed) return;
          setMoved(true);
          void client.invalidateQueries({ queryKey: paymentQuery(payment.id).queryKey });
        },
      },
    );
  };

  if (!hasAccount(payment))
    return (
      <SectionCard variant="panel" id="payment-receipt-title" title={t('payment.receipt.title')}>
        <Notice tone="warn">
          <span className="flex flex-col gap-1">
            <b>{t('payment.receipt.noAccount')}</b>
            <span>{t('payment.receipt.noAccountText')}</span>
          </span>
        </Notice>
        {onOnline && (
          <Button variant="outline" onClick={onOnline}>
            {t('payment.receipt.toOnline')}
          </Button>
        )}
      </SectionCard>
    );

  return (
    <SectionCard
      variant="panel"
      id="payment-receipt-title"
      title={t('payment.receipt.title')}
      subtitle={t('payment.receipt.subtitle')}
    >
      {payment.bank.changed_at && (
        <Notice tone="info">
          {t('payment.receipt.changed', { date: f.date(payment.bank.changed_at) })}
        </Notice>
      )}
      {payment.bank.bank && (
        <p className="m-0 text-sm">
          {t('payment.receipt.bank')} <b>{payment.bank.bank}</b>
        </p>
      )}
      {payment.bank.card && <CopyRow label={t('payment.receipt.card')} value={payment.bank.card} />}
      {payment.bank.iban && <CopyRow label={t('payment.receipt.iban')} value={payment.bank.iban} />}
      {payment.bank.code && (
        <>
          <CopyRow label={t('payment.receipt.code')} value={payment.bank.code} />
          <p className="m-0 text-sm text-text-2">{t('payment.receipt.codeHint')}</p>
        </>
      )}
      <p className="m-0 text-sm">
        {t('payment.receipt.holder')} <b>{payment.bank.holder}</b>
      </p>

      <form noValidate onSubmit={submit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <label htmlFor={INPUT_ID} className="text-[15px] font-semibold">
            {t('payment.receipt.file')}
          </label>
          <span className="text-sm leading-7 text-text-2">
            {t('payment.receipt.hint', { size: f.fileSize(MAX_RECEIPT_BYTES) })}
          </span>
        </div>
        {file ? (
          <PickedFile
            ext={extensionOf(file.name)}
            name={file.name}
            meta={t('payment.receipt.ready', { size: f.fileSize(file.size) })}
            removeLabel={t('payment.receipt.remove')}
            disabled={upload.isPending}
            onRemove={() => setFile(null)}
          />
        ) : (
          <FileDrop
            id={INPUT_ID}
            accept={RECEIPT_TYPES}
            disabled={upload.isPending}
            errorId={problem ? ERROR_ID : null}
            chooseLabel={t('payment.receipt.choose')}
            hint={t('payment.receipt.dropHint')}
            touchHint={t('payment.receipt.dropHintTouch')}
            onFile={choose}
          />
        )}
        {problem && (
          <p id={ERROR_ID} className="m-0 text-sm leading-6 text-danger">
            {problem.problem === 'tooBig'
              ? t('payment.receipt.tooBig', {
                  size: f.fileSize(problem.size),
                  max: f.fileSize(MAX_RECEIPT_BYTES),
                })
              : t('payment.receipt.badType')}
          </p>
        )}
        {pickFirst && <Notice tone="error">{t('payment.receipt.pickFirst')}</Notice>}
        {moved && <Notice tone="warn">{t('payment.receipt.accountClosed')}</Notice>}
        <div className="flex flex-wrap gap-2">
          {onOnline && (
            <Button
              variant="outline"
              className="flex-[1_1_auto]"
              disabled={upload.isPending}
              onClick={onOnline}
            >
              {t('payment.receipt.toOnline')}
            </Button>
          )}
          <Button type="submit" className="flex-[2_1_auto]" disabled={upload.isPending}>
            {upload.isPending ? t('payment.receipt.sending') : t('payment.receipt.submit')}
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}

/** A number to copy into the banking app (card, IBAN). */
function CopyRow({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation('contract');
  return (
    <div className="flex items-center gap-2.5 rounded-2xl bg-canvas px-3.5 py-3">
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-xs text-text-2">{label}</span>
        <span
          dir="ltr"
          className="text-sm font-bold tracking-[.04em] break-all tabular-nums lg:text-[17px] rtl:text-end"
        >
          {value}
        </span>
      </span>
      <CopyButton
        text={value.replace(/\s/g, '')}
        label={t('payment.receipt.copyLabel', { name: label })}
      />
    </div>
  );
}
