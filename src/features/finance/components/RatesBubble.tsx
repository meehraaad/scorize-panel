import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useFormat } from '@/lib/i18n/useFormat';
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { useDismiss } from '@/lib/useDismiss';
import { warningOf } from '../liveWarning';
import { liveRatesQuery } from '../settingsApi';
import { RateChange } from './RateChange';

// The list, its notices and the refresh load on the first click.
const RatesList = lazy(() => import('./RatesDetails'));
const RatesSheet = lazy(() =>
  import('./RatesDetails').then((module) => ({ default: module.RatesSheet })),
);

/**
 * The finance header's rates bubble (canvas «Finance live rates», variant A): the dollar in tomans
 * and its change since yesterday, with a dot when the rates are old, the last call failed or the
 * key's renewal is due. A click shows every currency: a popover on a desktop, a sheet on a phone.
 * Hidden while loading, on an error and when the server has no Navasan key.
 */
export default function RatesBubble() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const { data } = useQuery(liveRatesQuery);
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const popupId = useId();
  useDismiss(open && desktop, root, (how) => {
    setOpen(false);
    if (how === 'escape') button.current?.focus();
  });

  const usd = data?.rates.find((rate) => rate.currency === 'usd');
  if (!data || data.status === 'not_configured' || !usd?.toman) return null;
  const warning = warningOf(data);
  const label = [
    t('live.pill', { amount: f.number(usd.toman) }),
    usd.change === null
      ? null
      : usd.change === 0
        ? t('live.unchanged')
        : t(usd.change > 0 ? 'live.up' : 'live.down', { amount: f.number(Math.abs(usd.change)) }),
    warning && t(`live.warning.${warning}`),
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls={open && desktop ? popupId : undefined}
        aria-haspopup={desktop ? undefined : 'dialog'}
        onClick={() => setOpen((value) => !value)}
        className="group/rates inline-flex h-11 cursor-pointer items-center rounded-full px-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <span className="relative inline-flex h-9 items-center gap-1.5 rounded-full bg-tint px-3 text-[13px] text-text transition-[filter] group-hover/rates:brightness-[0.97] group-aria-expanded/rates:shadow-[inset_0_0_0_1.5px_var(--primary-text)] max-sm:h-8 max-sm:px-2.5">
          <span aria-hidden="true" className="font-bold text-primary-text">
            $
          </span>
          <span className="font-semibold tabular-nums">{f.number(usd.toman)}</span>
          {usd.change !== null && usd.change !== 0 && (
            <span className="text-[12px] max-sm:hidden">
              <RateChange change={usd.change} hidden />
            </span>
          )}
          {warning && (
            <span
              aria-hidden="true"
              className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full bg-amber shadow-[0_0_0_2px_var(--surface)]"
            />
          )}
        </span>
      </button>
      {open && desktop && (
        <section
          id={popupId}
          aria-label={t('live.title')}
          className="absolute end-0 top-full z-40 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-card bg-surface text-text shadow-float"
        >
          <Suspense fallback={<SkeletonRows rows={4} />}>
            <RatesList data={data} />
          </Suspense>
        </section>
      )}
      {open && !desktop && (
        <Suspense fallback={null}>
          <RatesSheet data={data} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
