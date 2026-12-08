import { useId, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ChartTip, type Tip } from '@/components/charts/ChartTip';
import { MarkedColumns } from '@/components/charts/MarkedColumns';
import { Meter } from '@/components/charts/Meter';
import { Ring } from '@/components/charts/Ring';
import { Sparkline } from '@/components/charts/Sparkline';
import { StackedColumns } from '@/components/charts/StackedColumns';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { rate, type SalesReport } from './api';
import type { Comparison } from './compare';
import { buckets, bucketSize } from './days';
import { useReportFormat, type ReportFormat } from './format';

const KINDS = ['in_person', 'online'] as const;
const CALLS = ['incoming', 'leads'] as const;
const CONTRACT_KEYS = ['won', 'cancelled'] as const;
/** lang's `CurrencyUnit` codes other than the toman. */
const CURRENCIES = ['e', 'u', 'c', 'p'] as const;
const isCurrency = (code: string): code is (typeof CURRENCIES)[number] =>
  (CURRENCIES as readonly string[]).includes(code);

/** A column's day: «۱۲»; a week of a long range: «هفتهٔ ۳ آذر». */
function columnName(
  format: ReportFormat,
  t: (key: 'report.contracts.week', options: { day: string }) => string,
  day: string,
  last: string,
) {
  return day === last
    ? format.dayShort(day)
    : t('report.contracts.week', { day: format.dayShort(day) });
}

/** «فعالیت‌ها»: consultations per day and their conversion, call time, and the incoming split. */
export function ActivitySection({
  report,
  comparison,
}: {
  report: SalesReport;
  comparison: Comparison;
}) {
  const { t } = useTranslation('sales');
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3.5">
      <h2 id={id} className="m-0 font-display text-[19px] font-bold">
        {t('report.sections.activity')}
      </h2>
      <div className="grid items-stretch gap-4 lg:grid-cols-5">
        <ConsultationsCard report={report} comparison={comparison} />
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <CallsCard report={report} />
          {report.incoming_split && <SplitCard split={report.incoming_split} />}
        </div>
      </div>
    </section>
  );
}

/** «فروش و قرارداد»: contracts per day, the contracts' money, product sales. */
export function SalesSection({
  report,
  comparison,
}: {
  report: SalesReport;
  comparison: Comparison;
}) {
  const { t } = useTranslation('sales');
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3.5">
      <h2 id={id} className="m-0 font-display text-[19px] font-bold">
        {t('report.sections.sales')}
      </h2>
      <div className="grid items-stretch gap-4 lg:grid-cols-3">
        <ContractsCard report={report} comparison={comparison} />
        <MoneyCard report={report} comparison={comparison} />
        <ProductsCard report={report} comparison={comparison} />
      </div>
    </section>
  );
}

