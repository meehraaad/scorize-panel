import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Tip } from '@/components/charts/ChartTip';
import { BranchChart } from '@/components/charts/funnel/BranchChart';
import { HERO_FLOW_COLORS } from '@/components/charts/funnel/colors';
import { FlowChart } from '@/components/charts/funnel/FlowChart';
import { linearLayout } from '@/components/charts/funnel/geometry';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import {
  rate,
  type ConsultationKind,
  type FunnelEnd,
  type KindChoice,
  type ReportFilter,
  type SalesReport,
} from './api';
import type { Comparison } from './compare';
import { useReportFormat } from './format';
import { Insight } from './flowParts';
import { useRtl } from './useRtl';
import { FunnelFilter } from './FunnelFilter';
import { LeadBranches } from './LeadBranches';
import { sourceName } from './sourceName';

/** Each kind of consultation's series in the chart (its colour). */
const SERIES = { in_person: 0, online: 1 } as const satisfies Record<ConsultationKind, number>;
const KIND_OF = ['in_person', 'online'] as const satisfies readonly ConsultationKind[];

/**
 * The funnel hero: its sentence filter, the answer in gold, the flow chart (bars, ribbons for who
 * went on, red streams for who dropped) and the one line worth reading.
 */
export function Funnel({
  filter,
  report,
  onChange,
  comparison,
}: {
  filter: ReportFilter;
  report: SalesReport;
  onChange: (next: Partial<ReportFilter>) => void;
  comparison: Comparison;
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
      body = <LeadBranches steps={steps} branches={funnel.branches} end={funnel.end} />;
    }
  } else {
    // The kind is the page's own choice over every kind's numbers (it isn't sent to lang).
    const kind = filter.kind;
    const held = funnel.in_person.held + funnel.online.held;
    const shown = kind === 'in_person' || kind === 'online' ? funnel[kind].held : held;
    if (!shown) {
      body = (
        <Empty
          title={t('report.funnel.empty.consultation', { range })}
          onLastMonth={() => onChange({ period: 'last', from: '', to: '' })}
        />
      );
    } else if (kind === 'in_person' || kind === 'online') {
      answer = {
        value: format.percent(rate(funnel[kind].won, funnel[kind].held)),
        label: t(`report.funnel.headline.${kind}`, { end: ending }),
      };
      body = (
        <KindFlow kind={kind} held={funnel[kind].held} won={funnel[kind].won} end={funnel.end} />
      );
    } else if (kind === 'split') {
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
    } else {
      const { all } = funnel;
      answer = {
        value: format.percent(rate(all.won, all.held)),
        label: t('report.funnel.headline.all', {
          won: format.number(all.won),
          total: format.number(all.held),
          end: ending,
        }),
      };
      body = <AllFlow all={all} end={funnel.end} />;
    }
  }

  // The compared range's same steps (the same filters, so the same path), and its rate.
  const shown = stepsOf(funnel, filter.kind);
  const other = comparison.other?.funnel;
  const before = other && other.start === funnel.start ? stepsOf(other, filter.kind) : null;
  const thenShare = before && shareOf(before, filter.kind);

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
            <span className="flex items-center gap-2.5">
              {comparison.points(shareOf(shown, filter.kind), thenShare, 'up', true)}
              <span className="font-display text-display leading-[1.15] font-bold text-funnel-gold">
                {answer.value}
              </span>
            </span>
            <span className="text-sm text-on-hero-2">
              {answer.label}
              {before && ` · ${comparison.before(format.percent(thenShare ?? null)) ?? ''}`}
            </span>
          </div>
        )}
      </div>
      {body}
      {funnel.start === 'lead' && funnel.end === 'contract' && answer && (
        <p className="m-0 text-label text-on-hero-2">{t('report.funnel.cohortNote')}</p>
      )}
      {answer && before && (
        <CompareSteps
          steps={shown}
          before={before}
          name={(key) =>
            key !== 'won'
              ? t(`report.funnel.steps.${key}`)
              : funnel.start === 'lead'
                ? t('report.funnel.fromLeads', { end: ending })
                : ending
          }
          comparison={comparison}
        />
      )}
    </section>
  );
}

type StepKey = 'assigned' | 'called' | 'consulted' | 'all' | ConsultationKind | 'won';
interface Step {
  key: StepKey;
  value: number;
}

/** The funnel's numbers as shown, first step to the end (`won`), for this range or the other. */
function stepsOf(funnel: SalesReport['funnel'], kind: KindChoice): Step[] {
  if (funnel.start === 'lead') {
    const { steps } = funnel;
    return [
      { key: 'assigned', value: steps.assigned },
      { key: 'called', value: steps.called },
      ...(steps.consulted === null ? [] : [{ key: 'consulted' as const, value: steps.consulted }]),
      { key: 'won', value: steps.won },
    ];
  }
  if (kind === 'in_person' || kind === 'online')
    return [
      { key: kind, value: funnel[kind].held },
      { key: 'won', value: funnel[kind].won },
    ];
  if (kind === 'split')
    return [
      { key: 'in_person', value: funnel.in_person.held },
      { key: 'online', value: funnel.online.held },
      { key: 'won', value: funnel.in_person.won + funnel.online.won },
    ];
  return [
    { key: 'all', value: funnel.all.held },
    { key: 'won', value: funnel.all.won },
  ];
}

