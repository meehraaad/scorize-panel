import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, lazy, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs, SearchField } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { StatGrid } from '@/components/ui/StatGrid';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { hasPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { matchesSearch } from '@/lib/text';
import { HR_PERMISSION, staffQuery, type StaffRow, type StaffState } from './api';
import { OrgChart } from './components/OrgChart';
import { PersonLink } from './components/PersonLink';
import { CONTRACT_TONE, STATE_TONE, dayOf } from './format';
import { firstDayOf, payMonth } from './pay/api';
import {
  pulseQuery,
  type PulseTaskSummary,
  type ReportPeriod,
} from './profileApi';

const NewStaffDialog = lazy(() => import('./components/NewStaffDialog'));
const TeamsView = lazy(() => import('./teams/TeamsView'));
const MovesView = lazy(() => import('./MovesView'));

type Filter = 'all' | Exclude<StaffState, 'active'>;
const FILTERS: readonly Filter[] = ['all', 'trial', 'joining', 'leaving', 'inactive'];
type View = 'list' | 'chart' | 'teams' | 'moves';
const ALL_VIEWS: readonly View[] = ['list', 'chart', 'teams', 'moves'];
const PAY_VIEWS: readonly View[] = ['list', 'chart'];
const PERIODS: readonly ReportPeriod[] = ['week', 'month'];

/** The view in the address (`?view=teams`, `?view=moves`), so a team's page links back to it. */
const viewOf = (params: URLSearchParams, allowed: readonly View[]): View => {
  const value = params.get('view');
  return allowed.find((view) => view === value) ?? 'list';
};

/**
 * Unified staff directory and work pulse (accessible to both HR and Payroll): position, team,
 * direct manager, contract in force, task numbers (open, overdue, on-time share), attendance
 * summary, and HR-only views (org chart, teams, joinings/leavings).
 */
export default function StaffPage() {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const me = useUser();
  const canManage = hasPermission(me, HR_PERMISSION);
  const views = canManage ? ALL_VIEWS : PAY_VIEWS;
  const [params, setParams] = useSearchParams();
  const view = viewOf(params, views);
  const setView = (value: View) => {
    setParams(value === 'list' ? {} : { view: value }, { replace: true });
  };
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [period, setPeriod] = useState<ReportPeriod>('week');
  const [shift, setShift] = useState(0);
  const month = payMonth(shift);
  const { data } = useSuspenseQuery(staffQuery());
  const { data: pulse } = useSuspenseQuery(
    pulseQuery({
      period,
      year: period === 'month' ? month.year : undefined,
      month: period === 'month' ? month.month : undefined,
      all: filter === 'inactive',
    }),
  );
  // The people who left: only once that filter is chosen.
  const everyone = useQuery({ ...staffQuery(true), enabled: filter === 'inactive' });
  const source = filter === 'inactive' ? (everyone.data?.results ?? []) : data.results;
  const rows = source.filter(
    (row) =>
      (filter === 'all' || row.state === filter) &&
      matchesSearch(
        search,
        row.name,
        row.position?.name ?? '',
        row.personnel_code,
        row.manager?.name ?? '',
      ),
  );
  const count = (value: Filter) =>
    value === 'all'
      ? data.results.length
      : value === 'inactive'
        ? undefined
        : data.results.filter((row) => row.state === value).length;

  return (
    <PageStack>
      <PageHeader
        title={t('staff.title')}
        subtitle={t('staff.subtitle', { n: f.number(data.results.length) })}
        actions={
          canManage ? (
            <Button onClick={() => setAdding(true)}>
              <Icon name="plus" size={18} />
              {t('staff.new')}
            </Button>
          ) : undefined
        }
      />
      <FilterTabs
        label={t('staff.view')}
        value={view}
        onChange={setView}
        options={views.map((value) => ({ value, label: t(`staff.views.${value}`) }))}
      />
      {view === 'teams' && canManage ? (
        <Suspense fallback={<SkeletonRows rows={4} />}>
          <TeamsView />
        </Suspense>
      ) : view === 'moves' && canManage ? (
        <Suspense fallback={<SkeletonRows rows={4} />}>
          <MovesView />
        </Suspense>
      ) : view === 'chart' ? (
        <Card aria-label={t('chart.label')}>
          <OrgChart staff={data.results} />
        </Card>
      ) : (
        <>
          <section aria-label={t('profile.pulse.title')} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FilterTabs
                label={t('profile.period.label')}
                value={period}
                onChange={setPeriod}
                options={PERIODS.map((value) => ({
                  value,
                  label: t(`profile.period.${value}`),
                }))}
              />
              {period === 'month' && (
                <div className="flex items-center gap-1">
                  <IconButton
                    icon="chevronEnd"
                    aria-label={t('pay.previous')}
                    onClick={() => setShift(shift - 1)}
                  />
                  <span className="min-w-28 text-center text-sm font-bold" aria-live="polite">
                    {f.monthYear(firstDayOf(month))}
                  </span>
                  <IconButton
                    icon="chevronStart"
                    aria-label={t('pay.next')}
                    disabled={shift >= 0}
                    onClick={() => setShift(shift + 1)}
                  />
                </div>
              )}
            </div>
            <StatGrid
              label={t('profile.pulse.stats')}
              stats={[
                {
                  label: t('profile.tasks.open'),
                  value: f.number(pulse.tasks.open),
                },
                {
                  label: t('profile.tasks.overdue'),
                  value: f.number(pulse.tasks.overdue),
                  tone: pulse.tasks.overdue > 0 ? 'urgent' : 'default',
                },
                {
                  label: t('profile.tasks.onTime'),
                  value:
                    pulse.tasks.on_time == null
                      ? '—'
                      : t('me.percent', { n: f.number(Math.round(pulse.tasks.on_time)) }),
                  tone: 'primary',
                },
                {
                  label: t('profile.attendance.presentToday'),
                  value: f.number(pulse.attendance.present_today),
                  tone: 'good',
                },
              ]}
            />
          </section>
          <Card aria-label={t('staff.label')}>
            <div className="flex flex-wrap items-center gap-3 px-5 pt-5 lg:px-8">
              <FilterTabs
                label={t('staff.filter')}
                value={filter}
                onChange={setFilter}
                options={FILTERS.map((value) => {
                  const n = count(value);
                  return {
                    value,
                    label: t(value === 'all' ? 'staff.all' : `state.${value}`),
                    ...(n !== undefined && { count: f.number(n) }),
                  };
                })}
              />
              <SearchField
                className="min-w-56 flex-1"
                label={t('staff.search')}
                placeholder={t('staff.searchHint')}
                value={search}
                onChange={setSearch}
              />
            </div>
            {filter === 'inactive' && everyone.isPending ? (
              <EmptyState variant="padded">{t('loading')}</EmptyState>
            ) : rows.length === 0 ? (
              <EmptyState variant="padded">{t('staff.empty')}</EmptyState>
            ) : (
              <ul aria-label={t('staff.list')} className="m-0 list-none p-0 pt-3 pb-3">
                {rows.map((row) => (
                  <StaffItem
                    key={row.id}
                    row={row}
                    tasks={pulse.people_tasks[String(row.id)]}
                  />
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
      {adding && canManage && (
        <Suspense fallback={null}>
          <NewStaffDialog open onClose={() => setAdding(false)} />
        </Suspense>
      )}
    </PageStack>
  );
}

function StaffItem({ row, tasks }: { row: StaffRow; tasks?: PulseTaskSummary | undefined }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const sub = [row.position?.name, row.team && t(`team.${row.team}`)].filter(Boolean).join(' · ');
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-hair px-5 py-2.5 first:border-t-0 lg:px-8">
      <div className="min-w-0 flex-[1_1_220px]">
        <PersonLink id={row.id} name={row.name} face={row.face} sub={sub} form={row.onboarding} />
      </div>
      <span className="min-w-0 flex-[0_1_160px] truncate text-sm text-text-2">
        {row.manager ? t('staff.manager', { name: row.manager.name }) : ''}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        {tasks && tasks.overdue > 0 && (
          <Chip tone="danger" small>
            {t('profile.rowOverdue', { n: f.number(tasks.overdue) })}
          </Chip>
        )}
        {tasks && tasks.on_time !== null && (
          <Chip tone="neutral" small>
            {t('profile.rowOnTime', { n: f.number(Math.round(tasks.on_time)) })}
          </Chip>
        )}
        {row.contract && (
          <Chip tone={CONTRACT_TONE[row.contract.kind]} small>
            {row.contract.end
              ? t('staff.contractUntil', {
                  kind: t(`contract.${row.contract.kind}`),
                  day: f.dateShort(dayOf(row.contract.end)),
                })
              : t(`contract.${row.contract.kind}`)}
          </Chip>
        )}
        {row.state !== 'active' && row.state !== 'trial' && (
          <Chip tone={STATE_TONE[row.state]} small dot>
            {row.move
              ? t('staff.moveProgress', {
                  kind: t(`state.${row.state}`),
                  done: f.number(row.move.done),
                  total: f.number(row.move.total),
                })
              : t(`state.${row.state}`)}
          </Chip>
        )}
        {ON_SERVER.hrOnboarding &&
          row.onboarding &&
          row.onboarding.status !== 'approved' &&
          row.onboarding.status !== 'cancelled' && (
            <Chip tone={row.onboarding.status === 'submitted' ? 'info' : 'neutral'} small>
              {t(`onboarding.chip.${row.onboarding.status}`)}
            </Chip>
          )}
        {row.is_active && !row.device && (
          <Chip tone="warn" small>
            {t('staff.noDevice')}
          </Chip>
        )}
      </span>
    </li>
  );
}