export function Panel({
  title,
  subtitle,
  end,
  className = '',
  children,
}: {
  title: ReactNode;
  subtitle?: string;
  end?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <Card aria-labelledby={id} className={`flex min-w-0 flex-col gap-4 p-5 sm:p-6 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h3 id={id} className="m-0 text-base font-bold">
            {title}
          </h3>
          {subtitle && <span className="text-label text-text-2">{subtitle}</span>}
        </div>
        {end}
      </div>
      {children}
    </Card>
  );
}

function Legend({
  tone,
  label,
  value,
  delta,
  before,
}: {
  tone: 'series-1' | 'series-2';
  label: string;
  value: string;
  delta?: ReactNode;
  before?: string | null | undefined;
}) {
  return (
    <span className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className={`size-2.5 rounded-sm ${tone === 'series-1' ? 'bg-series-1' : 'bg-series-2'}`}
      />
      <span className="flex flex-col">
        <span className="text-caption text-text-2">{label}</span>
        <span className="flex flex-wrap items-baseline gap-x-2">
          <b className="font-display text-[22px] leading-tight">{value}</b>
          {delta}
        </span>
        {before && <span className="text-caption text-text-2">{before}</span>}
      </span>
    </span>
  );
}

function ConsultationsCard({
  report,
  comparison,
}: {
  report: SalesReport;
  comparison: Comparison;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const { consultations } = report;
  const { won } = consultations;
  const days = buckets(consultations.days, KINDS);
  const then = comparison.other?.consultations;
  // The other range's columns, cut as this range's are and matched by position.
  const ghosts =
    then &&
    buckets(then.days, KINDS, bucketSize(consultations.days.length)).map(
      (bucket) => bucket.values.in_person + bucket.values.online,
    );
  return (
    <Panel
      className="lg:col-span-3"
      title={t('report.consultations.title')}
      subtitle={t('report.consultations.subtitle')}
      end={
        <div className="flex gap-4">
          <Legend
            tone="series-1"
            label={t('report.funnel.kinds.in_person')}
            value={format.number(consultations.in_person)}
            delta={comparison.count(consultations.in_person, then?.in_person)}
            before={then && comparison.before(format.number(then.in_person))}
          />
          <Legend
            tone="series-2"
            label={t('report.funnel.kinds.online')}
            value={format.number(consultations.online)}
            delta={comparison.count(consultations.online, then?.online)}
            before={then && comparison.before(format.number(then.online))}
          />
        </div>
      }
    >
      <div className="flex flex-col gap-1.5">
        <StackedColumns
          label={t('report.consultations.chart', {
            inPerson: format.number(consultations.in_person),
            online: format.number(consultations.online),
          })}
          columns={days.map((bucket, i) => ({
            key: bucket.day,
            ghost: ghosts ? (ghosts[i] ?? 0) : undefined,
            tip: {
              title: columnName(format, t, bucket.day, bucket.last),
              lines: [
                ...KINDS.map((kind) =>
                  t('report.consultations.tipKind', {
                    kind: t(`report.funnel.kinds.${kind}`),
                    n: format.number(bucket.values[kind]),
                  }),
                ),
                t('report.consultations.tipTotal', {
                  n: format.number(bucket.values.in_person + bucket.values.online),
                }),
                ...(ghosts ? [comparison.before(format.number(ghosts[i] ?? 0)) ?? ''] : []),
              ],
            },
            bottom: bucket.values.in_person,
            top: bucket.values.online,
          }))}
        />
        <Axis days={days.map((bucket) => bucket.day)} />
      </div>
      <div className="flex flex-col gap-3 border-t border-hair pt-4">
        <span className="text-label font-semibold text-text-2">
          {t('report.consultations.rates')}
        </span>
        <div className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[84px_minmax(0,1fr)_auto]">
          {KINDS.map((kind) => {
            const share = rate(won[kind], consultations[kind]);
            return (
              <RateRow
                key={kind}
                label={t(`report.funnel.kinds.${kind}`)}
                share={share}
                tone={kind === 'in_person' ? 'series-1' : 'series-2'}
                rateText={format.percent(share)}
                delta={comparison.points(share, then && rate(then.won[kind], then[kind]))}
                count={t('report.consultations.rateCount', { n: format.number(won[kind]) })}
                tip={{
                  title: t(`report.funnel.steps.${kind}`),
                  lines: [
                    t('report.consultations.tipRate', {
                      held: format.number(consultations[kind]),
                      won: format.number(won[kind]),
                      rate: format.percent(share),
                    }),
                  ],
                  note: t('report.funnel.flags.consultationWon'),
                }}
              />
            );
          })}
        </div>
      </div>
      <span className="flex items-center gap-2 text-label text-text-2 [&_b]:text-text">
        <Icon name="clock" size={16} />
        {consultations.online_avg_minutes === null ? (
          t('report.consultations.noAverage')
        ) : (
          <Trans
            t={t}
            i18nKey="report.consultations.average"
            values={{ minutes: format.number(consultations.online_avg_minutes) }}
            components={{ b: <b /> }}
          />
        )}
      </span>
    </Panel>
  );
}

function RateRow({
  label,
  share,
  tone,
  rateText,
  delta,
  count,
  tip,
}: {
  label: string;
  share: number | null;
  tone: 'series-1' | 'series-2';
  rateText: string;
  delta?: ReactNode;
  count: string;
  tip: Tip;
}) {
  return (
    <>
      <span className="text-sm">{label}</span>
      <ChartTip tip={tip} className="flex min-w-0 items-center rounded-full py-1.5">
        <Meter share={share ?? 0} tone={tone} />
      </ChartTip>
      <span className="text-end text-sm whitespace-nowrap">
        <b className="text-base">{rateText}</b> {delta} <span className="text-text-2">{count}</span>
      </span>
    </>
  );
}

/** The day numbers under a chart: every day up to 16 columns, else about eight of them. */
function Axis({ days }: { days: string[] }) {
  const format = useReportFormat();
  const every = days.length > 16 ? Math.ceil(days.length / 8) : 1;
  return (
    <div aria-hidden="true" className="flex gap-0.5 sm:gap-1.5">
      {days.map((day, i) => (
        <span key={day} className="min-w-0 flex-1 text-center text-caption text-text-2">
          {i % every === 0 ? format.dayNumber(day) : ''}
        </span>
      ))}
    </div>
  );
}

function CallsCard({ report }: { report: SalesReport }) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const { calls } = report;
  if (!calls)
    return (
      <Panel
        title={t('report.calls.title')}
        end={
          <Chip tone="neutral" small>
            {t('report.notRecorded')}
          </Chip>
        }
      >
        <p className="m-0 text-label leading-relaxed text-text-2">
          {t('report.calls.notRecorded')}
        </p>
      </Panel>
    );
  const { incoming, leads } = calls;
  const longest = Math.max(1, incoming.seconds, leads.seconds);
  return (
    <Panel title={t('report.calls.title')} subtitle={t('report.calls.subtitle')}>
      <div
        role="img"
        aria-label={t('report.calls.chart', {
          incoming: format.duration(incoming.seconds),
          leads: format.duration(leads.seconds),
        })}
        className="flex flex-col gap-4"
      >
        {CALLS.map((kind) => {
          const row = calls[kind];
          return (
            <div
              key={kind}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-[18px] gap-y-1.5"
            >
              <span className="text-sm font-semibold">{t(`report.calls.${kind}`)}</span>
              <span className="text-end text-caption text-text-2">{t('report.calls.average')}</span>
              <div className="flex items-center gap-2.5">
                <Meter share={row.seconds / longest} tone="neutral" thick />
                <span className="text-label whitespace-nowrap">{format.duration(row.seconds)}</span>
              </div>
              <span className="text-end font-display text-[22px] leading-tight font-bold">
                {format.clock(row.seconds, row.count)}
              </span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function SplitCard({ split }: { split: { new: number; old: number } }) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const id = useId();
  const total = split.new + split.old;
  const share = total ? Math.round((split.new / total) * 100) : 50;
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-card-sm border-2 border-dashed border-warn bg-surface px-5 py-5 sm:px-6 lg:rounded-card"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 id={id} className="m-0 text-[15px] font-bold">
          {t('report.split.title')}
        </h3>
        <Chip tone="warn" small>
          {t('report.split.chip')}
        </Chip>
      </div>
      <div className="flex flex-col gap-1.5 opacity-60">
        <div
          role="img"
          aria-label={t('report.split.aria', {
            new: format.number(split.new),
            old: format.number(split.old),
          })}
          className="flex h-3 gap-0.5"
        >
          <span className="rounded-full bg-text-2" style={{ width: `${String(share)}%` }} />
          <span className="rounded-full bg-line-2" style={{ width: `${String(100 - share)}%` }} />
        </div>
        <span className="text-label">
          {t('report.split.line', { new: format.number(split.new), old: format.number(split.old) })}
        </span>
      </div>
      <span className="text-caption leading-relaxed text-text-2">{t('report.split.note')}</span>
    </section>
  );
}

function ContractsCard({ report, comparison }: { report: SalesReport; comparison: Comparison }) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const { contracts } = report;
  const days = buckets(contracts.days, CONTRACT_KEYS);
  const then = comparison.other?.contracts;
  const ghosts =
    then &&
    buckets(then.days, CONTRACT_KEYS, bucketSize(contracts.days.length)).map(
      (bucket) => bucket.values.won,
    );
  const first = contracts.days[0]?.day;
  const last = contracts.days.at(-1)?.day;
  return (
    <Panel
      title={t('report.contracts.title')}
      end={
        (contracts.cancelled > 0 || (then && then.cancelled > 0)) && (
          <span className="flex flex-col items-end gap-1">
            <Chip tone="danger">
              <Icon name="close" size={14} />
              {t('report.contracts.cancelled', { n: format.number(contracts.cancelled) })}
            </Chip>
            {then && (
              <span className="flex items-center gap-1.5 text-caption text-text-2">
                {comparison.before(format.number(then.cancelled))}
                {comparison.count(contracts.cancelled, then.cancelled, 'down')}
              </span>
            )}
          </span>
        )
      }
    >
      <span className="-mt-3 flex items-baseline gap-2">
        <b className="font-display text-[32px] leading-tight">{format.number(contracts.won)}</b>
        <span className="text-sm text-text-2">{t('report.contracts.won')}</span>
        {comparison.count(contracts.won, then?.won)}
        {then && (
          <span className="text-caption text-text-2">
            {comparison.before(format.number(then.won))}
          </span>
        )}
      </span>
      <p className="text-caption text-text-2">{t('report.contracts.scope')}</p>
      {!!contracts.undated && (
        <p className="text-caption text-text-2">
          {t('report.contracts.undated', { n: format.number(contracts.undated) })}
        </p>
      )}
      <MarkedColumns
        label={t('report.contracts.chart', {
          won: format.number(contracts.won),
          cancelled: format.number(contracts.cancelled),
        })}
        columns={days.map((bucket, i) => {
          const name = columnName(format, t, bucket.day, bucket.last);
          return {
            key: bucket.day,
            value: bucket.values.won,
            ghost: ghosts ? (ghosts[i] ?? 0) : undefined,
            tip: {
              title: name,
              lines: [
                t('report.contracts.tipWon', { n: format.number(bucket.values.won) }),
                ...(bucket.values.cancelled > 0
                  ? [
                      t('report.contracts.tipCancelled', {
                        n: format.number(bucket.values.cancelled),
                      }),
                    ]
                  : []),
                ...(ghosts ? [comparison.before(format.number(ghosts[i] ?? 0)) ?? ''] : []),
              ],
            },
            // Each day's cancellations: a red count under the axis.
            marker:
              bucket.values.cancelled > 0 ? format.number(bucket.values.cancelled) : undefined,
          };
        })}
      />
      {first && last && (
        <div className="-mt-2 flex justify-between gap-2 text-caption text-text-2">
          <span>{format.dayShort(first)}</span>
          <span className="text-center">
            {t('report.contracts.legend')}
            {then && (
              <>
                <br />
                {t('report.compare.ghost', { other: comparison.name })}
              </>
            )}
          </span>
          <span>{format.dayShort(last)}</span>
        </div>
      )}
    </Panel>
  );
}

function MoneyCard({ report, comparison }: { report: SalesReport; comparison: Comparison }) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const { total_amount: total, collected } = report.contracts;
  const share = rate(collected, total);
  const then = comparison.other?.contracts;
  const missingRates = [report, comparison.other].filter(
    (period) => period && period.missing_rates.length > 0,
  );
  const showGrowth = missingRates.length === 0;
  const thenLeft = then ? Math.max(then.total_amount - then.collected, 0) : undefined;
  const left = Math.max(total - collected, 0);
  return (
    <Panel title={t('report.money.title')}>
      <div className="flex items-center gap-6">
        <Ring
          share={share ?? 0}
          label={t('report.money.chart', { rate: format.percent(share) })}
          tip={{
            title: t('report.money.title'),
            lines: [
              [t('report.money.total'), total],
              [t('report.money.collected'), collected],
              [t('report.money.left'), Math.max(total - collected, 0)],
            ].map(([label, amount]) =>
              t('report.money.tipLine', { label, amount: format.money(Number(amount)) }),
            ),
            note: t('report.money.tipNote'),
          }}
        >
          <b className="font-display text-[26px] leading-tight">{format.percent(share)}</b>
          <span className="text-xs text-text-2">{t('report.money.collectedShare')}</span>
        </Ring>
        <dl className="m-0 flex min-w-0 flex-col gap-3">
          <Amount
            label={t('report.money.total')}
            value={format.money(total)}
            unit={t('report.toman')}
            delta={
              showGrowth
                ? comparison.count(total, then?.total_amount, 'up', false, format.money)
                : null
            }
            before={then && comparison.before(format.money(then.total_amount))}
          />
          <Amount
            label={t('report.money.collected')}
            value={format.money(collected)}
            dot="bg-good"
            delta={
              showGrowth
                ? comparison.count(collected, then?.collected, 'up', false, format.money)
                : null
            }
            before={then && comparison.before(format.money(then.collected))}
          />
          <Amount
            label={t('report.money.left')}
            value={format.money(left)}
            dot="bg-line-2"
            muted
            // Neither better nor worse in itself (board R2Compare).
            delta={
              showGrowth ? comparison.count(left, thenLeft, 'neither', false, format.money) : null
            }
            before={thenLeft === undefined ? null : comparison.before(format.money(thenLeft))}
          />
        </dl>
      </div>
      {missingRates.map(
        (period) =>
          period && (
            <p
              key={period === report ? 'current' : 'comparison'}
              className="m-0 flex items-start gap-2 text-caption leading-relaxed text-warn"
            >
              <Icon name="alert" size={16} className="mt-0.5 flex-none" />
              {t('report.money.missingRates', {
                period:
                  period === report
                    ? t('report.money.currentPeriod')
                    : t('report.money.comparisonPeriod'),
                currencies: period.missing_rates
                  .map((code) => (isCurrency(code) ? t(`report.currencies.${code}`) : code))
                  .join(t('report.listJoin')),
              })}
            </p>
          ),
      )}
    </Panel>
  );
}

function Amount({
  label,
  value,
  unit,
  dot,
  muted = false,
  delta,
  before,
}: {
  label: string;
  value: string;
  unit?: string;
  dot?: string;
  muted?: boolean;
  delta?: ReactNode;
  before?: string | null | undefined;
}) {
  return (
    <div className="flex flex-col">
      <dt className="flex items-center gap-1.5 text-caption text-text-2">
        {dot && <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />}
        {label}
      </dt>
      <dd className={`m-0 text-lg ${muted ? 'font-semibold text-text-2' : 'font-bold'}`}>
        {value} {unit && <span className="text-caption font-normal text-text-2">{unit}</span>}{' '}
        {delta}
        {before && <span className="block text-caption font-normal text-text-2">{before}</span>}
      </dd>
    </div>
  );
}

function ProductsCard({ report, comparison }: { report: SalesReport; comparison: Comparison }) {
  const { t, i18n } = useTranslation('sales');
  const format = useReportFormat();
  const { products } = report;
  const then = comparison.other?.products;
  const first = products.days[0];
  const last = products.days.at(-1);
  const best = products.days.reduce<(typeof products.days)[number] | undefined>(
    (top, day) => (!top || day.amount > top.amount ? day : top),
    undefined,
  );
  // The day picked on the chart (a tap, a drag, the keyboard): read and stepped below it.
  const [picked, setPicked] = useState<number | null>(null);
  const day = picked === null ? undefined : products.days[picked];
  const lines = (i: number) => {
    const amount = products.days[i]?.amount ?? 0;
    return [
      t('report.products.tipDay', { amount: format.money(amount) }),
      ...(then ? [comparison.before(format.money(then.days[i]?.amount ?? 0)) ?? ''] : []),
    ];
  };
  return (
    <Panel title={t('report.products.title')}>
      <span className="-mt-2 flex items-baseline gap-1.5">
        <b className="font-display text-[32px] leading-tight">{format.money(products.total)}</b>
        <span className="text-label text-text-2">{t('report.toman')}</span>
        {report.missing_rates.length === 0 &&
          !comparison.other?.missing_rates.length &&
          comparison.count(products.total, then?.total, 'up', false, format.money)}
      </span>
      {then && (
        <span className="-mt-3 text-caption text-text-2">
          {comparison.before(`${format.money(then.total)} ${t('report.toman')}`)}
        </span>
      )}
      <Sparkline
        values={products.days.map((day) => day.amount)}
        ghost={then?.days.map((day) => day.amount)}
        tips={products.days.map((one, i) => ({ title: format.dayShort(one.day), lines: lines(i) }))}
        rtl={i18n.dir() === 'rtl'}
        dayLabel={t('report.products.days')}
        selected={picked}
        onSelect={setPicked}
        label={t('report.products.chart', {
          from: first ? format.dayShort(first.day) : '',
          to: last ? format.dayShort(last.day) : '',
        })}
      />
      {day && picked !== null ? (
        <div className="-mb-2 flex items-center gap-1">
          <IconButton
            icon="chevronStart"
            aria-label={t('report.products.previousDay')}
            disabled={picked === 0}
            onClick={() => {
              setPicked(picked - 1);
            }}
          />
          <p
            aria-live="polite"
            className="m-0 flex min-w-0 flex-1 flex-col text-center text-caption"
          >
            <b className="text-label font-bold">{format.dayShort(day.day)}</b>
            {lines(picked).map((line) => (
              <span key={line} className="text-text-2">
                {line}
              </span>
            ))}
          </p>
          <IconButton
            icon="chevronEnd"
            aria-label={t('report.products.nextDay')}
            disabled={picked === products.days.length - 1}
            onClick={() => {
              setPicked(picked + 1);
            }}
          />
          <IconButton
            icon="close"
            tone="muted"
            aria-label={t('report.products.closeDay')}
            onClick={() => {
              setPicked(null);
            }}
          />
        </div>
      ) : (
        first &&
        last && (
          <div className="flex justify-between gap-2 text-caption text-text-2">
            <span>{format.dayShort(first.day)}</span>
            {then ? (
              <span className="text-center">
                {t('report.compare.dashed', { other: comparison.name })}
              </span>
            ) : (
              best &&
              best.amount > 0 && (
                <span className="text-center">
                  {t('report.products.best', {
                    day: format.dayShort(best.day),
                    amount: format.money(best.amount),
                  })}
                </span>
              )
            )}
            <span>{format.dayShort(last.day)}</span>
          </div>
        )
      )}
    </Panel>
  );
}
