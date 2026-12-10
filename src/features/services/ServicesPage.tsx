import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/Card';
import { Icon, type IconName } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { useFormat } from '@/lib/i18n/useFormat';
import { servicesQuery } from './api';
import { GpaCard } from './components/GpaCard';
import { OfferCard } from './components/OfferCard';
import { ConsultationsCard, EventsCard, PackagesCard } from './components/ServiceCards';
import { WebinarCard } from './components/WebinarCard';

/**
 * "Academy" (was "Other services"): the next webinar on its card, four shortcuts, this week's offer,
 * then packages, consultations, events and GPA. Design: canvas V6 section 9 (AppServices), restyled in the
 * mockup «پنل مشتری بدون قرارداد». Open with or without a contract.
 */
export default function ServicesPage() {
  const { t } = useTranslation('services');
  const f = useFormat();
  const { data } = useSuspenseQuery(servicesQuery);
  const upcomingEvents = data.events.filter((event) => event.status === 'upcoming').length;
  const booked = data.consultations.upcoming.length;
  const webinar = ON_SERVER.webinarRegistration ? data.webinar : null;

  const tiles: {
    id: 'consultations' | 'events' | 'gpa' | 'packages';
    icon: IconName;
    text: string;
  }[] = [
    {
      id: 'consultations',
      icon: 'chat',
      text: booked
        ? t('tile.consultations.count', { n: f.number(booked) })
        : t('tile.consultations.none'),
    },
    {
      id: 'events',
      icon: 'calendar',
      text: upcomingEvents
        ? t('tile.events.count', { n: f.number(upcomingEvents) })
        : t('tile.events.none'),
    },
    {
      id: 'gpa',
      icon: 'chart',
      text:
        data.gpa.result === null
          ? t('tile.gpa.none')
          : t('tile.gpa.result', { gpa: f.number(data.gpa.result) }),
    },
    {
      id: 'packages',
      icon: 'play',
      text: data.packages.length
        ? t('tile.packages.count', { n: f.number(data.packages.length) })
        : t('tile.packages.none'),
    },
  ];

  return (
    <PageStack>
      <PageHeader
        title={t('title')}
        actions={
          data.credit > 0 && (
            <Card className="flex flex-col gap-0.5 px-5 py-3 max-sm:w-full">
              <span className="text-[13px] text-text-2">{t('credit')}</span>
              <span className="text-lg font-bold tabular-nums">
                {t('amount', { amount: f.number(data.credit) })}
              </span>
            </Card>
          )
        }
      />

      {webinar && <WebinarCard webinar={webinar} />}

      {/* Shortcuts to this page's sections: round icons on phones, tiles from laptops up. */}
      <nav aria-label={t('sections')}>
        <ul className="m-0 grid list-none grid-cols-4 gap-1 p-0 lg:gap-4">
          {tiles
            .filter((tile) => tile.id !== 'gpa' || ON_SERVER.gpaSave)
            .map((tile) => (
              <li key={tile.id} className="min-w-0">
                <a
                  href={`#${tile.id}`}
                  className="flex h-full flex-col items-center gap-1.5 text-center text-text lg:flex-row lg:gap-3.5 lg:rounded-3xl lg:bg-surface lg:px-[18px] lg:py-4 lg:text-start lg:shadow-panel"
                >
                  <span
                    aria-hidden="true"
                    className="flex size-[58px] flex-none items-center justify-center rounded-full bg-surface text-primary-text shadow-[0_0_0_0.5px_rgb(0_0_0/0.06),0_6px_16px_-10px_rgb(0_0_0/0.3)] lg:size-[46px] lg:bg-tint lg:shadow-none"
                  >
                    <Icon name={tile.icon} size={23} />
                  </span>
                  <span className="flex min-w-0 flex-col gap-px">
                    <span className="text-xs font-bold lg:text-[15px] lg:font-extrabold">
                      <span className="lg:hidden">{t(`shortcut.${tile.id}.title`)}</span>
                      <span className="max-lg:hidden">{t(`tile.${tile.id}.title`)}</span>
                    </span>
                    <span className="-mt-0.5 text-[10px] text-text-3 lg:hidden">
                      {t(`shortcut.${tile.id}.sub`)}
                    </span>
                    <span className="text-xs text-text-3 max-lg:sr-only">{tile.text}</span>
                  </span>
                </a>
              </li>
            ))}
        </ul>
      </nav>

      {data.offer && <OfferCard offer={data.offer} />}

      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-7">
        <PackagesCard data={data} />
        <ConsultationsCard data={data} />
        <EventsCard data={data} />
        {ON_SERVER.gpaSave && <GpaCard data={data} />}
      </div>
    </PageStack>
  );
}
