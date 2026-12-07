import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/Progress';
import { useFormat } from '@/lib/i18n/useFormat';
import { hrPath, planPath } from '../paths';
import {
  catalogQuery,
  MANUAL,
  paySettingsQuery,
  plansQuery,
  type Kpi,
  type PayRule,
  type Plan,
} from './api';
import { useMetricNames } from './metricNames';
import { useRuleSummary } from './ruleSummary';
import { useScopeName } from './scope';

const SettingsDialog = lazy(() => import('./SettingsDialog'));

type Section = 'all' | 'position' | 'team' | 'person';
const SECTIONS: readonly Section[] = ['all', 'position', 'team', 'person'];
/** A goal's weight in words, where it is one of the plan editor's three steps. */
const WEIGHTS: Record<number, 'low' | 'normal' | 'high'> = { 1: 'low', 2: 'normal', 3: 'high' };

/**
 * «قاعده‌های حقوق و KPI» (canvas "قاعده‌ها و شاخص‌ها"), a view of the staff page: every group
 * (everyone, a position, a team, one person) with what is asked of it and what it pays or takes,
 * each rule with what it gave last month. Everyone has «همه» + their position + their team + their
 * own. «ویرایش» opens the group's editor; «تنظیمات همه» are the same for everyone.
 */
export default function RulesView({
  plan: picked,
  onPlan,
  settingsOpen,
  onSettings,
}: {
  plan: string;
  onPlan: (key: string) => void;
  settingsOpen: boolean;
  onSettings: (open: boolean) => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { data } = useSuspenseQuery(plansQuery);
  const scopeName = useScopeName();
  const plan = data.plans.find((row) => row.key === picked) ?? data.plans[0];
  const nameOf = (row: Plan) => row.name || scopeName(row);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)]">
      <nav
        aria-label={t('rules.groups')}
        className="flex flex-col gap-0.5 rounded-card bg-surface p-2.5 shadow-panel"
      >
        {SECTIONS.map((section) => {
          const rows = data.plans.filter((row) => row.scope === section);
          if (rows.length === 0) return null;
          return (
            <div key={section} className="flex flex-col gap-0.5">
              <h3 className="m-0 px-3 pt-2.5 pb-1 text-[12px] font-semibold text-text-2">
                {t(`rules.section.${section}`)}
              </h3>
              {rows.map((row) => {
                const on = row.key === plan?.key;
                return (
                  <button
                    key={row.key}
                    type="button"
                    aria-current={on || undefined}
                    onClick={() => onPlan(row.key)}
                    className={`flex min-h-12 items-center gap-2 rounded-2xl px-3 text-start ${
                      on ? 'bg-hero text-on-hero' : 'hover:bg-canvas'
                    }`}
                  >
                    <span className={`flex-1 truncate text-[14px] ${on ? 'font-bold' : ''}`}>
                      {nameOf(row)}
                    </span>
                    <span className={`text-[12px] ${on ? 'text-on-hero-2' : 'text-text-2'}`}>
                      {row.goals.length > 0
                        ? t('rules.goalsCount', { n: f.number(row.goals.length) })
                        : t('pay.plans.people', { n: f.number(row.people) })}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>
      <div className="flex min-w-0 flex-col gap-4">
        {plan ? <Group plan={plan} name={nameOf(plan)} /> : null}
        <SettingsCard onEdit={() => onSettings(true)} />
      </div>
      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsDialog onClose={() => onSettings(false)} />
        </Suspense>
      )}
    </div>
  );
}

function Group({ plan, name }: { plan: Plan; name: string }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const names = useMetricNames();
  const sentence = usePlanSentence();
  const catalog = useQuery(catalogQuery);
  const summary = useRuleSummary(
    [...plan.goals, ...(plan.measured ?? [])],
    catalog.data?.calculators ?? [],
  );
  const counted = plan.goals.filter((goal) => plan.trial || !goal.trial);
  const weights = counted.reduce((sum, goal) => sum + goal.weight, 0) || 1;
  const rules: {
    key: string;
    rule?: PayRule;
    name: string;
    text: string;
    reward: boolean;
    last: number | null | undefined;
  }[] = [
    ...(plan.reward ? [{ key: 'reward', rule: plan.reward }] : []),
    ...(plan.penalty ? [{ key: 'penalty', rule: plan.penalty }] : []),
    ...plan.others.map((rule) => ({ key: `r${String(rule.id)}`, rule })),
  ].map(({ key, rule }) => ({
    key,
    rule,
    name: rule.name,
    text: summary(rule),
    reward: rule.effect === 'reward',
    last: rule.last_month,
  }));
  if (plan.commission)
    rules.push({
      key: 'commission',
      name: t('rules.commission'),
      text: t('rules.commissionText'),
      reward: true,
      last: plan.commission_last_month,
    });
  if (plan.team_bonus) {
    const goal = plan.goals[plan.team_bonus.goal];
    rules.push({
      key: 'team',
      name: t('rules.teamBonus'),
      text: t('rules.teamBonusText', {
        goal: goal?.name ?? '',
        at: f.number(plan.team_bonus.at_least),
        amount: f.number(plan.team_bonus.amount),
      }),
      reward: true,
      last: plan.team_bonus_last_month,
    });
  }
  const edit = planPath(plan.key);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className="flex flex-col gap-1.5 rounded-card bg-hero px-6 py-5 text-on-hero">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-on-hero-2">
          <span className="flex-1">
            {t(`rules.kind.${plan.scope}`)} · {t('pay.plans.people', { n: f.number(plan.people) })}
          </span>
          <Link
            to={edit}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-hero-raised px-4 text-[14px] font-bold text-on-hero hover:bg-hero-line"
          >
            <Icon name="pen" size={16} />
            {t('rules.edit')}
          </Link>
        </div>
        <h2 className="m-0 text-[24px] font-extrabold">{name}</h2>
        <p className="m-0 text-[15px] leading-8 text-on-hero-2">{sentence(plan)}</p>
      </section>

      <section
        aria-label={t('rules.kpis')}
        className="flex flex-col gap-3 rounded-card bg-surface p-5 shadow-panel"
      >
        <div className="flex items-center gap-2">
          <h3 className="m-0 flex-1 text-[17px] font-extrabold">{t('rules.kpis')}</h3>
          <span className="text-[13px] text-text-2">{t('rules.shareHint')}</span>
        </div>
        {plan.goals.length === 0 ? (
          <p className="m-0 text-[14px] text-text-2">
            {plan.scope === 'all' ? t('rules.noKpisAll') : t('rules.noKpis')}
          </p>
        ) : (
          plan.goals.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              trial={plan.trial || goal.trial}
              share={plan.trial || !goal.trial ? (goal.weight / weights) * 100 : 0}
            />
          ))
        )}
        {plan.measured && plan.measured.length > 0 && (
          <p className="m-0 text-[14px] leading-7 text-text-2">
            {t('rules.measured', {
              names: f.list(plan.measured.map((kpi) => kpi.name || names.metric(kpi.metric))),
            })}
          </p>
        )}
        <Link
          to={edit}
          className="flex min-h-11 items-center justify-center rounded-2xl border border-dashed border-hair font-bold text-primary-text"
        >
          {t('rules.addKpi', { name })}
        </Link>
      </section>

      <section
        aria-label={t('rules.monthly')}
        className="flex flex-col gap-2.5 rounded-card bg-surface p-5 shadow-panel"
      >
        <h3 className="m-0 text-[17px] font-extrabold">{t('rules.monthly')}</h3>
        {rules.length === 0 ? (
          <p className="m-0 text-[14px] text-text-2">{t('rules.noRules')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {rules.map((row) => (
              <li
                key={row.key}
                className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${row.reward ? 'bg-good-tint' : 'bg-danger-tint'}`}
              >
                <span
                  aria-hidden
                  className={`grid size-9 flex-none place-items-center rounded-xl bg-surface font-extrabold ${row.reward ? 'text-good' : 'text-danger'}`}
                >
                  {row.reward ? '+' : '−'}
                </span>
                <span className="flex min-w-0 flex-1 flex-col text-[14px] leading-7">
                  <b>
                    {row.name}
                    {row.rule?.trial && (
                      <span className="ms-2">
                        <Chip tone="warn" small>
                          {t('pay.trial')}
                        </Chip>
                      </span>
                    )}
                  </b>
                  <span className="text-text-2">{row.text}</span>
                </span>
                <span className="flex flex-col items-end text-[12px] text-text-2">
                  {t('rules.lastMonth')}
                  <b
                    dir="ltr"
                    className={`text-[14px] tabular-nums ${row.reward ? 'text-good' : 'text-danger'}`}
                  >
                    {row.last == null
                      ? '—'
                      : row.last === 0
                        ? f.number(0)
                        : `${row.last > 0 ? '+' : '−'}${f.number(Math.abs(row.last))}`}
                  </b>
                </span>
              </li>
            ))}
          </ul>
        )}
        <Link
          to={edit}
          className="flex min-h-11 items-center justify-center rounded-2xl border border-dashed border-hair font-bold text-primary-text"
        >
          {t('rules.addRule', { name })}
        </Link>
        <p className="m-0 flex flex-wrap gap-x-4 text-[13px]">
          <Link className="min-h-11 content-center text-primary-text" to={hrPath('settings/kpis')}>
            {t('rules.allKpis')}
          </Link>
          <Link className="min-h-11 content-center text-primary-text" to={hrPath('settings/rules')}>
            {t('rules.allRules')}
          </Link>
          <Link
            className="min-h-11 content-center text-primary-text"
            to={hrPath('settings/results')}
          >
            {t('rules.results')}
          </Link>
        </p>
      </section>
    </div>
  );
}

function GoalCard({ goal, trial, share }: { goal: Kpi; trial: boolean; share: number }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const names = useMetricNames();
  const manual = goal.metric === MANUAL;
  const weight = WEIGHTS[goal.weight];
  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-hair px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="flex-1 text-[15px]">{goal.name || names.metric(goal.metric)}</strong>
        <Chip tone={manual ? 'warn' : 'good'} small>
          {t(manual ? 'rules.manual' : 'rules.auto')}
        </Chip>
        {trial && (
          <Chip tone="warn" small>
            {t('pay.trial')}
          </Chip>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-text-2">
        <span>
          {t(goal.direction === 'lower' ? 'pay.kpis.targetAtMost' : 'pay.kpis.targetIs', {
            target: f.number(goal.target),
            unit: goal.unit,
          })}
          {' · '}
          {t(goal.direction === 'lower' ? 'rules.lowerBetter' : 'rules.higherBetter')}
        </span>
        <span className="flex-1" />
        <span>
          {t('rules.weight')}:{' '}
          <b className="text-text">
            {weight ? t(`rules.weights.${weight}`) : f.number(goal.weight)}
          </b>
        </span>
      </div>
      <div className="flex items-center gap-3">
        <ProgressBar className="flex-1" size="sm" value={Math.min(share, 100)} />
        <b className="min-w-10 text-[13px] tabular-nums">
          {t('me.percent', { n: f.number(Math.round(share)) })}
        </b>
      </div>
    </div>
  );
}

/** «تنظیمات همه»: what is the same for everyone, with its editor. */
function SettingsCard({ onEdit }: { onEdit: () => void }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { data } = useSuspenseQuery(paySettingsQuery);
  const items: { key: 'insurance' | 'cap' | 'tax' | 'days'; value: string }[] = [
    {
      key: 'insurance',
      value: t('rules.settings.insuranceValue', { n: f.number(data.insurance_percent) }),
    },
    {
      key: 'cap',
      value:
        data.penalty_cap_percent === null
          ? t('rules.settings.noCap')
          : t('rules.settings.capValue', { n: f.number(data.penalty_cap_percent) }),
    },
    { key: 'tax', value: t('rules.settings.taxValue') },
    { key: 'days', value: t('rules.settings.daysValue', { n: f.number(data.objection_days) }) },
  ];
  return (
    <section
      aria-label={t('rules.settings.title')}
      className="flex flex-col gap-3 rounded-card bg-surface p-5 shadow-panel"
    >
      <div className="flex items-center gap-2">
        <h3 className="m-0 flex-1 text-[17px] font-extrabold">{t('rules.settings.title')}</h3>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[14px] font-bold text-primary-text hover:bg-tint"
        >
          <Icon name="pen" size={16} />
          {t('rules.edit')}
        </button>
      </div>
      <dl className="m-0 grid grid-cols-2 gap-2.5 text-[13px] text-text-2">
        {items.map((item) => (
          <div
            key={item.key}
            className="flex flex-col gap-1 rounded-2xl border border-hair px-3.5 py-3"
          >
            <dt>{t(`rules.settings.${item.key}`)}</dt>
            <dd className="m-0 text-[16px] font-bold text-text">{item.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** A plan in one sentence: what it asks, and what it pays or takes. */
function usePlanSentence() {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const names = useMetricNames();
  return (plan: Plan) => {
    const goals = plan.goals.map((goal) => goal.name || names.metric(goal.metric));
    const penalty = plan.goals.find((goal) => goal.id === plan.penalty?.kpi);
    const pays = [
      plan.reward &&
        t('pay.plans.says.reward', { n: f.number(Math.round(plan.reward.amount * 1000) / 10) }),
      penalty && t('pay.plans.says.penalty', { name: penalty.name }),
      plan.commission && t('pay.plans.says.commission'),
      plan.team_bonus && t('pay.plans.says.team'),
    ].filter((part): part is string => typeof part === 'string');
    return goals.length > 0
      ? [t('pay.plans.says.goals', { goals: f.list(goals.slice(0, 4)) }), ...pays].join(' · ')
      : pays.length > 0
        ? pays.join(' · ')
        : t('pay.plans.noGoals');
  };
}
