import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import {
  rate,
  type ConsultationKind,
  type LeadSteps,
  type ReportFilter,
  type SalesReport,
} from './api';
import { useReportFormat } from './format';
import { FunnelFilter } from './FunnelFilter';
import { sourceName } from './sourceName';
import { H, W, linearLayout, placeX, splitLayout, type FunnelLayout } from './funnelGeometry';

const STEPS = [
  'assigned',
  'called',
  'consulted',
  'won',
] as const satisfies readonly (keyof LeadSteps)[];
/** Who didn't reach each step after the first. */
const DROPS = ['called', 'consulted', 'won'] as const;
/** The stage labels' band above the chart (px). */
const TOP = 96;

interface Line {
  key: string;
  name: string;
  value: number;
  final?: boolean;
  flag?: string;
  dot?: 'series-1' | 'series-2';
}

/**
 * The funnel hero: its sentence filter, the answer in gold, the flow chart (bars, ribbons for who
 * went on, red streams for who dropped) and the one line worth reading.
 */
export function Funnel({
  filter,
  report,
  onChange,
}: {
  filter: ReportFilter;
  report: SalesReport;
  onChange: (next: Partial<ReportFilter>) => void;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const headingId = useId();
  const funnel = report.funnel;
  const range = format.rangeText(report, filter.period);

  let answer: { value: string; label: string } | null = null;
  let body: ReactNode;
  if (funnel.start === 'lead') {
    const { steps } = funnel;
    if (!steps.assigned) {
      body = filter.source ? (
        <NoSource
          name={sourceName(report, filter.source, t)}
          known={Boolean(funnel.source_info?.name)}
          onClear={() => onChange({ source: '' })}
        />
      ) : (
        <Empty
          title={t('report.funnel.empty.lead', { range })}
          onLastMonth={() => onChange({ period: 'last', from: '', to: '' })}
        />
      );
    } else {
      answer = {
        value: format.percent(rate(steps.won, steps.assigned)),
        label: t('report.funnel.headline.lead', {
          won: format.number(steps.won),
          total: format.number(steps.assigned),
        }),
      };
      body = <LeadFlow steps={steps} />;
    }
  } else {
    // The kind is the page's own choice over both kinds' numbers (it isn't sent to lang).
    const kind = filter.kind || null;
    const held = funnel.in_person.held + funnel.online.held;
    const shown = kind ? funnel[kind].held : held;
    if (!shown) {
      body = (
        <Empty
          title={t('report.funnel.empty.consultation', { range })}
          onLastMonth={() => onChange({ period: 'last', from: '', to: '' })}
        />
      );
    } else if (kind) {
      answer = {
        value: format.percent(rate(funnel[kind].won, funnel[kind].held)),
        label: t(`report.funnel.headline.${kind}`),
      };
      body = <KindFlow kind={kind} held={funnel[kind].held} won={funnel[kind].won} />;
    } else {
      answer = {
        value: format.number(funnel.in_person.won + funnel.online.won),
        label: t('report.funnel.headline.both', { total: format.number(held) }),
      };
      body = <SplitFlow inPerson={funnel.in_person} online={funnel.online} />;
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className="relative isolate flex flex-col gap-4 rounded-3xl bg-money-hero px-4 py-5 text-on-hero shadow-hero sm:gap-6 sm:rounded-4xl sm:px-9 sm:pt-8 sm:pb-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-2.5">
          <span className="inline-flex items-center gap-2 text-label font-semibold text-on-hero-2">
            <Icon name="filter" size={16} />
            {t('report.funnel.kicker')}
          </span>
          <FunnelFilter filter={filter} report={report} onChange={onChange} headingId={headingId} />
          <span className="text-sm text-on-hero-2">{range}</span>
        </div>
        {answer && (
          <div className="flex flex-col items-end gap-0.5 text-end">
            <span className="font-display text-display leading-[1.15] font-bold text-funnel-gold">
              {answer.value}
            </span>
            <span className="text-sm text-on-hero-2">{answer.label}</span>
          </div>
        )}
      </div>
      {body}
    </section>
  );
}

function LeadFlow({ steps }: { steps: LeadSteps }) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const values = STEPS.map((step) => steps[step]);
  const layout = linearLayout(values);
  const name = (index: number) => t(`report.funnel.steps.${STEPS[index] ?? 'won'}`);
  const columns: Line[][] = STEPS.map((step, i) => [
    {
      key: step,
      name: name(i),
      value: values[i] ?? 0,
      final: i === STEPS.length - 1,
      // What these two steps count (lang docs/sales-report/BACKEND.md, «Definitions»).
      ...(step === 'called' && { flag: t('report.funnel.flags.called') }),
      ...(step === 'consulted' && { flag: t('report.funnel.flags.consulted') }),
    },
  ]);
  const worst = layout.worst;
  return (
    <>
      <Flow
        layout={layout}
        columns={columns}
        label={t('report.funnel.aria.lead', {
          assigned: format.number(steps.assigned),
          called: format.number(steps.called),
          consulted: format.number(steps.consulted),
          won: format.number(steps.won),
        })}
        pill={(pill) => format.percent(pill.share)}
        drop={(drop) => {
          const step = DROPS[drop.to - 1] ?? 'won';
          // Who wasn't reached: never called, or called and never answered.
          return step === 'called'
            ? t('report.funnel.drops.calledSplit', {
                notCalled: format.number(steps.not_called),
                unanswered: format.number(Math.max(drop.lost - steps.not_called, 0)),
              })
            : t(`report.funnel.drops.${step}`, { n: format.number(drop.lost) });
        }}
      />
      {worst && (
        <Insight>
          {t('report.funnel.insight.lead', {
            from: name(worst.to - 1),
            to: name(worst.to),
            rate: format.percent(worst.share),
          })}
        </Insight>
      )}
    </>
  );
}

function KindFlow({ kind, held, won }: { kind: ConsultationKind; held: number; won: number }) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const layout = linearLayout([held, won], kind === 'in_person' ? 1 : 2);
  const dot = kind === 'in_person' ? 'series-1' : 'series-2';
  return (
    <>
      <Flow
        layout={layout}
        columns={[
          [{ key: kind, name: t(`report.funnel.steps.${kind}`), value: held, dot }],
          [{ key: 'won', name: t('report.funnel.steps.won'), value: won, final: true }],
        ]}
        label={t('report.funnel.aria.kind', {
          kind: t(`report.funnel.steps.${kind}`),
          held: format.number(held),
          won: format.number(won),
        })}
        pill={(pill) => format.percent(pill.share)}
        drop={(drop) => t('report.funnel.drops.won', { n: format.number(drop.lost) })}
      />
      <Insight>
        {t(`report.funnel.insight.${kind}`, {
          held: format.number(held),
          won: format.number(won),
          lost: format.number(Math.max(held - won, 0)),
        })}
      </Insight>
    </>
  );
}

