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
        className="flex h-[420px] flex-col gap-[18px] overflow-hidden rounded-[24px] px-4 py-5 bg-funnel-hero sm:h-[560px] sm:rounded-[32px] sm:px-9 sm:pt-8"
      >
        <div className="flex items-start justify-between gap-6">
          <div className="flex flex-col gap-2.5">
            <span className="h-3 w-40 rounded-md bg-on-hero/10" />
            <div className="flex items-center gap-2">
              <span className="h-5 w-7 rounded-md bg-on-hero/10" />
              <span className="h-9 w-24 rounded-xl bg-on-hero/15 shadow-[inset_0_-2px_0_var(--funnel-accent)]" />
              <span className="h-9 w-32 rounded-xl bg-on-hero/15 shadow-[inset_0_-2px_0_var(--funnel-accent)]" />
              <span className="h-5 w-20 rounded-md bg-on-hero/10 max-sm:hidden" />
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className="h-10 w-24 rounded-xl bg-funnel-gold/20" />
            <span className="h-3 w-32 rounded-md bg-on-hero/10" />
          </div>
        </div>
        <div className="mt-6 grid grid-cols-4 justify-items-center gap-3">
          {STAGES.map((stage) => (
            <div key={stage} className="flex flex-col items-center gap-1.5">
              <span className="h-2.5 w-12 rounded-md bg-on-hero/10 sm:w-20" />
              <span className="h-5 w-10 rounded-md bg-on-hero/10 sm:w-14" />
            </div>
          ))}
        </div>
        <span className="mt-auto h-10 animate-pulse rounded-[14px] bg-on-hero/5" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Bone className="h-[420px] rounded-card-sm! lg:rounded-card!" />
        <div className="flex flex-col gap-4">
          <Bone className="h-[230px] rounded-card-sm! lg:rounded-card!" />
          <Bone className="h-[170px] rounded-card-sm! lg:rounded-card!" />
        </div>
      </div>
    </div>
  );
}
