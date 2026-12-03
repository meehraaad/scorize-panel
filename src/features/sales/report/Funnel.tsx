import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import {
  rate,
  type ConsultationKind,
  type FunnelEnd,
  type LeadSteps,
  type ReportFilter,
  type SalesReport,
} from './api';
import { useReportFormat } from './format';
import { ChartTip, type Tip } from './ChartTip';
import { FunnelFilter } from './FunnelFilter';
import { sourceName } from './sourceName';
import { BW, H, W, linearLayout, placeX, splitLayout, type FunnelLayout } from './funnelGeometry';

type LeadStep = 'assigned' | 'called' | 'consulted' | 'won';
/** A contract's path has the consultation step; a purchase's doesn't (a consultation isn't its road). */
const PATHS = {
  contract: ['assigned', 'called', 'consulted', 'won'],
  purchase: ['assigned', 'called', 'won'],
} as const satisfies Record<string, readonly LeadStep[]>;
/** The stage labels' band above the chart (px). */
const TOP = 96;

interface Line {
  key: string;
  name: string;
  value: number;
  final?: boolean;
  dot?: 'series-1' | 'series-2';
  tip: Tip;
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
  const ending = t(`report.funnel.end.${funnel.end}`);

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
          end: ending,
        }),
      };
      body = <LeadFlow steps={steps} end={funnel.end} />;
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
        label: t(`report.funnel.headline.${kind}`, { end: ending }),
      };
      body = (
        <KindFlow kind={kind} held={funnel[kind].held} won={funnel[kind].won} end={funnel.end} />
      );
    } else {
      // The tech lead's rule: whatever the filter, the big number is the funnel's conversion rate.
      const won = funnel.in_person.won + funnel.online.won;
      answer = {
        value: format.percent(rate(won, held)),
        label: t('report.funnel.headline.both', {
          won: format.number(won),
          total: format.number(held),
          end: ending,
        }),
      };
      body = <SplitFlow inPerson={funnel.in_person} online={funnel.online} end={funnel.end} />;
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

function LeadFlow({ steps, end }: { steps: LeadSteps; end: FunnelEnd }) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const path: readonly LeadStep[] = end === 'contract' ? PATHS.contract : PATHS.purchase;
  const ending = t(`report.funnel.end.${end}`);
  const values = path.map((step) => steps[step] ?? 0);
  const layout = linearLayout(values);
  const stepOf = (index: number) => path[index] ?? 'won';
  const name = (index: number) => {
    const step = stepOf(index);
    return step === 'won' ? ending : t(`report.funnel.steps.${step}`);
  };
  const value = (index: number) => values[index] ?? 0;
  const unanswered = Math.max(steps.assigned - steps.called - steps.not_called, 0);
  /** Who didn't reach `step`, as its drop label says it. */
  const dropText = (step: LeadStep, lost: number) =>
    step === 'consulted'
      ? t('report.funnel.drops.consulted', { n: format.number(lost) })
      : t('report.funnel.drops.won', { n: format.number(lost), end: ending });
  // What each step counts (lang docs/sales-report/BACKEND.md, «Definitions»), with its numbers.
  const stepTips: Tip[] = path.map((step, i) => ({
    title: name(i),
    lines: [
      t('report.funnel.tips.leads', { n: format.number(value(i)) }),
      ...(i > 0
        ? [
            t('report.funnel.tips.ofLeads', {
              rate: format.percent(rate(value(i), steps.assigned)),
              total: format.number(steps.assigned),
            }),
          ]
        : []),
    ],
    note:
      step === 'won' && end !== 'contract'
        ? t(`report.funnel.flags.${end}`)
        : t(`report.funnel.flags.${step}`),
  }));
  const bandTips: Tip[] = path.slice(1).map((step, i) => {
    const kept = value(i + 1);
    const lost = Math.max(value(i) - kept, 0);
    return {
      title: t('report.funnel.tips.band', { from: name(i), to: name(i + 1) }),
      lines: [
        t('report.funnel.tips.reachedLeads', {
          n: format.number(kept),
          rate: format.percent(rate(kept, value(i))),
        }),
        ...(step === 'called'
          ? [
              t('report.funnel.tips.notCalled', { n: format.number(steps.not_called) }),
              t('report.funnel.tips.unanswered', { n: format.number(unanswered) }),
            ]
          : [dropText(step, lost)]),
      ],
    };
  });
  const columns: Line[][] = path.map((step, i) => [
    {
      key: step,
      name: name(i),
      value: value(i),
      final: i === path.length - 1,
      tip: stepTips[i] ?? { title: name(i) },
    },
  ]);
  const worst = layout.worst;
  const counts = {
    assigned: format.number(steps.assigned),
    called: format.number(steps.called),
    won: format.number(steps.won),
    end: ending,
  };
  return (
    <>
      <Flow
        layout={layout}
        columns={columns}
        steps={stepTips}
        bands={bandTips}
        label={
          steps.consulted === null
            ? t('report.funnel.aria.leadShort', counts)
            : t('report.funnel.aria.lead', { ...counts, consulted: format.number(steps.consulted) })
        }
        pill={(pill) => format.percent(pill.share)}
        drop={(drop) => {
          const step = stepOf(drop.to);
          // Who wasn't reached: never called, or called and never answered.
          return step === 'called'
            ? t('report.funnel.drops.calledSplit', {
                notCalled: format.number(steps.not_called),
                unanswered: format.number(Math.max(drop.lost - steps.not_called, 0)),
              })
            : dropText(step, drop.lost);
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

function KindFlow({
  kind,
  held,
  won,
  end,
}: {
  kind: ConsultationKind;
  held: number;
  won: number;
  end: FunnelEnd;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const ending = t(`report.funnel.end.${end}`);
  const layout = linearLayout([held, won], kind === 'in_person' ? 1 : 2);
  const dot = kind === 'in_person' ? 'series-1' : 'series-2';
  const lost = Math.max(held - won, 0);
  const first: Tip = {
    title: t(`report.funnel.steps.${kind}`),
    lines: [t('report.funnel.tips.consultations', { n: format.number(held) })],
    note: t('report.funnel.flags.held'),
  };
  const last: Tip = {
    title: ending,
    lines: [
      t('report.funnel.tips.ended', { n: format.number(won), end: ending }),
      t('report.funnel.tips.ofConsultations', {
        rate: format.percent(rate(won, held)),
        total: format.number(held),
      }),
    ],
    note: t(`report.funnel.flags.consultationEnd.${end}`),
  };
  return (
    <>
      <Flow
        layout={layout}
        columns={[
          [{ key: kind, name: t(`report.funnel.steps.${kind}`), value: held, dot, tip: first }],
          [{ key: 'won', name: ending, value: won, final: true, tip: last }],
        ]}
        steps={[first, last]}
        bands={[
          {
            title: t('report.funnel.tips.band', {
              from: t(`report.funnel.steps.${kind}`),
              to: ending,
            }),
            lines: [
              t('report.funnel.tips.reachedConsultations', {
                end: ending,
                n: format.number(won),
                rate: format.percent(rate(won, held)),
              }),
              t('report.funnel.drops.kindWon', { n: format.number(lost), end: ending }),
            ],
          },
        ]}
        label={t('report.funnel.aria.kind', {
          kind: t(`report.funnel.steps.${kind}`),
          held: format.number(held),
          won: format.number(won),
          end: ending,
        })}
        pill={(pill) => format.percent(pill.share)}
        drop={(drop) =>
          t('report.funnel.drops.kindWon', { n: format.number(drop.lost), end: ending })
        }
      />
      <Insight>
        {t(`report.funnel.insight.${kind}`, {
          held: format.number(held),
          won: format.number(won),
          lost: format.number(lost),
          end: ending,
        })}
      </Insight>
    </>
  );
}

function SplitFlow({
  inPerson,
  online,
  end,
}: {
  inPerson: { held: number; won: number };
  online: { held: number; won: number };
  end: FunnelEnd;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const ending = t(`report.funnel.end.${end}`);
  const layout = splitLayout(inPerson, online);
  const kind = (value: ConsultationKind) => t(`report.funnel.kinds.${value}`);
  const total = inPerson.held + online.held;
  const counts = { in_person: inPerson, online };
  const share = (value: ConsultationKind) =>
    t('report.funnel.tips.kindShare', {
      kind: kind(value),
      n: format.number(counts[value].held),
      rate: format.percent(rate(counts[value].held, total)),
    });
  const signed = (value: ConsultationKind) =>
    t('report.funnel.tips.kindWon', {
      end: ending,
      kind: kind(value),
      won: format.number(counts[value].won),
      held: format.number(counts[value].held),
      rate: format.percent(rate(counts[value].won, counts[value].held)),
    });
  const held = t('report.funnel.flags.held');
  const all: Tip = {
    title: t('report.funnel.steps.all'),
    lines: [
      t('report.funnel.tips.consultations', { n: format.number(total) }),
      share('in_person'),
      share('online'),
    ],
    note: held,
  };
  const byKind: Tip = {
    title: t('report.funnel.tips.byKind'),
    lines: [share('in_person'), share('online')],
    note: held,
  };
  const toContract: Tip = {
    title: t('report.funnel.tips.toContract', { end: ending }),
    lines: [signed('in_person'), signed('online')],
    note: t(`report.funnel.flags.consultationEnd.${end}`),
  };
  const kindTip = (value: ConsultationKind): Tip => ({
    title: t(`report.funnel.steps.${value}`),
    lines: [
      t('report.funnel.tips.consultations', { n: format.number(counts[value].held) }),
      t('report.funnel.tips.ofConsultations', {
        rate: format.percent(rate(counts[value].held, total)),
        total: format.number(total),
      }),
    ],
    note: held,
  });
  const wonTip = (value: ConsultationKind): Tip => ({
    title: `${ending} · ${kind(value)}`,
    lines: [
      t('report.funnel.tips.ended', { n: format.number(counts[value].won), end: ending }),
      t('report.funnel.tips.ofConsultations', {
        rate: format.percent(rate(counts[value].won, counts[value].held)),
        total: format.number(counts[value].held),
      }),
    ],
    note: t(`report.funnel.flags.consultationEnd.${end}`),
  });
  const notSigned = t('report.funnel.drops.split', {
    end: ending,
    inPerson: format.number(Math.max(inPerson.held - inPerson.won, 0)),
    online: format.number(Math.max(online.held - online.won, 0)),
  });
  return (
    <>
      <Flow
        layout={layout}
        columns={[
          [{ key: 'all', name: t('report.funnel.steps.all'), value: total, tip: all }],
          [
            {
              key: 'in_person',
              name: kind('in_person'),
              value: inPerson.held,
              dot: 'series-1',
              tip: kindTip('in_person'),
            },
            {
              key: 'online',
              name: kind('online'),
              value: online.held,
              dot: 'series-2',
              tip: kindTip('online'),
            },
          ],
          [
            {
              key: 'in_person',
              name: ending,
              value: inPerson.won,
              final: true,
              dot: 'series-1',
              tip: wonTip('in_person'),
            },
            {
              key: 'online',
              name: ending,
              value: online.won,
              final: true,
              dot: 'series-2',
              tip: wonTip('online'),
            },
          ],
        ]}
        steps={[all, byKind, toContract]}
        bands={[byKind, { ...toContract, lines: [...(toContract.lines ?? []), notSigned] }]}
        label={t('report.funnel.aria.both', {
          total: format.number(total),
          inPerson: format.number(inPerson.held),
          inPersonWon: format.number(inPerson.won),
          online: format.number(online.held),
          onlineWon: format.number(online.won),
          end: ending,
        })}
        pill={(pill) =>
          t('report.funnel.pill', {
            kind: kind(pill.kind ?? 'in_person'),
            rate: format.percent(pill.share),
          })
        }
        drop={() => notSigned}
      />
      <Insight>
        {t('report.funnel.insight.both', {
          end: ending,
          inPerson: format.percent(rate(inPerson.won, inPerson.held)),
          online: format.percent(rate(online.won, online.held)),
        })}
      </Insight>
    </>
  );
}

/** Half the width of a stage's own hover strip, as a share of the gap between two stages. */
const STEP_HALF = 0.14;
/** How far the explained part rises (px), and how much the rest fades. */
const LIFT = 7;
const FADE = 0.35;

/**
 * The chart: stage labels as text over the SVG, rate pills on the ribbons, drop labels under it.
 * Every part explains itself on hover, focus or a tap: each stage (its label and its bar) and each
 * band between two stages (the ribbon of who went on and the red stream of who dropped). The part
 * being explained lifts off the chart (a clipped copy of the drawing) while the rest fades.
 */
function Flow({
  layout,
  columns,
  steps,
  bands,
  label,
  pill,
  drop,
}: {
  layout: FunnelLayout;
  columns: Line[][];
  /** One per column: its bar's explanation. */
  steps: readonly Tip[];
  /** One per gap between two columns. */
  bands: readonly Tip[];
  label: string;
  pill: (pill: FunnelLayout['pills'][number]) => string;
  drop: (drop: FunnelLayout['drops'][number]) => string;
}) {
  const { i18n } = useTranslation('sales');
  const format = useReportFormat();
  const id = useId();
  const rtl = i18n.dir() === 'rtl';
  const n = columns.length;
  const { paths } = layout;
  const at = (i: number) => layout.columns[i] ?? 0;
  const gap = n > 1 ? Math.abs(at(0) - at(1)) : W;
  /** A strip of the drawing between x = lo and x = hi, as CSS across the box. */
  const strip = (lo: number, hi: number) => ({
    left: `${String(Math.min(placeX(lo, rtl), placeX(hi, rtl)))}%`,
    width: `${String((hi - lo) / 10)}%`,
  });
  const stepRange = (i: number): [number, number] => [
    at(i) - gap * STEP_HALF,
    at(i) + gap * STEP_HALF,
  ];
  const bandRange = (i: number): [number, number] => [
    at(i + 1) + gap * STEP_HALF,
    at(i) - gap * STEP_HALF,
  ];
  // The lifted part: `s<i>` a stage, `b<i>` a band. It stays named while it settles back.
  const [lift, setLift] = useState<{ key: string; on: boolean }>({ key: '', on: false });
  const liftOf = (key: string) => (active: boolean) => {
    setLift((current) =>
      active
        ? current.key === key && current.on
          ? current
          : { key, on: true }
        : current.key === key && current.on
          ? { key, on: false }
          : current,
    );
  };
  // What rises: a stage's bar alone, or a band with both its bars, cut at the bars' outer edges
  // where the neighbouring ribbons meet them, so the piece has no cut-off ends.
  const index = Number(lift.key.slice(1));
  const edge = BW / 2 + 0.5;
  const range: [number, number] | null = lift.key.startsWith('s')
    ? [at(index) - edge, at(index) + edge]
    : lift.key.startsWith('b')
      ? [at(index + 1) - edge, at(index) + edge]
      : null;
  const lifted = (x: number) => lift.on && range !== null && x >= range[0] && x <= range[1];
  const rise = (on: boolean) => ({
    transform: on ? `translateY(-${String(LIFT)}px)` : undefined,
    opacity: lift.on && !on ? FADE : 1,
  });
  const mirror = rtl ? '' : ' scaleX(-1)';
  const drawing = (copy: boolean) => (
    <svg
      role={copy ? undefined : 'img'}
      aria-label={copy ? undefined : label}
      aria-hidden={copy || undefined}
      width="100%"
      height={H}
      viewBox={`0 0 ${String(W)} ${String(H)}`}
      preserveAspectRatio="none"
      className="pointer-events-none absolute start-0 block overflow-visible transition-[opacity,transform] duration-200"
      // A left-to-right page mirrors the right-to-left drawing; the copy is cut to the lifted part.
      style={
        copy
          ? {
              top: TOP,
              transform: `translateY(${lift.on ? `-${String(LIFT)}px` : '0'})${mirror}`,
              opacity: lift.on ? 1 : 0,
              filter: 'drop-shadow(0 10px 14px rgb(0 0 0 / 0.4))',
              clipPath: range
                ? `inset(-50% ${String(100 - range[1] / 10)}% -50% ${String(range[0] / 10)}%)`
                : 'inset(0 100% 0 0)',
            }
          : { top: TOP, transform: mirror || undefined, opacity: lift.on ? FADE : 1 }
      }
    >
      {!copy && (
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
      )}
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
  );
  return (
    <div className="relative max-sm:mb-5" style={{ height: TOP + H + 34 }}>
      {columns.map((lines, i) => (
        <div
          key={i}
          className={`absolute top-0 z-10 flex justify-center text-center transition-[opacity,transform] duration-200 ${
            lines.length > 1 ? 'flex-row gap-3 sm:gap-6' : 'flex-col'
          }`}
          // Physical left: the chart's own coordinates (mirrored for a left-to-right page).
          style={{
            left: `${String(placeX(at(i), rtl))}%`,
            width: `${String(100 / n - 2)}%`,
            ...rise(lift.key === `s${String(i)}`),
            transform: `translateX(-50%)${lift.on && lift.key === `s${String(i)}` ? ` translateY(-${String(LIFT)}px)` : ''}`,
          }}
        >
          {lines.map((line) => (
            <ChartTip
              key={line.key}
              tip={line.tip}
              onHero
              onActive={liftOf(`s${String(i)}`)}
              className="flex flex-col items-center rounded-md px-1"
            >
              <span className="inline-flex items-center gap-1.5 text-caption font-medium text-on-hero-2 underline decoration-dotted underline-offset-4 sm:text-sm">
                {line.dot && (
                  <span
                    aria-hidden="true"
                    className={`size-2.5 rounded-sm ${line.dot === 'series-1' ? 'bg-hero-series-1' : 'bg-hero-series-2'}`}
                  />
                )}
                {line.name}
              </span>
              <span
                className={`font-display text-[19px] leading-snug font-bold sm:text-[32px] ${
                  line.final ? 'text-funnel-gold' : 'text-on-hero'
                }`}
              >
                {format.number(line.value)}
              </span>
            </ChartTip>
          ))}
        </div>
      ))}
      {drawing(false)}
      {drawing(true)}
      {layout.pills.map((item, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="pointer-events-none absolute -translate-x-1/2 rounded-full border border-hero-line bg-money-hero px-2.5 py-0.5 text-caption font-bold whitespace-nowrap text-on-hero transition-[opacity,top] duration-200"
          style={{
            left: `${String(placeX(item.x, rtl))}%`,
            top: TOP + item.y - 14 - (lifted(item.x) ? LIFT : 0),
            opacity: rise(lifted(item.x)).opacity,
          }}
        >
          {pill(item)}
        </span>
      ))}
      {layout.drops.map((item, i) => (
        <span
          key={i}
          aria-hidden="true"
          // On a phone each label wraps within its column's width, so neighbours never meet.
          className="pointer-events-none absolute -translate-x-1/2 text-center text-caption leading-snug font-semibold text-hero-danger transition-opacity duration-200 sm:w-auto! sm:text-label sm:whitespace-nowrap"
          style={{
            left: `${String(placeX(item.x, rtl))}%`,
            top: TOP + H + 6,
            opacity: rise(lifted(item.x)).opacity,
            width: `${String(100 / n - 4)}%`,
          }}
        >
          {drop(item)}
        </span>
      ))}
      {/* The parts' hover areas, over the drawing: each bar, then each band between two bars. */}
      {steps.map((tip, i) => (
        <ChartTip
          key={`step${String(i)}`}
          tip={tip}
          focusable={false}
          onActive={liftOf(`s${String(i)}`)}
          className="absolute"
          style={{ top: TOP, height: H, ...strip(...stepRange(i)) }}
        />
      ))}
      {bands.map((tip, i) => (
        <ChartTip
          key={`band${String(i)}`}
          tip={tip}
          onHero
          onActive={liftOf(`b${String(i)}`)}
          className="absolute rounded-xl"
          style={{ top: TOP, height: H + 34, ...strip(...bandRange(i)) }}
        />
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
