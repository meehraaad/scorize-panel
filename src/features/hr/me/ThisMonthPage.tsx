import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Avatar } from '@/components/ui/Avatar';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProgressBar } from '@/components/ui/Progress';
import { SectionCard } from '@/components/ui/SectionCard';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { PHONE_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { TaskItems } from '../components/PersonOverview';
import { Facts } from '../components/Facts';
import { dayOf, firstName, monthsBetween } from '../format';
import { firstDayOf } from '../pay/api';
import { myOverviewQuery, mySummaryQuery, type OverviewWork } from '../profileApi';
import type { MySummary } from './api';
import { MeTabs } from './MeTabs';

/**
 * «این ماه» (artboard «من»), with no password (owner decision 1): how I am doing (score, goals,
 * what it is worth if it stays like this and how to raise it), what needs me (open tasks) and
 * which month's slip I can open. The slip's amount stays behind the password on «حقوق و محاسبه».
 */
export default function ThisMonthPage() {
  const { t } = useTranslation('hr');
  const { data: summary } = useSuspenseQuery(mySummaryQuery);
  const { data: overview } = useSuspenseQuery(
    myOverviewQuery({ period: 'week', includeTasks: true }),
  );
  const open = (overview.task_items ?? []).filter((item) => !item.done).slice(0, 5);
  // Phones (artboard «من · موبایل»): the score in a ring and «اطلاعات کاری» under the tasks.
  const phone = useMediaQuery(PHONE_QUERY);
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <Hero
        phone={phone}
        summary={summary}
        tasks={overview.tasks}
        hours={overview.attendance?.worked_hours ?? null}
      />
      <MeTabs />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-5">
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <Kpis summary={summary} />
          <Lines summary={summary} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <SlipCard summary={summary} />
          <SectionCard
            id="me-today"
            title={t('me.today')}
            end={
              <Link to="/tasks" className="text-sm font-semibold text-primary-text">
                {t('me.allTasks')}
              </Link>
            }
          >
            {open.length === 0 ? (
              <EmptyState variant="inset">{t('profile.taskItems.empty')}</EmptyState>
            ) : (
              <TaskItems items={open} />
            )}
          </SectionCard>
          {phone && <WorkCard work={overview.work} />}
        </div>
      </div>
    </div>
  );
}

