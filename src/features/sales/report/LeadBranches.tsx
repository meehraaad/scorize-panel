import { useTranslation } from 'react-i18next';
import type { Tip } from '@/components/charts/ChartTip';
import { BranchingChart, type BranchLabel } from '@/components/charts/funnel/BranchingChart';
import { HERO_BRANCH_COLORS } from '@/components/charts/funnel/colors';
import type { FlowLine } from '@/components/charts/funnel/FlowChart';
import { PHONE_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import {
  LEAD_BRANCHES,
  rate,
  type FunnelEnd,
  type LeadBranch,
  type LeadSteps,
  type SalesReport,
} from './api';
import { useReportFormat } from './format';
import { Insight } from './flowParts';
import { useRtl } from './useRtl';

type Branches = Extract<SalesReport['funnel'], { start: 'lead' }>['branches'];

/** Branches that can be compared by rate: `direct` always reaches the end, `none` never does. */
const RANKED: readonly LeadBranch[] = ['consultation', 'visit', 'follow_up'];

/**
 * The lead funnel (board R2Branches): assigned → answered a call → the next step after that call
 * (five branches) → the end. On a phone the same numbers are rows, the branches a list with meters.
 */
export function LeadBranches({
  steps,
  branches,
  end,
}: {
  steps: LeadSteps;
  branches: Branches;
  end: FunnelEnd;
}) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const rtl = useRtl();
  const phone = useMediaQuery(PHONE_QUERY);
  const ending = t(`report.funnel.end.${end}`);
  /** The last step: what these leads reached, not every contract of the range («منابع قراردادها»). */
  const fromLeads = t('report.funnel.fromLeads', { end: ending });
  const name = (branch: LeadBranch) => t(`report.funnel.branches.${branch}`, { end: ending });
  const unanswered = Math.max(steps.assigned - steps.called - steps.not_called, 0);
  const notReached = t('report.funnel.drops.calledSplit', {
    notCalled: format.number(steps.not_called),
    unanswered: format.number(unanswered),
  });

  const rateText = (branch: LeadBranch) => {
    const { leads, won } = branches[branch];
    if (branch === 'none' || !leads) return undefined;
    if (branch === 'direct') return t('report.funnel.branchRate.all', { end: ending });
    return t('report.funnel.branchRate.rate', {
      rate: format.percent(rate(won, leads)),
      end: ending,
    });
  };
  const noteOf = (branch: LeadBranch) => {
    if (branch === 'none') return t('report.funnel.branchNote.none');
    const lost = branches[branch].leads - branches[branch].won;
    return lost > 0 ? t('report.funnel.branchNote.lost', { n: format.number(lost) }) : '';
  };
  const branchTip = (branch: LeadBranch): Tip => {
    const { leads, won } = branches[branch];
    return {
      title: name(branch),
      lines: [
        t('report.funnel.tips.leads', { n: format.number(leads) }),
        t('report.funnel.tips.ofCalled', {
          rate: format.percent(rate(leads, steps.called)),
          total: format.number(steps.called),
        }),
        ...(branch === 'none'
          ? []
          : [t('report.funnel.tips.ended', { n: format.number(won), end: ending })]),
      ],
      note: t(`report.funnel.branchFlags.${branch}`, { end: ending }),
    };
  };
  const labels: BranchLabel[] = LEAD_BRANCHES.map((branch) => ({
    key: branch,
    name: name(branch),
    value: format.number(branches[branch].leads),
    rate: rateText(branch),
    note: noteOf(branch),
    muted: branch === 'none',
    tip: branchTip(branch),
  }));

  const assignedTip: Tip = {
    title: t('report.funnel.steps.assigned'),
    lines: [t('report.funnel.tips.leads', { n: format.number(steps.assigned) })],
    note: t('report.funnel.flags.assigned'),
  };
  const calledTip: Tip = {
    title: t('report.funnel.steps.called'),
    lines: [
      t('report.funnel.tips.leads', { n: format.number(steps.called) }),
      t('report.funnel.tips.ofLeads', {
        rate: format.percent(rate(steps.called, steps.assigned)),
        total: format.number(steps.assigned),
      }),
    ],
    note: t('report.funnel.flags.called'),
  };
  const shares = LEAD_BRANCHES.map((branch) =>
    t('report.funnel.tips.branchShare', {
      name: name(branch),
      n: format.number(branches[branch].leads),
      rate: format.percent(rate(branches[branch].leads, steps.called)),
    }),
  );
  const signed = LEAD_BRANCHES.filter((branch) => branch !== 'none').map((branch) =>
    t('report.funnel.tips.branchWon', {
      name: name(branch),
      won: format.number(branches[branch].won),
      leads: format.number(branches[branch].leads),
      rate: format.percent(rate(branches[branch].won, branches[branch].leads)),
      end: ending,
    }),
  );
  const columnTip: Tip = {
    title: t('report.funnel.branchColumn'),
    lines: shares,
    note: t('report.funnel.branchFlags.column'),
  };
  const endTip: Tip = {
    title: ending,
    lines: [
      t('report.funnel.tips.leads', { n: format.number(steps.won) }),
      t('report.funnel.tips.ofLeads', {
        rate: format.percent(rate(steps.won, steps.assigned)),
        total: format.number(steps.assigned),
      }),
    ],
    note: end === 'contract' ? t('report.funnel.flags.won') : t(`report.funnel.flags.${end}`),
  };
  const columns: FlowLine[][] = [
    [
      {
        key: 'assigned',
        name: t('report.funnel.steps.assigned'),
        value: format.number(steps.assigned),
        tip: assignedTip,
      },
    ],
    [
      {
        key: 'called',
        name: t('report.funnel.steps.called'),
        value: format.number(steps.called),
        tip: calledTip,
      },
    ],
    [{ key: 'branches', name: t('report.funnel.branchColumn'), value: '', tip: columnTip }],
    [{ key: 'won', name: fromLeads, value: format.number(steps.won), final: true, tip: endTip }],
  ];
  const bands: Tip[] = [
    {
      title: t('report.funnel.tips.band', {
        from: t('report.funnel.steps.assigned'),
        to: t('report.funnel.steps.called'),
      }),
      lines: [
        t('report.funnel.tips.reachedLeads', {
          n: format.number(steps.called),
          rate: format.percent(rate(steps.called, steps.assigned)),
        }),
        t('report.funnel.tips.notCalled', { n: format.number(steps.not_called) }),
        t('report.funnel.tips.unanswered', { n: format.number(unanswered) }),
      ],
    },
    {
      ...columnTip,
      title: t('report.funnel.tips.band', {
        from: t('report.funnel.steps.called'),
        to: t('report.funnel.branchColumn'),
      }),
    },
    { title: t('report.funnel.tips.toContract', { end: ending }), lines: signed },
  ];

  // The insight: the two branches with the best rate to the end, and who has taken no step yet.
  const ranked = RANKED.filter((branch) => branches[branch].leads > 0)
    .map((branch) => ({ branch, share: rate(branches[branch].won, branches[branch].leads) ?? 0 }))
    .sort((a, b) => b.share - a.share);
  const [best, next] = ranked;
  const waiting = branches.none.leads;
  const insight = [
    best && next
      ? t('report.funnel.insight.best2', {
          first: name(best.branch),
          firstRate: format.percent(best.share),
          second: name(next.branch),
          secondRate: format.percent(next.share),
          end: ending,
        })
      : best
        ? t('report.funnel.insight.best1', {
            first: name(best.branch),
            firstRate: format.percent(best.share),
            end: ending,
          })
        : '',
    waiting ? t('report.funnel.insight.waiting', { n: format.number(waiting) }) : '',
  ]
    .filter(Boolean)
    .join(' ');

  const biggest = Math.max(...LEAD_BRANCHES.map((branch) => branches[branch].leads), 1);
  return (
    <>
      {!phone ? (
        <BranchingChart
          values={[steps.assigned, steps.called]}
          branches={LEAD_BRANCHES.map((branch) => ({
            value: branches[branch].leads,
            end: branches[branch].won,
          }))}
          labels={labels}
          rtl={rtl}
          columns={columns}
          steps={[assignedTip, calledTip, columnTip, endTip]}
          bands={bands}
          label={t('report.funnel.aria.branches', {
            assigned: format.number(steps.assigned),
            called: format.number(steps.called),
            branches: LEAD_BRANCHES.map((branch) =>
              t('report.funnel.aria.branch', {
                n: format.number(branches[branch].leads),
                name: name(branch),
              }),
            ).join(t('report.funnel.aria.join')),
            won: format.number(steps.won),
            end: ending,
          })}
          pill={(pill) => format.percent(pill.share)}
          drop={() => notReached}
        />
      ) : (
        // A phone: five labels don't fit beside 375 px of bars, so the same numbers are rows.
        <div className="flex flex-col gap-2.5" data-testid="lead-branches-list">
          <StepRow name={t('report.funnel.steps.assigned')} value={format.number(steps.assigned)} />
          <StepRow
            name={t('report.funnel.steps.called')}
            value={format.number(steps.called)}
            rate={format.percent(rate(steps.called, steps.assigned))}
          />
          <span className="ps-3 text-caption font-semibold text-hero-danger">{notReached}</span>
          <div className="flex flex-col gap-1 rounded-2xl border border-hero-line p-3">
            <span className="pb-1 text-label font-semibold text-on-hero-2">
              {t('report.funnel.branchColumn')}
            </span>
            {LEAD_BRANCHES.map((branch, i) => (
              <div
                key={branch}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2.5 gap-y-1 border-t border-hero-line py-2"
              >
                <span className="flex items-center gap-2 text-label font-semibold">
                  <span
                    aria-hidden="true"
                    className="size-2.5 flex-none rounded-sm"
                    style={{ background: HERO_BRANCH_COLORS.series[i] }}
                  />
                  {name(branch)}
                </span>
                <b className="text-end font-display text-base">
                  {format.number(branches[branch].leads)}
                </b>
                <span
                  aria-hidden="true"
                  className="flex h-1.5 self-center overflow-hidden rounded-full bg-hero-line"
                >
                  <span
                    className="rounded-full"
                    style={{
                      width: `${String(Math.round((branches[branch].leads / biggest) * 100))}%`,
                      background: HERO_BRANCH_COLORS.series[i],
                    }}
                  />
                </span>
                <span className="text-end text-caption">
                  {rateText(branch) && (
                    <span
                      className="rounded-full px-2 font-bold whitespace-nowrap text-funnel-gold"
                      style={{ background: 'rgb(227 184 108 / 0.15)' }}
                    >
                      {rateText(branch)}
                    </span>
                  )}
                </span>
                {noteOf(branch) && (
                  <span
                    className={`col-span-full text-caption font-semibold ${
                      branch === 'none' ? 'text-on-hero-2' : 'text-hero-danger'
                    }`}
                  >
                    {noteOf(branch)}
                  </span>
                )}
              </div>
            ))}
          </div>
          <div
            className="flex items-center justify-between rounded-2xl border px-3 py-2.5"
            style={{ background: 'rgb(227 184 108 / 0.1)', borderColor: 'rgb(227 184 108 / 0.3)' }}
          >
            <span className="text-label font-semibold text-funnel-gold">{fromLeads}</span>
            <b className="font-display text-[19px] text-funnel-gold">{format.number(steps.won)}</b>
          </div>
        </div>
      )}
      {insight && <Insight>{insight}</Insight>}
    </>
  );
}

function StepRow({ name, value, rate: share }: { name: string; value: string; rate?: string }) {
  return (
    <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-hero-raised px-3 py-2.5">
      <span className="flex flex-col gap-0.5">
        <span className="text-caption text-on-hero-2">{name}</span>
        <b className="font-display text-[19px] text-on-hero">{value}</b>
      </span>
      {share && (
        <span className="rounded-full border border-hero-line bg-money-hero px-2.5 py-0.5 text-caption font-bold">
          {share}
        </span>
      )}
    </div>
  );
}
