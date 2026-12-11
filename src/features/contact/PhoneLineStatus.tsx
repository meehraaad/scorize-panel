import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Bone } from '@/components/ui/Skeleton';
import { phoneStatusQuery } from '@/lib/applicant/phoneStatus';
import { useFormat } from '@/lib/i18n/useFormat';

export function PhoneLineStatus() {
  const { t } = useTranslation('contact');
  const f = useFormat();
  const { data, isPending, isPaused, isError } = useQuery(phoneStatusQuery);

  if (isPending && !isPaused) return <Bone className="mt-4 h-6 w-40 bg-hero-raised" />;

  if (isError || !data) {
    return <p className="mt-4 text-caption text-on-luxe-2">{t('status.unavailable')}</p>;
  }

  return (
    <div role="status" className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="inline-flex items-center gap-2 rounded-full bg-hero-raised px-3 py-1 text-caption font-bold text-on-hero">
        <span
          aria-hidden="true"
          className={`size-1.5 rounded-full ${data.open_now ? 'bg-hero-good' : 'bg-hero-current'}`}
        />
        {t(data.open_now ? 'status.open' : 'status.closed')}
      </span>
      {data.changes_at && (
        <span className="text-caption text-on-luxe-2">
          {t(data.open_now ? 'status.closes' : 'status.opens', {
            day: f.weekday(data.changes_at),
            time: f.time(data.changes_at),
          })}
        </span>
      )}
    </div>
  );
}
