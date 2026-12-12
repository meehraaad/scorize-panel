import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { TextAreaField } from '@/components/ui/TextField';
import { agreedBy, type Agreement } from '@/lib/agreement/api';
import { ApiError } from '@/lib/api/client';
import { keyOf, useClauseNames } from '@/lib/contractText';
import { useFormat } from '@/lib/i18n/useFormat';
import { SUPPORT_PHONE, formatPhone } from '@/lib/site';
import { toast } from '@/lib/toast';
import { useAskAboutOffer } from '../../mutations';
import { articlesOf } from './deskState';

/**
 * «سؤال دارم»: a written question about the contract, to the seller (as a ticket): about an article
 * or the whole contract. Their answer shows under «سؤال‌های شما» on the desk. Asked before agreeing,
 * agreeing waits for the answer; the dialog says so. The office's phone stays as a quiet way out.
 */
export function AskDialog({
  agreement,
  open,
  onClose,
}: {
  agreement: Agreement;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('contract');
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('offer.ask.title')}
      subtitle={t('offer.ask.text')}
      closeLabel={t('offer.ask.close')}
      size="center"
      guard
    >
      <AskForm agreement={agreement} onDone={onClose} />
    </Dialog>
  );
}

function AskForm({ agreement, onDone }: { agreement: Agreement; onDone: () => void }) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const ask = useAskAboutOffer();
  const nameOf = useClauseNames(agreement.clauses);
  const [clause, setClause] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  // Articles only: the customer asks about a part of the contract, not one line of it.
  const articles = articlesOf(agreement.clauses).flatMap((group) =>
    group.article ? [{ value: keyOf(group.article), label: nameOf(group.article) }] : [],
  );
  const holdsAgreeing = !agreedBy(agreement, 'customer');
  const phone = agreement.contact?.phone ?? SUPPORT_PHONE;
  const extension = agreement.contact?.extension ?? null;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!text.trim()) {
      setError(t('offer.ask.empty'));
      return;
    }
    ask.mutate(
      { version: agreement.version, clause, text: text.trim() },
      {
        onSuccess: () => {
          toast.success(t('offer.ask.sent'));
          onDone();
        },
        onError: (failure) =>
          toast.error(
            failure instanceof ApiError && failure.status === 409
              ? t('offer.changed')
              : t('offer.error'),
          ),
      },
    );
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <SelectField
        label={t('offer.ask.about')}
        value={clause}
        onChange={setClause}
        options={[{ value: '', label: t('offer.ask.whole') }, ...articles]}
      />
      <TextAreaField
        label={t('offer.ask.label')}
        rows={4}
        maxLength={2000}
        value={text}
        error={error}
        hint={holdsAgreeing ? t('offer.ask.holds') : undefined}
        onChange={(event) => {
          setText(event.target.value);
          setError(undefined);
        }}
      />
      <Button type="submit" variant="ink" size="lg" className="w-full" disabled={ask.isPending}>
        <Icon name="send" size={17} />
        {ask.isPending ? t('offer.ask.sending') : t('offer.ask.send')}
      </Button>
      <p className="m-0 flex flex-wrap items-center justify-center gap-x-1.5 text-caption text-text-2">
        {t('offer.ask.orCall')}
        <a href={`tel:${phone}`} dir="ltr" className="font-semibold text-text">
          {f.digits(formatPhone(phone))}
        </a>
        {extension && <span>{t('offer.ask.extension', { n: f.digits(extension) })}</span>}
      </p>
    </form>
  );
}