/** The headline rate: the end over the start (both kinds' sessions when they are side by side). */
function shareOf(steps: Step[], kind: KindChoice) {
  const won = steps.at(-1)?.value ?? 0;
  const start =
    kind === 'split' ? (steps[0]?.value ?? 0) + (steps[1]?.value ?? 0) : steps[0]?.value;
  return rate(won, start ?? 0);
}

/**
 * The funnel's steps against the compared range (board R2Compare): each number, the other one
 * («قبل: N») and its change, over two small bars, the other one dashed.
 */
function CompareSteps({
  steps,
  before,
  name,
  comparison,
}: {
  steps: Step[];
  before: Step[];
  name: (key: StepKey) => string;
  comparison: Comparison;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const largest = Math.max(1, ...steps.map((step) => step.value), ...before.map((s) => s.value));
  const bar = (value: number) => Math.max(Math.round((value / largest) * 48), 3);
  return (
    <div className="flex flex-col gap-2.5">
      <ul
        className={`m-0 grid list-none gap-2.5 p-0 ${
          steps.length === 4
            ? 'grid-cols-2 sm:grid-cols-4'
            : steps.length === 3
              ? 'grid-cols-3'
              : 'grid-cols-2'
        }`}
      >
        {steps.map((step, i) => {
          const then = before[i]?.value;
          const final = step.key === 'won';
          return (
            <li
              key={step.key}
              className="flex min-w-0 flex-col items-center gap-1 rounded-2xl bg-hero-raised px-2 py-3 text-center"
            >
              <span className="text-caption font-medium text-on-hero-2">{name(step.key)}</span>
              <b
                className={`font-display text-[19px] leading-snug sm:text-[26px] ${final ? 'text-funnel-gold' : 'text-on-hero'}`}
              >
                {format.number(step.value)}
              </b>
              {then !== undefined && (
                <span className="flex flex-wrap items-center justify-center gap-1.5">
                  <span className="text-caption text-on-hero-2">
                    {comparison.before(format.number(then))}
                  </span>
                  {comparison.count(step.value, then, 'up', true)}
                </span>
              )}
              <span aria-hidden="true" className="flex h-12 items-end gap-1.5">
                <span
                  className="w-3 rounded-sm"
                  style={{
                    height: bar(step.value),
                    background: final ? 'var(--funnel-gold)' : 'var(--funnel-accent)',
                  }}
                />
                {then !== undefined && (
                  <span
                    className="box-border w-3 rounded-sm border-[1.5px] border-dashed"
                    style={{ height: bar(then), borderColor: 'rgb(255 255 255 / 0.55)' }}
                  />
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <span className="flex items-center gap-2 text-caption text-on-hero-2">
        <span
          aria-hidden="true"
          className="size-3 rounded-[3px] border-[1.5px] border-dashed"
          style={{ borderColor: 'rgb(255 255 255 / 0.55)' }}
        />
        {t('report.compare.dashedStep', { other: comparison.name })}
      </span>
    </div>
  );
}

/** Every consultation held → the end, as one flow (board R2Consult): people who then reached it. */
function AllFlow({
  all,
  end,
}: {
  all: { held: number; people: number; won: number };
  end: FunnelEnd;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const rtl = useRtl();
  const ending = t(`report.funnel.end.${end}`);
  const lost = Math.max(all.held - all.won, 0);
  const first: Tip = {
    title: t('report.funnel.steps.all'),
    lines: [
      t('report.funnel.tips.consultations', { n: format.number(all.held) }),
      t('report.funnel.tips.people', { n: format.number(all.people) }),
    ],
    note: t('report.funnel.branchFlags.all'),
  };
  const last: Tip = {
    title: ending,
    lines: [
      t('report.funnel.tips.peopleWon', {
        won: format.number(all.won),
        people: format.number(all.people),
        end: ending,
      }),
      t('report.funnel.tips.ofConsultations', {
        rate: format.percent(rate(all.won, all.held)),
        total: format.number(all.held),
      }),
    ],
    note: t('report.funnel.branchFlags.allWon', { end: ending }),
  };
  const share = rate(all.won, all.held) ?? 0;
  return (
    <>
      <FlowChart
        layout={linearLayout([all.held, all.won])}
        rtl={rtl}
        // All of them: the hero's own colour, not one kind's.
        colors={{ ...HERO_FLOW_COLORS, stage: 'var(--on-hero)' }}
        columns={[
          [
            {
              key: 'all',
              name: t('report.funnel.steps.all'),
              value: format.number(all.held),
              tip: first,
            },
          ],
          [{ key: 'won', name: ending, value: format.number(all.won), final: true, tip: last }],
        ]}
        steps={[first, last]}
        bands={[
          {
            title: t('report.funnel.tips.band', { from: t('report.funnel.steps.all'), to: ending }),
            lines: [
              ...(last.lines ?? []),
              t('report.funnel.drops.all', { n: format.number(lost), end: ending }),
            ],
          },
        ]}
        label={t('report.funnel.aria.all', {
          held: format.number(all.held),
          won: format.number(all.won),
          end: ending,
        })}
        pill={(pill) => format.percent(pill.share)}
        drop={(drop) => t('report.funnel.drops.all', { n: format.number(drop.lost), end: ending })}
      />
      <Insight>
        {share > 0
          ? t('report.funnel.insight.all', {
              every: format.number(Math.round(1 / share)),
              end: ending,
            })
          : t('report.funnel.insight.allNone', { end: ending })}
      </Insight>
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