function Hero({
  phone,
  summary,
  tasks,
  hours,
}: {
  phone: boolean;
  summary: MySummary;
  tasks: { open: number; overdue: number };
  hours: number | null;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const user = useUser();
  const first = user.first_name || firstName(user.staff?.full_name ?? '') || user.last_name || '';
  const month = f.monthYear(firstDayOf(summary));
  const toman = (amount: number) => t('toman', { amount: f.number(Math.abs(amount)) });
  const lift = summary.raise;
  return (
    <section aria-labelledby="me-hello" className="flex flex-col gap-5 lg:gap-7">
      <div className="flex items-center gap-4 lg:gap-5">
        <Avatar name={first || '?'} size="2xl" tone="brand" />
        <div className="flex flex-col gap-1">
          <h1 id="me-hello" className="m-0 text-title font-extrabold tracking-tight lg:text-[34px]">
            {t('me.hello', { name: first })}
          </h1>
          <p className="m-0 text-body text-text-2">
            {t('me.daysLeft', { month, count: summary.days_left, n: f.number(summary.days_left) })}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-5 rounded-card-sm bg-surface p-5 shadow-panel max-sm:items-center max-sm:text-center lg:flex-row lg:items-center lg:gap-10 lg:rounded-card lg:px-10 lg:py-8">
        <ScoreRing score={summary.score} />
        <div className="flex min-w-0 flex-1 flex-col gap-4 max-sm:items-center">
          <div className="flex flex-col gap-1.5">
            <p className="m-0 text-caption text-text-2">
              {summary.score === null ? t('me.noScore') : t('me.soFar')}
              {summary.measured_at && ` · ${f.dateShort(summary.measured_at)}`}
            </p>
            {summary.estimate !== null && summary.estimate !== 0 && (
              <p className="m-0 text-[19px] leading-relaxed font-bold lg:text-[24px]">
                {t(summary.estimate > 0 ? 'me.ifReward' : 'me.ifPenalty', {
                  amount: toman(summary.estimate),
                })}
              </p>
            )}
          </div>
          <dl className="m-0 grid w-full grid-cols-3 gap-2 lg:gap-3">
            <Stat
              phone={phone}
              label={t('me.goals')}
              value={t('me.goalsOf', {
                n: f.number(summary.goals.reached),
                total: f.number(summary.goals.total),
              })}
            />
            <Stat
              phone={phone}
              label={t('me.openTasks')}
              value={f.number(tasks.open)}
              note={tasks.overdue > 0 ? t('me.behind', { n: f.number(tasks.overdue) }) : undefined}
            />
            {hours !== null && (
              <Stat
                phone={phone}
                label={t('me.weekHours')}
                value={t('profile.hours', { n: f.number(hours) })}
              />
            )}
          </dl>
          {lift && (
            <p className="m-0 flex items-center gap-2.5 text-[14px] text-text-2">
              <span
                aria-hidden="true"
                className="grid size-7 flex-none place-items-center rounded-full bg-tint text-primary-text"
              >
                <Icon name="target" size={15} />
              </span>
              {t(lift.direction === 'lower' ? 'me.raiseLower' : 'me.raiseHigher', {
                n: f.number(lift.needed),
                unit: lift.unit,
                name: lift.name,
                score: f.number(Math.round(lift.score_at_target ?? 0)),
              })}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function Stat({
  phone,
  label,
  value,
  note,
}: {
  phone: boolean;
  label: string;
  value: string;
  note?: string | undefined;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-canvas px-4 py-3.5 max-sm:flex-col-reverse max-sm:items-center max-sm:gap-0.5 max-sm:rounded-xl max-sm:px-1.5 max-sm:py-2.5">
      <dt className="text-caption text-text-2 max-sm:text-[11px]">
        {label}
        {phone && note && <span className="font-semibold text-urgent">{` · ${note}`}</span>}
      </dt>
      <dd className="m-0 text-[20px] leading-tight font-extrabold tabular-nums max-sm:text-[17px]">
        {value}
        {!phone && note && (
          <span className="ms-2 text-caption font-semibold text-urgent">{note}</span>
        )}
      </dd>
    </div>
  );
}

/** The score in a plum ring, out of 100 (artboards «من» and «من · موبایل»). */
function ScoreRing({ score }: { score: number | null }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const round = score === null ? null : Math.round(score);
  const length = 2 * Math.PI * 52;
  const filled = round === null ? 0 : (Math.min(Math.max(round, 0), 100) / 100) * length;
  return (
    <div className="relative size-[150px] flex-none lg:size-[168px]">
      <svg
        viewBox="0 0 120 120"
        className="size-full"
        role="img"
        aria-label={round === null ? t('me.noScore') : t('me.scoreOf', { n: f.number(round) })}
      >
        <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-tint" />
        {round !== null && round > 0 && (
          <circle
            cx="60"
            cy="60"
            r="52"
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${String(filled)} ${String(length)}`}
            transform="rotate(-90 60 60)"
            className="stroke-primary"
          />
        )}
      </svg>
      <div
        aria-hidden="true"
        className="absolute inset-0 flex flex-col items-center justify-center"
      >
        <span className="text-[46px] leading-none font-extrabold tabular-nums">
          {round === null ? '—' : f.number(round)}
        </span>
        <span className="mt-1 text-caption text-text-2">{t('me.ofHundred')}</span>
      </div>
    </div>
  );
}

/** On phones: «اطلاعات کاری» (contract, manager, extension, tenure) and the way to «اطلاعات من». */
function WorkCard({ work }: { work: OverviewWork }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const current = work.contract;
  const contract = current
    ? current.end
      ? t('me.contractUntil', {
          kind: t(`contract.${current.kind}`),
          day: f.dayMonth(dayOf(current.end)),
        })
      : t(`contract.${current.kind}`)
    : t('summary.noContract');
  const months = work.entry_date ? monthsBetween(work.entry_date, null) : null;
  const tenure =
    months === null
      ? ''
      : months < 1
        ? t('summary.newHere')
        : [
            months >= 12 &&
              t('summary.years', {
                count: Math.floor(months / 12),
                n: f.number(Math.floor(months / 12)),
              }),
            months % 12 > 0 &&
              t('summary.months', { count: months % 12, n: f.number(months % 12) }),
          ]
            .filter(Boolean)
            .join(t('summary.and'));
  return (
    <SectionCard
      id="me-work-card"
      title={t('me.workCard')}
      end={
        <Link to="/me/info" className="text-sm font-semibold text-primary-text">
          {t('me.allInfo')}
        </Link>
      }
    >
      <Facts
        label={t('me.workCard')}
        rows={[
          [t('summary.contract'), contract],
          [t('summary.manager'), work.manager?.name ?? ''],
          [
            t('info.office_extension'),
            work.office_extension ? <bdi dir="ltr">{f.digits(work.office_extension)}</bdi> : '',
          ],
          [t('summary.tenure'), tenure],
        ]}
      />
    </SectionCard>
  );
}

/** «شاخص‌های <ماه>»: each KPI so far against its target, one card each (artboard «من»). */
function Kpis({ summary }: { summary: MySummary }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const kpis = summary.kpis.filter((kpi) => !kpi.measured_only);
  const value = (n: number, unit: string) => `${f.number(n)} ${unit}`.trim();
  return (
    <section aria-labelledby="me-kpis" className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3 px-1">
        <h2 id="me-kpis" className="m-0 text-label font-semibold text-text-2">
          {t('overview.kpis', { month: f.month(firstDayOf(summary)) })}
        </h2>
        <Link to="/me/pay" className="text-sm font-semibold text-primary-text">
          {t('me.howWorked')}
        </Link>
      </div>
      {kpis.length === 0 ? (
        <EmptyState variant="card" title={t('me.none')}>
          {t('me.noneHint')}
        </EmptyState>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:gap-4">
          {kpis.map((kpi) => (
            <li
              key={kpi.id}
              className="flex flex-col gap-3 rounded-card-sm bg-surface px-5 py-4 shadow-panel lg:rounded-card lg:px-6 lg:py-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[15px] font-bold">
                  {kpi.name}
                  {kpi.trial && (
                    <Chip tone="neutral" small>
                      {t('me.trial')}
                    </Chip>
                  )}
                </span>
                {kpi.reached ? (
                  <Chip tone="good" small dot>
                    {t('me.reached')}
                  </Chip>
                ) : (
                  kpi.part !== null && (
                    <span className="text-small font-semibold text-text-2 tabular-nums">
                      {t('me.percent', { n: f.number(Math.round(kpi.part)) })}
                    </span>
                  )
                )}
              </div>
              <p className="m-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-[30px] leading-none font-extrabold tracking-tight tabular-nums">
                  {kpi.value === null ? '—' : f.number(kpi.value)}
                </span>
                <span className="text-small text-text-2 tabular-nums">
                  {kpi.value === null
                    ? t('me.noValue')
                    : t(kpi.direction === 'lower' ? 'me.valueAtMost' : 'me.valueTarget', {
                        value: kpi.unit,
                        target: value(kpi.target, kpi.unit),
                      }).replace(/^\s*·\s*/, '')}
                </span>
              </p>
              <ProgressBar
                value={Math.min(kpi.part ?? 0, 100)}
                size="sm"
                tone={kpi.reached ? 'good' : 'primary'}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** «پاداش و کسر»: each rule's amount this month so far. */
function Lines({ summary }: { summary: MySummary }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  if (summary.lines.length === 0) return null;
  return (
    <SectionCard id="me-lines" title={t('me.rewardsCuts')}>
      <ul className="m-0 flex list-none flex-col p-0 pb-3">
        {summary.lines.map((line, index) => (
          <li
            key={`${line.name}-${String(index)}`}
            className="flex items-center justify-between gap-3 border-t border-hair px-5 py-2.5 first:border-t-0 lg:px-8"
          >
            <span className="flex items-center gap-2 text-sm">
              {line.name}
              {line.trial && (
                <Chip tone="neutral" small>
                  {t('me.trial')}
                </Chip>
              )}
            </span>
            <bdi
              dir="ltr"
              className={`text-sm font-bold tabular-nums ${line.amount < 0 ? 'text-danger' : 'text-good'}`}
            >
              {`${line.amount < 0 ? '−' : '+'}${f.number(Math.abs(line.amount))}`}
            </bdi>
          </li>
        ))}
      </ul>
      <p className="m-0 px-5 pb-4 text-caption text-text-2 lg:px-8">{t('me.linesPreview')}</p>
    </SectionCard>
  );
}

/** «فیش <ماه>»: which slip I can open; its amount only with my password, on «حقوق و محاسبه». */
function SlipCard({ summary }: { summary: MySummary }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const slip = summary.last_slip;
  if (!slip) return null;
  return (
    <SectionCard id="me-slip" title={t('me.slipOf', { month: f.month(firstDayOf(slip)) })}>
      <div className="flex flex-col items-center gap-3 px-5 pt-1 pb-6 text-center lg:px-8">
        <span
          aria-hidden="true"
          className="grid size-12 place-items-center rounded-full bg-canvas text-text"
        >
          <Icon name="lock" size={20} />
        </span>
        <p className="m-0 text-small text-text-2">{t('me.slipLocked')}</p>
        <Link
          to={`/me/pay?year=${String(slip.year)}&month=${String(slip.month)}`}
          className={buttonClass('dark')}
        >
          {t('me.showSlip')}
        </Link>
      </div>
    </SectionCard>
  );
}
