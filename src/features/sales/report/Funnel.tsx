import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Tip } from '@/components/charts/ChartTip';
import { BranchChart } from '@/components/charts/funnel/BranchChart';
import { FlowChart, type FlowLine } from '@/components/charts/funnel/FlowChart';
import { linearLayout } from '@/components/charts/funnel/geometry';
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
import { FunnelFilter } from './FunnelFilter';
import { sourceName } from './sourceName';

type LeadStep = 'assigned' | 'called' | 'consulted' | 'won';
/** A contract's path has the consultation step; a purchase's doesn't (a consultation isn't its road). */
const PATHS = {
  contract: ['assigned', 'called', 'consulted', 'won'],
  purchase: ['assigned', 'called', 'won'],
} as const satisfies Record<string, readonly LeadStep[]>;
/** Each kind of consultation's series in the chart (its colour). */
const SERIES = { in_person: 0, online: 1 } as const satisfies Record<ConsultationKind, number>;
const KIND_OF = ['in_person', 'online'] as const satisfies readonly ConsultationKind[];

/** The page's direction, for the chart's drawing. */
function useRtl() {
  const { i18n } = useTranslation('sales');
  return i18n.dir() === 'rtl';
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
  const rtl = useRtl();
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
  const columns: FlowLine[][] = path.map((step, i) => [
    {
      key: step,
      name: name(i),
      value: format.number(value(i)),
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
      <FlowChart
        layout={layout}
        rtl={rtl}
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
  const rtl = useRtl();
  const ending = t(`report.funnel.end.${end}`);
  const series = SERIES[kind];
  const layout = linearLayout([held, won], series);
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
      <FlowChart
        layout={layout}
        rtl={rtl}
        columns={[
          [
            {
              key: kind,
              name: t(`report.funnel.steps.${kind}`),
              value: format.number(held),
              series,
              tip: first,
            },
          ],
          [{ key: 'won', name: ending, value: format.number(won), final: true, tip: last }],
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
  const rtl = useRtl();
  const ending = t(`report.funnel.end.${end}`);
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
      <BranchChart
        branches={[
          { value: inPerson.held, end: inPerson.won },
          { value: online.held, end: online.won },
        ]}
        // Online's pill a little higher, clear of in-person's.
        pillOffset={(branch) => (branch === SERIES.in_person ? -6 : -26)}
        rtl={rtl}
        columns={[
          [
            {
              key: 'all',
              name: t('report.funnel.steps.all'),
              value: format.number(total),
              tip: all,
            },
          ],
          [
            {
              key: 'in_person',
              name: kind('in_person'),
              value: format.number(inPerson.held),
              series: SERIES.in_person,
              tip: kindTip('in_person'),
            },
            {
              key: 'online',
              name: kind('online'),
              value: format.number(online.held),
              series: SERIES.online,
              tip: kindTip('online'),
            },
          ],
          [
            {
              key: 'in_person',
              name: ending,
              value: format.number(inPerson.won),
              final: true,
              series: SERIES.in_person,
              tip: wonTip('in_person'),
            },
            {
              key: 'online',
              name: ending,
              value: format.number(online.won),
              final: true,
              series: SERIES.online,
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
            kind: kind(KIND_OF[pill.branch ?? 0] ?? 'in_person'),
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
