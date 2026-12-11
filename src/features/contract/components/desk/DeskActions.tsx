import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { TextAreaField } from '@/components/ui/TextField';
import type { Agreement } from '@/lib/agreement/api';
import { ApiError } from '@/lib/api/client';
import { keyOf, useClauseNames } from '@/lib/contractText';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { useAgreeToOffer, useAskAboutOffer } from '../../mutations';
import type { DeskStage } from './deskState';

/** The gold "I agree" and the plum-outlined question button, as the desk's bar draws them. */
const MAIN =
  'inline-flex h-12 items-center justify-center gap-2 rounded-full bg-cta-gold text-button font-bold transition-[filter] hover:brightness-105 disabled:bg-none disabled:bg-track disabled:text-text-2 disabled:shadow-none disabled:hover:brightness-100 lg:h-14';
const SECOND =
  'inline-flex h-12 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-academy-paper px-[18px] text-label font-semibold text-academy-bronze shadow-[inset_0_0_0_1px_var(--academy-rim)] lg:h-12';

/**
 * The desk's one action, by stage: agree to this version (or ask first), agreeing locked while a
 * question waits, or what happens now that the customer agreed. `wide`: the side card's layout
 * (buttons stacked); otherwise the phone's bar (side by side).
 */
export function DeskActions({
  agreement,
  stage,
  wide,
  onDetails,
}: {
  agreement: Agreement;
  stage: DeskStage;
  wide: boolean;
  /** Opens the customer's details (agreeing waits for them). */
  onDetails: () => void;
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const agree = useAgreeToOffer();
  const [asking, setAsking] = useState(false);
  const version = f.number(agreement.version);

  if (stage === 'done' || stage === 'mine') {
    const text =
      stage === 'done'
        ? t('offer.doneBar', { n: f.number(agreement.parties.length) })
        : t('offer.mineBar');
    return wide ? (
      <div className="flex flex-col gap-1.5 rounded-[18px] bg-hero p-4 text-on-hero shadow-[inset_0_0_0_1px_var(--luxe-line)]">
        <span className="text-body font-bold text-luxe-gold-light">
          {stage === 'done' ? t('offer.doneTitle', { n: version }) : t('offer.mineTitle')}
        </span>
        <span className="text-label leading-7 text-on-luxe-2">
          {t(stage === 'done' ? 'offer.doneNote' : 'offer.mineNote')}
        </span>
      </div>
    ) : (
      <>
        <div className="flex min-h-12 items-center justify-center gap-2.5 rounded-full bg-hero px-4 text-small font-semibold text-on-hero shadow-[inset_0_0_0_1px_var(--luxe-line)]">
          <span className="flex size-6 flex-none items-center justify-center rounded-full bg-luxe-gold">
            <Icon name="check" size={14} />
          </span>
          {text}
        </div>
        <span className="text-center text-caption text-text-2">
          {t(stage === 'done' ? 'offer.doneNote' : 'offer.mineNote')}
        </span>
      </>
    );
  }

  const locked = stage === 'review';
  if (stage === 'details')
    return (
      <>
        <div className={`flex gap-2 ${wide ? 'flex-col' : ''}`}>
          <button type="button" className={`${MAIN} ${wide ? '' : 'flex-1'}`} onClick={onDetails}>
            <Icon name="user" size={17} />
            {t('offer.details.fill')}
          </button>
          <button type="button" className={SECOND} onClick={() => setAsking(true)}>
            {wide ? t('offer.ask') : t('offer.askShort')}
          </button>
        </div>
        <span className="text-center text-caption leading-6 text-text-2">
          {t('offer.detailsNote')}
        </span>
        <AskDialog agreement={agreement} open={asking} onClose={() => setAsking(false)} />
      </>
    );
  return (
    <>
      <div className={`flex gap-2 ${wide ? 'flex-col' : ''}`}>
        <button
          type="button"
          className={`${MAIN} ${wide ? '' : 'flex-1'}`}
          disabled={locked || agree.isPending}
          onClick={() =>
            agree.mutate(agreement.version, {
              onSuccess: () => toast.success(t('offer.agreedToast')),
              onError: (error) =>
                toast.error(
                  error instanceof ApiError && error.status === 409
                    ? t('offer.changed')
                    : t('offer.error'),
                ),
            })
          }
        >
          <Icon name={locked ? 'lock' : 'pen'} size={17} />
          {locked ? t('offer.agree') : t('offer.agreeVersion', { n: version })}
        </button>
        <button type="button" className={SECOND} onClick={() => setAsking(true)}>
          {locked ? t('offer.askMore') : wide ? t('offer.ask') : t('offer.askShort')}
        </button>
      </div>
      <span className="text-center text-caption leading-6 text-text-2">
        {t(locked ? 'offer.lockedNote' : 'offer.agreeNote')}
      </span>
      <AskDialog agreement={agreement} open={asking} onClose={() => setAsking(false)} />
    </>
  );
}

/** A question or a change request on this version: about the whole contract or one of its clauses. */
function AskDialog({
  agreement,
  open,
  onClose,
}: {
  agreement: Agreement;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('contract');
  const ask = useAskAboutOffer();
  const [clause, setClause] = useState('');
  const [text, setText] = useState('');
  const nameOf = useClauseNames(agreement.clauses);
  const changed = agreement.clauses.filter(
    (row) => row.change !== null && row.change !== 'removed',
  );
  const formId = 'offer-ask-form';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('offer.ask')}
      subtitle={t('offer.askHint')}
      closeLabel={t('offer.cancel')}
      size="center"
      guard={text.trim() !== ''}
      footer={
        <div className="flex w-full flex-col gap-1">
          <Button type="submit" form={formId} disabled={ask.isPending || !text.trim()}>
            {t('offer.send')}
          </Button>
          <Button variant="quiet" onClick={onClose}>
            {t('offer.cancel')}
          </Button>
        </div>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
          event.preventDefault();
          if (!text.trim()) return;
          ask.mutate(
            { version: agreement.version, clause, text: text.trim() },
            {
              onSuccess: () => {
                setText('');
                setClause('');
                onClose();
                toast.success(t('offer.sent'));
              },
              onError: () => toast.error(t('offer.error')),
            },
          );
        }}
      >
        <ChoiceGroup
          legend={t('offer.about')}
          look="chips"
          value={clause}
          onChange={setClause}
          options={[
            { value: '', label: t('offer.whole') },
            ...changed.map((row) => ({ value: keyOf(row), label: nameOf(row) })),
          ]}
        />
        <TextAreaField
          label={t('offer.askLabel')}
          rows={4}
          maxLength={2000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </form>
    </Dialog>
  );
}
