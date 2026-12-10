import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CaseHero } from '@/components/applicant/CaseHero';
import hero from '@/components/applicant/heroCard.module.css';
import { CallRequestButton } from '@/components/applicant/CallRequest';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Icon } from '@/components/ui/Icon';
import type { ApplicantAccess } from '@/lib/applicant/access';

/**
 * The tab's promise without a contract, on the plum card the case tabs share (mockup «پنل مشتری
 * بدون قرارداد»): they approve every university, the team sends and follows up. A consultation in
 * white, a call in glass, the price in one line.
 */
export function GuestHero({ access }: { access: ApplicantAccess }) {
  const { t } = useTranslation('applications');
  return (
    <CaseHero
      id="apps-guest"
      tone="plum"
      badge={
        <>
          <Icon name="lock" size={13} />
          {t('guest.chip')}
        </>
      }
      title={t('guest.title')}
      text={t('guest.text')}
      ring={null}
      action={
        <div className="mt-1 flex flex-col gap-2.5">
          <div className="flex gap-2.5">
            <Link
              to="/consultations/book"
              className={buttonClass(
                'light',
                'h-[46px]! flex-1 font-extrabold lg:flex-none lg:px-8',
              )}
            >
              {t('guest.book')}
            </Link>
            <CallRequestButton
              label={t('guest.call')}
              className={`${hero.glass} inline-flex h-[46px] flex-1 items-center justify-center rounded-full px-5 text-[15px] font-bold text-white lg:flex-none`}
              phone={access.phone}
              topic="admission"
              page="applications"
              reason="guest"
            />
          </div>
          <span className="text-xs text-white/65">{t('guest.price')}</span>
        </div>
      }
    />
  );
}
