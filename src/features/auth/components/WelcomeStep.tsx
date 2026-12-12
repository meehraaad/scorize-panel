import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { SITE } from '@/lib/site';
import { StepHeader } from './StepHeader';
import { MainButton } from './StepParts';

interface Props {
  firstName: string;
  pending: boolean;
  onContinue: () => void;
}

const NEXT_STEPS = [
  { id: 'estimate', href: SITE.estimateAdmission },
  { id: 'consultation', href: SITE.consultation },
  { id: 'samples', href: SITE.admissionSamples },
] as const;

/** Right after sign-up: what to do first on Scorize, then into the panel. */
export function WelcomeStep({ firstName, pending, onContinue }: Props) {
  const { t } = useTranslation('auth');

  return (
    <div className="flex flex-col gap-7">
      {/* A small luxe seal: plum with a gold rim and a gold check. */}
      <span className="flex size-[68px] items-center justify-center rounded-full text-luxe-gold-light shadow-luxe bg-luxe-soft">
        <Icon name="check" size={28} />
      </span>
      <StepHeader title={t('welcome.title', { name: firstName })}>{t('welcome.body')}</StepHeader>
      <nav aria-labelledby="welcome-next" className="flex flex-col">
        <h2 id="welcome-next" className="m-0 pb-1.5 text-[13px] font-medium text-text-2">
          {t('welcome.startHere')}
        </h2>
        {NEXT_STEPS.map((item) => (
          <a
            key={item.id}
            href={item.href}
            className="group flex min-h-14 items-center gap-3 py-2 text-text shadow-[inset_0_1px_0_var(--hair)] last:shadow-[inset_0_1px_0_var(--hair),inset_0_-1px_0_var(--hair)]"
          >
            <span className="flex flex-1 flex-col">
              <span className="text-[15px] font-semibold">
                {t(`welcome.next.${item.id}.title`)}
              </span>
              <span className="text-[13px] text-text-2">{t(`welcome.next.${item.id}.text`)}</span>
            </span>
            <Icon name="chevronEnd" size={16} className="text-text-2 group-hover:text-text" />
          </a>
        ))}
      </nav>
      <MainButton type="button" pending={pending} onClick={onContinue}>
        {t('welcome.enterPanel')}
      </MainButton>
    </div>
  );
}
