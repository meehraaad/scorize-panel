import { useTranslation } from 'react-i18next';
import { Bone } from '@/components/ui/Skeleton';

const STAGES = [0, 1, 2, 3];

/** The report while its first numbers load: the funnel's own shape and the cards', so nothing moves. */
export function ReportSkeleton() {
  const { t } = useTranslation('sales');
  return (
    <div
      role="status"
      aria-label={t('report.funnel.loading')}
      className="flex flex-col gap-7 lg:gap-10"
    >
      <div
        aria-hidden="true"
        className="flex h-[420px] flex-col gap-4 overflow-hidden rounded-3xl bg-money-hero px-4 py-5 sm:h-[560px] sm:rounded-4xl sm:px-9 sm:pt-8"
      >
        <div className="flex items-start justify-between gap-6">
          <div className="flex flex-col gap-2.5">
            <span className="h-3 w-40 rounded-md bg-hero-raised" />
            <div className="flex items-center gap-2">
              <span className="h-5 w-7 rounded-md bg-hero-raised" />
              <span className="h-9 w-24 rounded-xl bg-hero-line border-b-2 border-funnel-accent" />
              <span className="h-9 w-32 rounded-xl bg-hero-line border-b-2 border-funnel-accent" />
              <span className="h-5 w-20 rounded-md bg-hero-raised max-sm:hidden" />
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className="h-10 w-24 rounded-xl bg-hero-raised" />
            <span className="h-3 w-32 rounded-md bg-hero-raised" />
          </div>
        </div>
        <div className="mt-6 grid grid-cols-4 justify-items-center gap-3">
          {STAGES.map((stage) => (
            <div key={stage} className="flex flex-col items-center gap-1.5">
              <span className="h-2.5 w-12 rounded-md bg-hero-raised sm:w-20" />
              <span className="h-5 w-10 rounded-md bg-hero-raised sm:w-14" />
            </div>
          ))}
        </div>
        <span className="mt-auto h-10 animate-pulse rounded-2xl bg-hero-raised" />
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <Bone className="h-[420px] rounded-card-sm! lg:col-span-3 lg:rounded-card!" />
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Bone className="h-[230px] rounded-card-sm! lg:rounded-card!" />
          <Bone className="h-[170px] rounded-card-sm! lg:rounded-card!" />
        </div>
      </div>
    </div>
  );
}
