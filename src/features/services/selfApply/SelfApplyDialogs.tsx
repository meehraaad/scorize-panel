import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { TextAreaField } from '@/components/ui/TextField';
import { buttonClass } from '@/components/ui/buttonStyles';
import { ApiError } from '@/lib/api/client';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import type { SelfApplyKind } from './api';
import { useAskSelfApply, useBuySelfApply } from './mutations';

/** The online buy's refusals the person can act on (lang `api/applicant/v1/online.py`). */
const BUY_CODES = ['has_contract', 'has_case', 'open_offer', 'no_price'] as const;
type BuyCode = (typeof BUY_CODES)[number];
const buyCode = (error: unknown): BuyCode | null => {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const code = (error.body as { code?: unknown } | null)?.code;
  return BUY_CODES.find((known) => known === code) ?? null;
};

/** A done step's round green check (the made contract, the sent question). */
function DoneMark() {
  return (
    <span className="inline-flex size-14 items-center justify-center rounded-full bg-good-tint text-good">
      <Icon name="check" size={28} />
    </span>
  );
}

/**
 * «شروع اپلای»: what the contract holds and its price, then «ساخت قرارداد و ادامه» makes the pending
 * contract. Made: the way to its text on the contract page, where «موافقم» opens the payment.
 */
export function BuyDialog({
  kind,
  open,
  onClose,
}: {
  kind: SelfApplyKind;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const buy = useBuySelfApply();
  const made = buy.isSuccess;
  const price = f.amountParts(kind.price, kind.currency, t('selfApply.toman'));
  const rows = [
    ['duration', 'durationValue'],
    ['includes', 'includesValue'],
    ['with', 'withValue'],
  ] as const;

  const close = () => {
    onClose();
    if (!buy.isPending) buy.reset();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      size="center"
      title={made ? t('selfApply.sheet.made') : t('selfApply.title')}
      closeLabel={t('selfApply.sheet.close')}
    >
      {made ? (
        <div className="flex flex-col items-center gap-4 pb-2 text-center">
          <DoneMark />
          <p className="m-0 max-w-[36ch] text-body leading-7 text-text-2">
            {t('selfApply.sheet.madeText')}
          </p>
          <Link to="/contract" className={buttonClass('cta', 'w-full', 'lg', 'soft')}>
            {t('selfApply.sheet.read')}
          </Link>
          <button type="button" onClick={close} className={buttonClass('quiet', 'w-full')}>
            {t('selfApply.sheet.later')}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <dl className="m-0 flex flex-col">
            {rows.map(([term, value]) => (
              <div
                key={term}
                className="flex items-baseline justify-between gap-4 border-b border-hair py-3"
              >
                <dt className="text-small text-text-2">{t(`selfApply.sheet.${term}`)}</dt>
                <dd className="m-0 text-end text-body font-semibold">
                  {t(`selfApply.sheet.${value}`)}
                </dd>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-4 py-4">
              <dt className="text-small text-text-2">{t('selfApply.sheet.amount')}</dt>
              <dd className="m-0 text-[24px] font-extrabold tabular-nums">
                {price.amount} <span className="text-body font-semibold">{price.unit}</span>
              </dd>
            </div>
          </dl>
          <button
            type="button"
            disabled={buy.isPending}
            onClick={() =>
              buy.mutate(kind.id, {
                onError: (error) => {
                  const code = buyCode(error);
                  toast.error(t(code ? `selfApply.sheet.${code}` : 'selfApply.sheet.error'));
                  if (code) onClose();
                },
              })
            }
            className={buttonClass('cta', 'h-14 w-full', 'lg', 'soft')}
          >
            {buy.isPending ? t('selfApply.sheet.making') : t('selfApply.sheet.make')}
          </button>
          <p className="m-0 text-center text-label leading-6 text-text-2">
            {t('selfApply.sheet.note')}
          </p>
        </div>
      )}
    </Dialog>
  );
}

/** «سؤال دارم»: the question goes to sales as a new lead; an advisor calls back. */
export function AskDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation('services');
  const ask = useAskSelfApply();
  const [text, setText] = useState('');
  const sent = ask.isSuccess;

  const close = () => {
    onClose();
    if (sent) {
      setText('');
      ask.reset();
    }
  };
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = text.trim();
    if (!question) return;
    ask.mutate(question, {
      onError: (error) =>
        toast.error(
          t(
            error instanceof ApiError && error.status === 429
              ? 'selfApply.askDialog.throttled'
              : 'selfApply.askDialog.error',
          ),
        ),
    });
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      size="center"
      guard={!sent && text.trim().length > 0}
      title={sent ? t('selfApply.askDialog.sent') : t('selfApply.askDialog.title')}
      closeLabel={t('selfApply.sheet.close')}
    >
      {sent ? (
        <div className="flex flex-col items-center gap-4 pb-2 text-center">
          <DoneMark />
          <p className="m-0 max-w-[36ch] text-body leading-7 text-text-2">
            {t('selfApply.askDialog.sentText')}
          </p>
          <button type="button" onClick={close} className={buttonClass('outline', 'w-full', 'lg')}>
            {t('selfApply.askDialog.ok')}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-5">
          <p className="m-0 text-body leading-7 text-text-2">{t('selfApply.askDialog.text')}</p>
          <TextAreaField
            label={t('selfApply.askDialog.label')}
            placeholder={t('selfApply.askDialog.placeholder')}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
            }}
            maxLength={1000}
            rows={4}
            required
          />
          <button
            type="submit"
            disabled={ask.isPending || !text.trim()}
            className={buttonClass('ink', 'w-full', 'lg', 'soft')}
          >
            {ask.isPending ? t('selfApply.askDialog.sending') : t('selfApply.askDialog.send')}
          </button>
          {ON_SERVER.bookingCalendar && (
            <Link
              to="/consultations/book"
              className="self-center text-small font-semibold text-primary-text underline-offset-4 hover:underline"
            >
              {t('selfApply.askDialog.book')}
            </Link>
          )}
        </form>
      )}
    </Dialog>
  );
}
