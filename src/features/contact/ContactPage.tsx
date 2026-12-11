import { useTranslation } from 'react-i18next';
import { buttonClass } from '@/components/ui/buttonStyles';
import { CopyButton } from '@/components/ui/CopyButton';
import { Icon } from '@/components/ui/Icon';
import { PageHeader } from '@/components/ui/PageHeader';
import { PageStack } from '@/components/ui/PageColumns';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { useFormat } from '@/lib/i18n/useFormat';
import { formatPhone, SUPPORT_PHONE } from '@/lib/site';
import { ConsultationCard } from './ConsultationCard';
import { PhoneArtwork } from './PhoneArtwork';
import { PhoneLineStatus } from './PhoneLineStatus';

export default function ContactPage() {
  const { t } = useTranslation('contact');
  const format = useFormat();

  return (
    <div className="mx-auto max-w-5xl">
      <PageStack>
        <PageHeader title={t('title')} />
        <section
          aria-labelledby="support-line"
          className="grid items-center rounded-card text-on-hero shadow-luxe bg-luxe md:min-h-96 md:grid-cols-2"
        >
          <PhoneArtwork />
          <div className="min-w-0 px-6 pt-2 pb-10 md:row-start-1 md:px-10 md:py-12 lg:px-14">
            <h2 id="support-line" className="text-caption font-bold text-luxe-gold-light">
              {t('line')}
            </h2>
            <p className="mt-2 max-w-sm text-lead text-on-luxe-2">{t('description')}</p>
            {ON_SERVER.applicantPhoneStatus && <PhoneLineStatus />}
            <p className="mt-5 font-bold md:mt-7">
              <bdi dir="ltr" className="text-title leading-tight tabular-nums">
                {format.digits(formatPhone(SUPPORT_PHONE))}
              </bdi>
            </p>
            <div className="mt-5 flex items-center gap-3">
              <a
                href={`tel:${SUPPORT_PHONE}`}
                className={buttonClass(
                  'cta',
                  'flex-1 focus-visible:outline-on-hero sm:flex-none',
                  'lg',
                )}
              >
                <Icon name="phone" />
                {t('call')}
              </a>
              <CopyButton
                text={SUPPORT_PHONE}
                label={t('copy')}
                tone="inherit"
                className="border border-hero-line bg-hero-raised hover:bg-hero-line focus-visible:outline-on-hero"
              />
            </div>
          </div>
        </section>
        <ConsultationCard />
      </PageStack>
    </div>
  );
}
