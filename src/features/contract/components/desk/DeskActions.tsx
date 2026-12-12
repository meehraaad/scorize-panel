import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Icon, type IconName } from '@/components/ui/Icon';
import type { Agreement } from '@/lib/agreement/api';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { SUPPORT_PHONE, formatPhone } from '@/lib/site';
import { toast } from '@/lib/toast';
import { useAgreeToOffer } from '../../mutations';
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
  /** Points at the customer's details that agreeing still waits for. */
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
  const details = stage === 'details';
  return (
    <>
      <div className={`flex gap-2 ${wide ? 'flex-col' : ''}`}>
        <button
          type="button"
          className={`${MAIN} ${wide ? '' : 'flex-1'}`}
          disabled={locked || agree.isPending}
          onClick={() => {
            // Agreeing waits for the details: the button saves them, or shows what is missing.
            if (details) {
              onDetails();
              return;
            }
            agree.mutate(agreement.version, {
              onSuccess: () => toast.success(t('offer.agreedToast')),
              onError: (error) =>
                toast.error(
                  error instanceof ApiError && error.status === 409
                    ? t('offer.changed')
                    : t('offer.error'),
                ),
            });
          }}
        >
          <Icon name={locked ? 'lock' : details ? 'user' : 'pen'} size={17} />
          {details ? t('offer.submitDetails') : t('offer.agree')}
        </button>
        <button type="button" className={SECOND} onClick={() => setAsking(true)}>
          {wide ? t('offer.ask') : t('offer.askShort')}
        </button>
      </div>
      {!details && (
        <span className="text-center text-caption leading-6 text-text-2">
          {t(locked ? 'offer.lockedNote' : 'offer.agreeNote')}
        </span>
      )}
      <ContactDialog agreement={agreement} open={asking} onClose={() => setAsking(false)} />
    </>
  );
}

/** A question: whom to call at the office, their seller and extension. */
function ContactDialog({
  agreement,
  open,
  onClose,
}: {
  agreement: Agreement;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const phone = agreement.contact?.phone ?? SUPPORT_PHONE;
  const seller =
    agreement.contact?.seller ??
    agreement.parties.find((row) => row.party === 'seller')?.name ??
    '';
  const extension = agreement.contact?.extension ?? null;
  const rows: { key: string; icon: IconName; label: string; value: string; ltr?: boolean }[] = [
    ...(seller
      ? [{ key: 'seller', icon: 'user' as const, label: t('offer.contact.seller'), value: seller }]
      : []),
    {
      key: 'phone',
      icon: 'phone',
      label: t('offer.contact.phone'),
      value: f.digits(formatPhone(phone)),
      ltr: true,
    },
    ...(extension
      ? [
          {
            key: 'extension',
            icon: 'tag' as const,
            label: t('offer.contact.extension'),
            value: f.digits(extension),
            ltr: true,
          },
        ]
      : []),
  ];
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('offer.contact.title')}
      subtitle={t('offer.contact.text')}
      closeLabel={t('offer.contact.close')}
      size="center"
    >
      <div className="flex flex-col gap-4">
        <dl className="m-0 flex flex-col rounded-[20px] bg-canvas px-4">
          {rows.map((row) => (
            <div
              key={row.key}
              className="flex min-h-14 items-center gap-3 border-b border-hair py-3 last:border-b-0"
            >
              <span
                aria-hidden="true"
                className="flex size-9 flex-none items-center justify-center rounded-full bg-tint text-primary-text"
              >
                <Icon name={row.icon} size={16} />
              </span>
              <dt className="flex-1 text-label text-text-2">{row.label}</dt>
              <dd className="m-0 text-body font-bold" dir={row.ltr ? 'ltr' : undefined}>
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
        <a
          href={`tel:${phone}`}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary text-button font-bold text-on-primary"
        >
          <Icon name="phone" size={17} />
          {t('offer.contact.call')}
        </a>
        <Button variant="quiet" onClick={onClose}>
          {t('offer.contact.close')}
        </Button>
      </div>
    </Dialog>
  );
}
