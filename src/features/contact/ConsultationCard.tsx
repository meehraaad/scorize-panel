import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Icon } from '@/components/ui/Icon';
import { SectionCard } from '@/components/ui/SectionCard';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { SITE } from '@/lib/site';

export function ConsultationCard() {
  const { t } = useTranslation('contact');
  const actionClass = buttonClass('outline', 'w-full sm:w-auto');
  const action = (
    <>
      {t('consultation.book')}
      <Icon name="chevronEnd" size={16} />
    </>
  );

  return (
    <SectionCard
      id="contact-consultation"
      title={
        <span className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint text-primary-text">
            <Icon name="calendar" />
          </span>
          {t('consultation.title')}
        </span>
      }
      subtitle={t('consultation.description')}
      size="lg"
      variant="panel"
      end={
        ON_SERVER.bookingCalendar ? (
          <Link to="/consultations/book" className={actionClass}>
            {action}
          </Link>
        ) : (
          <a href={SITE.consultation} className={actionClass}>
            {action}
          </a>
        )
      }
    />
  );
}
