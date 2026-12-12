import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Icon, type IconName } from '@/components/ui/Icon';
import type { Agreement } from '@/lib/agreement/api';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { useAgreeToOffer } from '../../mutations';
import { AskDialog } from './AskDialog';
import { deskStage, type NextStep } from './deskState';

/** The question button beside the main one: a quiet outline on the page's light ground. */
const SECOND =
  'inline-flex h-12 flex-none cursor-pointer items-center justify-center gap-1.5 rounded-full bg-surface/70 px-[18px] text-label font-semibold text-text shadow-[inset_0_0_0_1px_var(--line-2)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--line-3)] lg:h-14';

/**
 * The contract's one next step as its main button (complete the details, agree, sign, pay the
 * first instalment, or locked while a question waits), the question button beside it, and a line
 * under them. With nothing left to do now: where things stand. `wide`: the side card's layout
 * (stacked); otherwise the phone's sticky bar (side by side). The payment's way (online, card
 * transfer, cash) is chosen on the payment page, so this screen only leads there.
 */
export function DeskActions({
  agreement,
  next,
  wide,
  onDetails,
  onSign,
}: {
  agreement: Agreement | null;
  next: NextStep;
  wide: boolean;
  /** Shows the details the contract still needs, or saves them. */
  onDetails: () => void;
  /** Opens the signing: the way to sign, or the texted code. */
  onSign: () => void;
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const agree = useAgreeToOffer();
  const [asking, setAsking] = useState(false);
  const stage = agreement ? deskStage(agreement) : null;
  const width = wide ? 'w-full' : 'min-w-0 flex-1';

  const main = (icon: IconName, label: string, onClick?: () => void, disabled = false) => (
    <button
      type="button"
      className={buttonClass('ink', width, 'lg')}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} size={17} />
      <span className="truncate">{label}</span>
    </button>
  );

  let button = null;
  if (next.kind === 'details') button = main('user', t('offer.next.details'), onDetails);
  else if (next.kind === 'review') button = main('lock', t('offer.next.review'), undefined, true);
  else if (next.kind === 'sign') button = main('pen', t('offer.next.sign'), onSign);
  else if (next.kind === 'agree' && agreement)
    button = main(
      'pen',
      t('offer.agree'),
      () =>
        agree.mutate(agreement.version, {
          onSuccess: () => toast.success(t('offer.agreedToast')),
          onError: (error) =>
            toast.error(
              error instanceof ApiError && error.status === 409
                ? t('offer.changed')
                : t('offer.error'),
            ),
        }),
      agree.isPending,
    );
  else if (next.kind === 'pay')
    button = (
      <Link to={`/payments/${String(next.payment)}`} className={buttonClass('ink', width, 'lg')}>
        <Icon name="card" size={17} />
        <span className="truncate">{t(next.again ? 'offer.next.payAgain' : 'offer.next.pay')}</span>
      </Link>
    );
  else if (next.kind === 'paying')
    button = (
      <Link
        to={`/payments/${String(next.payment)}`}
        className={buttonClass('outline', width, 'lg')}
      >
        <Icon name="clock" size={17} />
        <span className="truncate">{t('offer.next.paying')}</span>
      </Link>
    );

  // Nothing is theirs to do now: where it stands, in one quiet line (and the question button).
  const status = (
    <div
      className={`flex min-h-12 items-center gap-2.5 rounded-full px-4 text-small font-semibold shadow-[inset_0_0_0_1px_var(--line-2)] lg:min-h-14 ${width}`}
    >
      <span className="flex size-6 flex-none items-center justify-center rounded-full bg-tint text-primary-text">
        <Icon name="check" size={14} />
      </span>
      <span className="truncate">
        {stage === 'done'
          ? t('offer.doneBar', { n: f.number(agreement?.parties.length ?? 0) })
          : stage === 'mine'
            ? t('offer.mineBar')
            : t('offer.next.wait')}
      </span>
    </div>
  );

  const note =
    next.kind === 'agree'
      ? t('offer.agreeNote')
      : next.kind === 'review'
        ? t('offer.lockedNote')
        : next.kind === 'wait' && (stage === 'mine' || stage === 'done')
          ? t(stage === 'done' ? 'offer.doneNote' : 'offer.mineNote')
          : null;

  return (
    <>
      <div className={`flex gap-2 ${wide ? 'flex-col' : ''}`}>
        {button ?? status}
        {agreement && (
          <button
            type="button"
            className={`${SECOND} ${wide ? 'w-full' : ''}`}
            onClick={() => setAsking(true)}
          >
            <Icon name="chat" size={16} />
            {wide ? t('offer.ask.button') : t('offer.askShort')}
          </button>
        )}
      </div>
      {note && wide && (
        <span className="text-center text-caption leading-6 text-text-2">{note}</span>
      )}
      {agreement && (
        <AskDialog agreement={agreement} open={asking} onClose={() => setAsking(false)} />
      )}
    </>
  );
}