function SplitFlow({
  inPerson,
  online,
}: {
  inPerson: { held: number; won: number };
  online: { held: number; won: number };
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const layout = splitLayout(inPerson, online);
  const kind = (value: ConsultationKind) => t(`report.funnel.kinds.${value}`);
  return (
    <>
      <Flow
        layout={layout}
        columns={[
          [{ key: 'all', name: t('report.funnel.steps.all'), value: inPerson.held + online.held }],
          [
            { key: 'in_person', name: kind('in_person'), value: inPerson.held, dot: 'series-1' },
            { key: 'online', name: kind('online'), value: online.held, dot: 'series-2' },
          ],
          [
            {
              key: 'in_person',
              name: t('report.funnel.steps.won'),
              value: inPerson.won,
              final: true,
              dot: 'series-1',
            },
            {
              key: 'online',
              name: t('report.funnel.steps.won'),
              value: online.won,
              final: true,
              dot: 'series-2',
            },
          ],
        ]}
        label={t('report.funnel.aria.both', {
          total: format.number(inPerson.held + online.held),
          inPerson: format.number(inPerson.held),
          inPersonWon: format.number(inPerson.won),
          online: format.number(online.held),
          onlineWon: format.number(online.won),
        })}
        pill={(pill) =>
          t('report.funnel.pill', {
            kind: kind(pill.kind ?? 'in_person'),
            rate: format.percent(pill.share),
          })
        }
        drop={() =>
          t('report.funnel.drops.split', {
            inPerson: format.number(Math.max(inPerson.held - inPerson.won, 0)),
            online: format.number(Math.max(online.held - online.won, 0)),
          })
        }
      />
      <Insight>
        {t('report.funnel.insight.both', {
          inPerson: format.percent(rate(inPerson.won, inPerson.held)),
          online: format.percent(rate(online.won, online.held)),
        })}
      </Insight>
    </>
  );
}

/** The chart: stage labels as text over the SVG, rate pills on the ribbons, drop labels under it. */
function Flow({
  layout,
  columns,
  label,
  pill,
  drop,
}: {
  layout: FunnelLayout;
  columns: Line[][];
  label: string;
  pill: (pill: FunnelLayout['pills'][number]) => string;
  drop: (drop: FunnelLayout['drops'][number]) => string;
}) {
  const { t, i18n } = useTranslation('sales');
  const format = useReportFormat();
  const id = useId();
  const rtl = i18n.dir() === 'rtl';
  const n = columns.length;
  const { paths } = layout;
  return (
    <div className="relative max-sm:mb-5" style={{ height: TOP + H + 34 }}>
      {columns.map((lines, i) => (
        <div
          key={i}
          className={`absolute top-0 flex -translate-x-1/2 justify-center text-center ${
            lines.length > 1 ? 'flex-row gap-3 sm:gap-6' : 'flex-col'
          }`}
          // Physical left: the chart's own coordinates (mirrored for a left-to-right page).
          style={{
            left: `${String(placeX(layout.columns[i] ?? 0, rtl))}%`,
            width: `${String(100 / n - 2)}%`,
          }}
        >
          {lines.map((line) => (
            <div key={line.key} className="flex flex-col items-center">
              <span className="inline-flex items-center gap-1.5 text-caption font-medium text-on-hero-2 sm:text-sm">
                {line.dot && (
                  <span
                    aria-hidden="true"
                    className={`size-2.5 rounded-sm ${line.dot === 'series-1' ? 'bg-hero-series-1' : 'bg-hero-series-2'}`}
                  />
                )}
                {line.name}
                {line.flag && (
                  <span
                    role="img"
                    title={line.flag}
                    aria-label={t('report.funnel.flag', { text: line.flag })}
                    className="inline-grid size-5 place-items-center rounded-full bg-hero-raised text-xs font-bold text-hero-current"
                  >
                    {t('report.funnel.flagMark')}
                  </span>
                )}
              </span>
              <span
                className={`font-display text-[19px] leading-snug font-bold sm:text-[32px] ${
                  line.final ? 'text-funnel-gold' : 'text-on-hero'
                }`}
              >
                {format.number(line.value)}
              </span>
            </div>
          ))}
        </div>
      ))}
      <svg
        role="img"
        aria-label={label}
        width="100%"
        height={H}
        viewBox={`0 0 ${String(W)} ${String(H)}`}
        preserveAspectRatio="none"
        className="absolute start-0 block overflow-visible"
        // A left-to-right page mirrors the right-to-left drawing.
        style={{ top: TOP, ...(!rtl && { transform: 'scaleX(-1)' }) }}
      >
        <defs>
          <linearGradient id={`${id}drop`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--hero-danger)" stopOpacity="0.5" />
            <stop offset="1" stopColor="var(--hero-danger)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${id}kept`} x1="1" y1="0" x2="0" y2="0">
            <stop offset="0" stopColor="var(--funnel-accent)" stopOpacity="0.42" />
            <stop offset="1" stopColor="var(--funnel-accent)" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        <path d={paths.drop} fill={`url(#${id}drop)`} />
        <path d={paths.kept} fill={`url(#${id}kept)`} />
        <path d={paths.kept1} fill="var(--hero-series-1)" fillOpacity="0.34" />
        <path d={paths.kept2} fill="var(--hero-series-2)" fillOpacity="0.34" />
        <path d={paths.neutral} fill="var(--on-hero)" fillOpacity="0.92" />
        <path d={paths.bars} fill="var(--funnel-accent)" />
        <path d={paths.series1} fill="var(--hero-series-1)" />
        <path d={paths.series2} fill="var(--hero-series-2)" />
        <path d={paths.final} fill="var(--funnel-gold)" />
      </svg>
      {layout.pills.map((item, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="absolute -translate-x-1/2 rounded-full border border-hero-line bg-money-hero px-2.5 py-0.5 text-caption font-bold whitespace-nowrap text-on-hero"
          style={{ left: `${String(placeX(item.x, rtl))}%`, top: TOP + item.y - 14 }}
        >
          {pill(item)}
        </span>
      ))}
      {layout.drops.map((item, i) => (
        <span
          key={i}
          aria-hidden="true"
          // On a phone each label wraps within its column's width, so neighbours never meet.
          className="absolute -translate-x-1/2 text-center text-caption leading-snug font-semibold text-hero-danger sm:w-auto! sm:text-label sm:whitespace-nowrap"
          style={{
            left: `${String(placeX(item.x, rtl))}%`,
            top: TOP + H + 6,
            width: `${String(100 / n - 4)}%`,
          }}
        >
          {drop(item)}
        </span>
      ))}
    </div>
  );
}

function Insight({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-hero-raised px-4 py-3.5 sm:px-4">
      <span className="flex-none text-hero-danger">
        <Icon name="arrowDown" size={20} />
      </span>
      <p className="m-0 text-small leading-relaxed">{children}</p>
    </div>
  );
}

function Empty({ title, onLastMonth }: { title: string; onLastMonth: () => void }) {
  const { t } = useTranslation('sales');
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center gap-3.5 text-center">
      <span className="text-on-hero-2">
        <Icon name="filter" size={40} />
      </span>
      <p className="m-0 text-[17px] font-semibold">{title}</p>
      <p className="m-0 text-sm text-on-hero-2">{t('report.funnel.empty.text')}</p>
      <Button variant="light" shape="pill" onClick={onLastMonth}>
        {t('report.funnel.empty.action')}
      </Button>
    </div>
  );
}

/** The picked source brought no leads in this range, or names nothing lang knows. */
function NoSource({ name, known, onClear }: { name: string; known: boolean; onClear: () => void }) {
  const { t } = useTranslation('sales');
  const texts = known ? 'noSource' : 'unknownSource';
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center gap-2.5 rounded-card-sm border border-dashed border-hero-line px-4 text-center">
      <p className="m-0 text-base font-semibold">{t(`report.funnel.${texts}.title`, { name })}</p>
      <p className="m-0 text-sm text-on-hero-2">{t(`report.funnel.${texts}.text`)}</p>
      <Button variant="light" shape="pill" onClick={onClear}>
        {t('report.funnel.clearSource')}
      </Button>
    </div>
  );
}
