import { useId, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { Histogram, STRIPES, type HistogramBar } from '@/components/charts/Histogram';
import { StackBar } from '@/components/charts/StackBar';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { TOUCH_KINDS, type Journey, type SalesReport, type TouchKind } from './api';
import type { Comparison } from './compare';
import { useReportFormat, type ReportFormat } from './format';
import { Panel } from './ReportCards';

/** Each kind of touch's colour in the mix (board R2Journey). */
const MIX_TONES: Record<TouchKind, string> = {
  calls: 'var(--series-1)',
  messages: 'var(--series-2)',
  consultations: 'var(--series-3)',
  incoming: 'var(--neutral)',
  visits: 'var(--good)',
};
/** The histogram's last bar: 10 touches or more. */
const MOST = 10;

/**
 * «مسیر مشتری تا قرارداد» (lang docs/sales-report/BACKEND.md, «Journey»): how long the range's
 * contracts took from the first touch (4A) and how many touches they needed (4B). The headline is
 * always the median; outlying contracts stay in the chart, striped, out of the typical average.
 */
export function JourneySection({
  report,
  comparison,
}: {
  report: SalesReport;
  comparison: Comparison;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const id = useId();
  const { journey } = report;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="m-0 font-display text-[19px] font-bold">
          {t('report.sections.journey')}
        </h2>
        {journey.count > 0 && (
          <span className="text-sm text-text-2">
            {t('report.journey.subtitle', { n: format.number(journey.count) })}
          </span>
        )}
      </div>
      {journey.count === 0 ? (
        <Card className="p-5 text-sm text-text-2 sm:p-6">{t('report.journey.empty')}</Card>
      ) : (
        <div className="grid items-stretch gap-4 lg:grid-cols-2">
          <TimeCard journey={journey} comparison={comparison} />
          <TouchesCard journey={journey} comparison={comparison} />
        </div>
      )}
    </section>
  );
}

/** A headline pair: the median, big, and the typical average beside it. */
function Headline({
  median,
  typical,
  unit,
  delta,
  before,
}: {
  median: number | null;
  typical: number | null;
  unit?: string;
  /** The median's change against the compared range, and its «قبل: N». */
  delta?: ReactNode;
  before?: string | null;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const value = (n: number | null) => (n === null ? t('report.noRate') : format.number(n));
  return (
    <>
      <span className="flex flex-col">
        <span className="text-caption text-text-2">{t('report.journey.median')}</span>
        <span className="flex items-baseline gap-1.5">
          <b className="font-display text-[32px] leading-tight text-primary-text">
            {value(median)}
          </b>
          {unit && <span className="font-semibold">{unit}</span>}
          {delta}
        </span>
        {before && <span className="text-caption text-text-2">{before}</span>}
      </span>
      <span className="flex flex-col">
        <span className="text-caption text-text-2">{t('report.journey.typical')}</span>
        <span className="flex items-baseline gap-1.5">
          <b className="font-display text-[22px] leading-tight">{value(typical)}</b>
          {unit && <span className="text-sm">{unit}</span>}
        </span>
      </span>
    </>
  );
}

/**
 * A median's change and the other range's median. A shorter way to a contract is better; more or
 * fewer touches is neither (BACKEND.md, «Comparison»).
 */
function beforeOf(
  comparison: Comparison,
  now: number | null,
  then: number | null | undefined,
  format: ReportFormat,
  days = true,
) {
  return {
    delta: comparison.difference(now, then, days ? 'days' : 'plain', days ? 'down' : 'neither'),
    before:
      then === undefined ? null : comparison.before(then === null ? '—' : format.number(then)),
  };
}

/** The fence as people say it: «بیش از ۲ سال», «بیش از ۴ ماه», «بیش از ۴۰ روز». */
function overText(
  days: number,
  format: ReportFormat,
  t: ReturnType<typeof useTranslation<'sales'>>['t'],
) {
  if (days >= 365)
    return t('report.journey.time.overYears', { n: format.number(Math.floor(days / 365)) });
  if (days >= 60)
    return t('report.journey.time.overMonths', { n: format.number(Math.floor(days / 30)) });
  return t('report.journey.time.overDays', { n: format.number(days) });
}

function TimeCard({ journey, comparison }: { journey: Journey; comparison: Comparison }) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  // Founders have no customer pages: the outliers' names are shown without links there.
  const linked = !useLocation().pathname.startsWith('/founders');
  const { first_touch: first, last_lead: last } = journey;
  const bars: HistogramBar[] = first.buckets.map((bucket) => {
    const label = t(`report.journey.time.buckets.${bucket.key}`);
    return {
      key: bucket.key,
      value: bucket.count,
      text: format.number(bucket.count),
      label,
      emphasis: bucket.key === first.median_bucket,
      striped: bucket.outliers,
      tip: {
        title: label,
        lines: [
          t('report.journey.time.tip', { n: format.number(bucket.count) }),
          ...(bucket.outliers
            ? [t('report.journey.time.tipOutliers', { n: format.number(bucket.outliers) })]
            : []),
        ],
      },
    };
  });
  const chart = t('report.journey.time.chart', {
    list: bars
      .map((bar) => t('report.journey.time.chartItem', { label: bar.label, n: bar.text }))
      .join(t('report.listJoin')),
  });
  const { outliers } = first;
  return (
    <Panel title={t('report.journey.time.title')} subtitle={t('report.journey.time.subtitle')}>
      <div className="flex flex-wrap items-end gap-x-7 gap-y-2.5">
        <Headline
          median={first.median_days}
          typical={first.typical_days}
          unit={t('report.journey.days')}
          {...beforeOf(
            comparison,
            first.median_days,
            comparison.other?.journey.first_touch.median_days,
            format,
          )}
        />
        {outliers.count > 0 && outliers.over_days !== null && (
          <details className="group basis-full sm:basis-auto">
            <summary
              title={t('report.journey.time.outliersHint')}
              className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full bg-neutral-tint px-3 text-label font-semibold text-neutral"
            >
              <Icon name="info" size={15} />
              {t('report.journey.time.outliers', {
                n: format.number(outliers.count),
                over: overText(outliers.over_days, format, t),
              })}
            </summary>
            <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 text-sm">
              {outliers.customers.map((customer) => (
                <li key={customer.id} className="flex items-center justify-between gap-3">
                  {linked ? (
                    <Link
                      to={`/sales/customers/${String(customer.id)}`}
                      className="font-semibold text-primary-text"
                    >
                      {customer.name}
                    </Link>
                  ) : (
                    <span className="font-semibold">{customer.name}</span>
                  )}
                  <span className="text-text-2">
                    {t('report.journey.time.customerDays', { n: format.number(customer.days) })}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Histogram label={chart} bars={bars} marker={t('report.journey.median')} />
        {outliers.count > 0 && (
          <span className="flex items-center gap-2 text-caption text-text-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-3.5 rounded-sm"
              style={{ background: STRIPES }}
            />
            {t('report.journey.time.stripes')}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-hair pt-4">
        <span className="flex items-center gap-2 text-sm">
          <Icon name="clock" size={17} />
          {t('report.journey.time.lastLead')}
        </span>
        <span className="text-sm text-text-2">
          <Trans
            t={t}
            i18nKey="report.journey.time.lastLeadValue"
            values={{
              median: last.median_days === null ? '—' : format.number(last.median_days),
              typical: last.typical_days === null ? '—' : format.number(last.typical_days),
            }}
            components={{ b: <b className="font-display text-[19px] text-text" /> }}
          />
        </span>
      </div>
      <span className="text-caption leading-relaxed text-text-2">
        {t('report.journey.time.definition')}
      </span>
    </Panel>
  );
}

function TouchesCard({ journey, comparison }: { journey: Journey; comparison: Comparison }) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const { touches } = journey;
  // The «۰» bar (contracts with nothing logged before them) only when there are some.
  const shown = touches.histogram.filter((bar) => bar.touches > 0 || bar.count > 0);
  const median = touches.median === null ? null : Math.min(Math.round(touches.median), MOST);
  const bars: HistogramBar[] = shown.map((bar) => {
    const most = bar.touches >= MOST;
    const label = most
      ? t('report.journey.touches.most', { n: format.number(MOST) })
      : format.number(bar.touches);
    return {
      key: String(bar.touches),
      value: bar.count,
      text: format.number(bar.count),
      label,
      emphasis: bar.touches === median,
      tip: {
        title: most
          ? t('report.journey.touches.tipMost', {
              n: format.number(MOST),
              count: format.number(bar.count),
            })
          : t('report.journey.touches.tip', { label, n: format.number(bar.count) }),
      },
    };
  });
  // Incoming calls aren't stored yet (null): not in the mix at all.
  const kinds = TOUCH_KINDS.filter((kind) => touches.mix[kind] !== null);
  const parts = kinds.map((kind) => {
    const value = touches.mix[kind] ?? 0;
    return {
      key: kind,
      value,
      tone: MIX_TONES[kind],
      name: t(`report.journey.touches.kinds.${kind}`),
      text: format.number(value),
    };
  });
  return (
    <Panel
      title={t('report.journey.touches.title')}
      subtitle={t('report.journey.touches.subtitle')}
    >
      <div className="flex flex-wrap items-end gap-x-7 gap-y-2.5">
        <Headline
          median={touches.median}
          typical={touches.typical}
          unit={t('report.journey.touches.unit')}
          {...beforeOf(
            comparison,
            touches.median,
            comparison.other?.journey.touches.median,
            format,
            false,
          )}
        />
      </div>
      <Histogram
        label={t('report.journey.touches.chart', {
          from: format.number(shown[0]?.touches ?? 1),
          median: touches.median === null ? '—' : format.number(touches.median),
        })}
        bars={bars}
        height={130}
        counts={false}
      />
      <div className="flex flex-col gap-2.5 border-t border-hair pt-4">
        <span className="text-label font-semibold text-text-2">
          {t('report.journey.touches.mix')}
        </span>
        <StackBar
          label={t('report.journey.touches.mixChart', {
            list: parts
              .map((part) => t('report.journey.touches.mixItem', { n: part.text, kind: part.name }))
              .join(t('report.listJoin')),
          })}
          parts={parts}
        />
        {touches.unanswered_avg !== null && (
          <span className="flex items-center gap-2.5 rounded-2xl border border-dashed border-line-2 px-3 py-2.5 text-label text-text-2">
            <Icon name="phone" size={16} className="flex-none" />
            <span>
              <Trans
                t={t}
                i18nKey="report.journey.touches.unanswered"
                values={{ n: format.number(touches.unanswered_avg) }}
                components={{ b: <b className="text-text" /> }}
              />
            </span>
          </span>
        )}
      </div>
    </Panel>
  );
}
