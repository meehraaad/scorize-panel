import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { consultationsQuery, sessionHref, splitSessions } from '@/lib/applicant/consultations';
import { useFormat } from '@/lib/i18n/useFormat';
import { CARD, SECTION_TITLE } from './parts';

export function Bookings() {
  const { t } = useTranslation('services');
  const f = useFormat();
  const { data } = useSuspenseQuery(consultationsQuery);
  const { upcoming, past } = splitSessions(data.results);
  if (!data.results.length) return null;

  return (
    <section aria-labelledby="mine-bookings" className="flex flex-col gap-3">
      <h2 id="mine-bookings" className={SECTION_TITLE}>
        {t('consultations.title')}
      </h2>
      <ul className={CARD}>
        {[...upcoming, ...past].map((session) => (
          <li key={session.id} className="border-t border-hair first:border-t-0">
            <Link
              to={sessionHref(session.id)}
              className="flex min-h-tap flex-wrap items-center justify-between gap-2 p-3 text-text hover:bg-canvas"
            >
              <span className="text-sm font-semibold">{session.title}</span>
              <time dateTime={session.starts_at} className="text-caption text-text-2">
                {t('consultations.when', {
                  date: f.dateShort(session.starts_at),
                  time: f.time(session.starts_at),
                })}
              </time>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
