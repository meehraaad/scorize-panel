import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Icon } from '@/components/ui/Icon';
import { StepBar } from '@/components/ui/Progress';
import type { ApplicantAccess } from '@/lib/applicant/access';
import { useFormat } from '@/lib/i18n/useFormat';
import type { ContractData } from '../api';
import { ContractGround, ContractTopBar, FOCUS_BAR } from './desk/OfferDesk';

type Prepayment = NonNullable<ApplicantAccess['prepayment']>;

const STEPS = ['agree', 'sign', 'pay', 'supervisor', 'open'] as const;

/**
 * The first step not done yet. Agreeing, signing and paying don't wait for each other (one may pay
 * before signing): the bar shows the earliest still open. Without `steps` (an older server) only
 * the prepayment is known, and the two before it count as done.
 */
function currentStep(steps: ContractData['steps'], paid: boolean): number {
  const done = [steps?.agreed ?? true, steps?.signed ?? true, steps ? steps.prepaid : paid];
  const open = done.indexOf(false);
  return open === -1 ? STEPS.indexOf('supervisor') : open;
}

/**
 * An approved contract whose case hasn't started (S46): what the contract is and the prepayment
 * (amount, state, the one way on: «پرداخت قسط اول»; how to pay is chosen on the payment page), then
 * the steps to the case. Quiet and light on the page's ground, framed by fine lines, plum only on
 * the state. Without the offer desk above it (which carries them), it brings the phone's contract
 * screen with it: the fixed header, the page's ground and the sticky pay bar, and the panel's tabs
 * step aside (`data-contract-focus`).
 */
export function StartHero({
  prepayment,
  contract,
}: {
  prepayment: Prepayment;
  contract: ContractData;
}) {
  const { t } = useTranslation('contract');
  const { t: tc } = useTranslation();
  const f = useFormat();
  const { status } = prepayment;
  const payment = `/payments/${String(prepayment.payment_id)}`;
  // In the contract's currency (a euro contract's prepayment is in euros).
  const amount = f.amountParts(prepayment.amount, prepayment.currency ?? null, t('start.toman'));
  const about = [
    f.list(contract.features.map((key) => t(`feature.${key}`))),
    f.list(contract.countries),
    f.list(contract.degrees.map((degree) => tc(`degree.${degree}`))),
  ]
    .filter(Boolean)
    .join(' · ');

  const action = (className: string) =>
    status === 'paid' ? null : status === 'review' ? (
      <Link to={payment} className={buttonClass('outline', className, 'lg')}>
        {t('start.open')}
      </Link>
    ) : (
      <Link to={payment} className={buttonClass('ink', className, 'lg')}>
        {t(status === 'declined' ? 'start.again' : 'start.pay')}
        <Icon name="chevronEnd" size={18} />
      </Link>
    );
  const bar = action('w-full');

  return (
    <section
      aria-label={t('start.title')}
      data-contract-focus
      className="flex flex-col gap-8 border-y border-hair py-8 lg:gap-10 lg:py-12"
    >
      {/* With the offer desk above, it carries the ground, the header and the bar. */}
      <div className="contents group-has-[[data-offer-desk]]/panel:hidden">
        <ContractGround />
        <div className="lg:hidden">
          <ContractTopBar />
        </div>
      </div>

      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <span className="flex items-center gap-3 text-caption font-semibold text-primary-text">
            <span aria-hidden="true" className="w-7 border-t border-current opacity-50" />
            {t(`start.badge.${status}`)}
          </span>
          <h2 className="m-0 font-display text-title leading-normal font-bold text-text">
            {t(`start.headline.${status}`)}
          </h2>
          <p className="m-0 max-w-[600px] text-body leading-8 text-text-2">
            {about && `${about}. `}
            {t(`start.text.${status}`)}
          </p>
        </div>

        <div className="flex min-w-0 flex-col justify-end gap-4 lg:border-s lg:border-hair lg:ps-14">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-small text-text-2">{t('start.prepayment')}</span>
            <span className="inline-flex items-center gap-2 rounded-full bg-tint px-3 py-1 text-caption font-semibold text-primary-text">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
              {t(`start.state.${status}`)}
            </span>
          </span>
          <span className="flex items-baseline gap-2.5">
            <span className="text-display font-extralight tracking-tight text-text tabular-nums">
              {amount.amount}
            </span>
            <span className="text-small font-semibold text-text-2">{amount.unit}</span>
          </span>
          {status !== 'paid' && (
            <div className="flex flex-col gap-2.5 pt-1 max-lg:hidden">
              {bar}
              {status !== 'review' && (
                <span className="text-caption text-text-2">{t('start.payNote')}</span>
              )}
            </div>
          )}
          {status !== 'paid' && status !== 'review' && (
            <span className="text-caption text-text-2 lg:hidden">{t('start.payNote')}</span>
          )}
        </div>
      </div>

      <StepBar
        label={t('start.steps')}
        tone="plum"
        steps={STEPS.map((step) => ({
          key: step,
          label: t(`start.step.${step}`),
          hint: t(`start.hint.${step}`),
        }))}
        current={currentStep(contract.steps, status === 'paid')}
        className="border-t border-hair pt-7"
      />

      {/* Phones: the way on stays at the foot of the screen (the desk's own bar when it is there). */}
      {bar && (
        <div className={`${FOCUS_BAR} group-has-[[data-offer-desk]]/panel:hidden`}>{bar}</div>
      )}
    </section>
  );
}
