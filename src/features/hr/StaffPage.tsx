import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, lazy, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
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
import { SelectField } from '@/components/ui/Choices';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { StatGrid } from '@/components/ui/StatGrid';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { hasPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { matchesSearch } from '@/lib/text';
import { HR_PERMISSION, PAY_PERMISSION, staffQuery, type StaffRow, type StaffState } from './api';
import { OrgChart } from './components/OrgChart';
import {
  PayrollWorkflowCard,
  slipDeductions,
  slipRewards,
  useDraftPay,
} from './components/PayrollWorkflowCard';
import { PersonLink } from './components/PersonLink';
import { CONTRACT_TONE, STATE_TONE, dayOf, daysUntil } from './format';
import { personPath, teamPath } from './paths';
import {
  firstDayOf,
  payMonth,
  payrollQuery,
  resultsQuery,
  type ResultRow,
  type Slip,
} from './pay/api';
import { pulseQuery, type PulseData, type PulseTaskSummary, type ReportPeriod } from './profileApi';

const NewStaffDialog = lazy(() => import('./components/NewStaffDialog'));
const TeamsView = lazy(() => import('./teams/TeamsView'));
const MovesView = lazy(() => import('./MovesView'));
const PersonSheet = lazy(() => import('./pay/components/PersonSheet'));
const AddDialog = lazy(() => import('./pay/components/AddDialog'));

type Filter = 'all' | 'attention' | Exclude<StaffState, 'active'>;
const FILTERS: readonly Filter[] = ['all', 'attention', 'trial', 'joining', 'leaving', 'inactive'];
type View = 'list' | 'chart' | 'teams' | 'moves';
const ALL_VIEWS: readonly View[] = ['list', 'chart', 'teams', 'moves'];
const PAY_VIEWS: readonly View[] = ['list', 'chart'];
const PERIODS: readonly ReportPeriod[] = ['week', 'month'];

const viewOf = (params: URLSearchParams, allowed: readonly View[]): View => {
  const value = params.get('view');
  return allowed.find((view) => view === value) ?? 'list';
};

/**
 * Unified Staff + Payroll page (`/hr/staff`):
 * - Top Payment Report & Workflow Card (`bg-hero`, for `manage_pay`)
 * - Compact Full-Staff Pulse Card (week | month, headcount, tasks, attendance, alerts/ending/birthdays)
 * - One Unified Staff + Pay Table (with team filter, state tabs, search, task pulse, and pay columns)
 * - Plus `chart`, `teams`, and `moves` sub-views for HR.
 */
export default function StaffPage() {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const me = useUser();
  const canManage = hasPermission(me, HR_PERMISSION);
  const canPay = hasPermission(me, PAY_PERMISSION);
  const views = canManage ? ALL_VIEWS : PAY_VIEWS;
  const [params, setParams] = useSearchParams();
  const view = viewOf(params, views);
  const setView = (value: View) => {
    setParams(value === 'list' ? {} : { view: value }, { replace: true });
  };
  const [filter, setFilter] = useState<Filter>('all');
  const [teamFilter, setTeamFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [composing, setComposing] = useState(false);

  // Pulse period state
  const [period, setPeriod] = useState<ReportPeriod>('week');
  const [pulseShift, setPulseShift] = useState(0);
  const pulseMonth = payMonth(pulseShift);

  // Payroll workflow month state (last month by default)
  const [payShift, setPayShift] = useState(-1);
  const payPeriod = payMonth(payShift);
  const [openSlipId, setOpenSlipId] = useState<number | null>(null);

  const { data } = useSuspenseQuery(staffQuery());
  const { data: pulse } = useSuspenseQuery(
    pulseQuery({
      period,
      year: period === 'month' ? pulseMonth.year : undefined,
      month: period === 'month' ? pulseMonth.month : undefined,
      all: filter === 'inactive',
    }),
  );
  const results = useQuery({ ...resultsQuery(payPeriod), enabled: canPay });
  const payroll = useQuery({ ...payrollQuery(payPeriod), enabled: canPay });
  useDraftPay(payPeriod, payShift, results.data, payroll.data, canPay);

  const everyone = useQuery({ ...staffQuery(true), enabled: filter === 'inactive' });
  const source = filter === 'inactive' ? (everyone.data?.results ?? []) : data.results;

  const slipsByStaff = new Map((payroll.data?.slips ?? []).map((slip) => [slip.staff.id, slip]));
  const resultByStaff = new Map((results.data?.rows ?? []).map((row) => [row.staff.id, row]));
  const kpisMap = new Map((results.data?.kpis ?? []).map((kpi) => [kpi.id, kpi]));
  const openedSlip =
    openSlipId === null ? undefined : payroll.data?.slips.find((slip) => slip.id === openSlipId);
  const payFinal = Boolean(payroll.data?.status === 'final' || results.data?.final);

  const needsAttention = (row: StaffRow) => {
    const tasks = pulse.people_tasks[String(row.id)];
    const res = resultByStaff.get(row.id);
    return (
      (tasks?.overdue ?? 0) > 0 ||
      (res?.missing ?? 0) > 0 ||
      row.onboarding?.status === 'submitted' ||
      row.state === 'joining' ||
      row.state === 'leaving'
    );
  };

  const teams = Array.from(
    new Set(data.results.flatMap((row) => (row.team ? [row.team] : []))),
  ).sort();

  const rows = source.filter(
    (row) =>
      (filter === 'all' || (filter === 'attention' ? needsAttention(row) : row.state === filter)) &&
      (!teamFilter || row.team === teamFilter) &&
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
        : value === 'attention'
          ? data.results.filter(needsAttention).length
          : data.results.filter((row) => row.state === value).length;

  return (
    <PageStack>
      <PageHeader
        title={t('staff.title')}
        subtitle={t('staff.subtitle', { n: f.number(data.results.length) })}
        actions={
          canManage || canPay ? (
            <>
              {/* «افزودن»: a salary change or a line (bonus, fine, advance) for many people at once */}
              {canPay && (
                <Button
                  variant={canManage ? 'outline' : 'primary'}
                  onClick={() => setComposing(true)}
                >
                  <Icon name="plus" size={18} />
                  {t('pay.add.open')}
                </Button>
              )}
              {canManage && (
                <Button onClick={() => setAdding(true)}>
                  <Icon name="plus" size={18} />
                  {t('staff.new')}
                </Button>
              )}
            </>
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
          {canPay && results.data && payroll.data && (
            <PayrollWorkflowCard
              key={`${String(payPeriod.year)}-${String(payPeriod.month)}`}
              month={payPeriod}
              shift={payShift}
              onShift={setPayShift}
              results={results.data}
              payroll={payroll.data}
            />
          )}

          <PulseCard
            pulse={pulse}
            period={period}
            month={pulseMonth}
            shift={pulseShift}
            onPeriod={setPeriod}
            onShift={setPulseShift}
          />

          <Card aria-label={t('staff.label')}>
            <div className="flex flex-col gap-3 px-5 pt-5 lg:px-8">
              <FilterTabs
                label={t('staff.filter')}
                value={filter}
                onChange={setFilter}
                options={FILTERS.map((value) => {
                  const n = count(value);
                  return {
                    value,
                    label: t(
                      value === 'all'
                        ? 'staff.all'
                        : value === 'attention'
                          ? 'profile.filter.attention'
                          : `state.${value}`,
                    ),
                    ...(n !== undefined && { count: f.number(n) }),
                  };
                })}
              />
              <div className="flex flex-wrap items-end gap-3">
                <SearchField
                  className="min-w-56 flex-1"
                  label={t('staff.search')}
                  placeholder={t('staff.searchHint')}
                  value={search}
                  onChange={setSearch}
                />
                {teams.length > 0 && (
                  <div className="w-44 flex-none">
                    <SelectField
                      label={t('form.team')}
                      value={teamFilter}
                      onChange={setTeamFilter}
                      options={[
                        { value: '', label: t('staff.all') },
                        ...teams.map((team) => ({ value: team, label: t(`team.${team}`) })),
                      ]}
                    />
                  </div>
                )}
              </div>
            </div>
            {filter === 'inactive' && everyone.isPending ? (
              <EmptyState variant="padded">{t('loading')}</EmptyState>
            ) : rows.length === 0 ? (
              <EmptyState variant="padded">{t('staff.empty')}</EmptyState>
            ) : (
              <div className="mt-4 overflow-x-auto px-3 pb-4 lg:px-6">
                <table className="w-full min-w-[720px] border-collapse text-[14px]">
                  <caption className="sr-only">{t('staff.list')}</caption>
                  <thead>
                    <tr className="border-b border-hair text-[12px] text-text-2">
                      <th className="px-3 py-2.5 text-start font-semibold">
                        {t('pay.month.col.person')}
                      </th>
                      <th className="px-3 py-2.5 text-start font-semibold">
                        {t('profile.tasks.title')}
                      </th>
                      {canPay && (
                        <>
                          <th className="px-3 py-2.5 text-end font-semibold">
                            {t('pay.month.col.score')}
                          </th>
                          <th className="px-3 py-2.5 text-end font-semibold">
                            {t('pay.month.col.base')}
                          </th>
                          <th className="px-3 py-2.5 text-end font-semibold">
                            {t('pay.month.col.plus')}
                          </th>
                          <th className="px-3 py-2.5 text-end font-semibold">
                            {t('pay.month.col.minus')}
                          </th>
                          <th className="px-3 py-2.5 text-end font-semibold">
                            {t('pay.month.col.net')}
                          </th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <StaffTableRow
                        key={row.id}
                        row={row}
                        tasks={pulse.people_tasks[String(row.id)]}
                        canPay={canPay}
                        slip={slipsByStaff.get(row.id)}
                        result={resultByStaff.get(row.id)}
                        onOpenSlip={setOpenSlipId}
                      />
                    ))}
                  </tbody>
                  {canPay && payroll.data && payroll.data.slips.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-hair font-bold tabular-nums">
                        <td className="px-3 py-3" colSpan={3}>
                          {t('pay.payroll.totals')}
                        </td>
                        <td className="px-3 py-3 text-end text-text-2">
                          {f.number(payroll.data.totals.base)}
                        </td>
                        <td className="px-3 py-3 text-end text-good">
                          {f.number(
                            payroll.data.totals.rewards_total ??
                              Math.max(payroll.data.totals.gross - payroll.data.totals.base, 0),
                          )}
                        </td>
                        <td className="px-3 py-3 text-end text-text-2">
                          {f.number(
                            payroll.data.totals.deductions_total ??
                              payroll.data.totals.insurance +
                                payroll.data.totals.tax +
                                payroll.data.totals.deduction +
                                payroll.data.totals.after_tax,
                          )}
                        </td>
                        <td className="px-3 py-3 text-end text-[15px] font-extrabold">
                          {f.number(payroll.data.totals.net)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
                {canPay && payroll.data && payroll.data.slips.length > 0 && (
                  <p className="m-0 mt-2 px-3 text-xs text-text-2">{t('pay.month.tomanNote')}</p>
                )}
              </div>
            )}
          </Card>
        </>
      )}
      {composing && canPay && (
        <Suspense fallback={null}>
          <AddDialog onClose={() => setComposing(false)} />
        </Suspense>
      )}
      {adding && canManage && (
        <Suspense fallback={null}>
          <NewStaffDialog open onClose={() => setAdding(false)} />
        </Suspense>
      )}
      {openedSlip && results.data && (
        <Suspense fallback={null}>
          <PersonSheet
            slip={openedSlip}
            month={payPeriod}
            row={resultByStaff.get(openedSlip.staff.id)}
            kpis={kpisMap}
            results={results.data}
            paid={payFinal}
            onClose={() => setOpenSlipId(null)}
          />
        </Suspense>
      )}
    </PageStack>
  );
}

function PulseCard({
  pulse,
  period,
  month,
  shift,
  onPeriod,
  onShift,
}: {
  pulse: PulseData;
  period: ReportPeriod;
  month: { year: number; month: number };
  shift: number;
  onPeriod: (value: ReportPeriod) => void;
  onShift: (shift: number) => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const topAlerts = pulse.alerts.slice(0, 3);
  const topEnding = pulse.ending.slice(0, 2);
  const topBirthdays = pulse.birthdays.slice(0, 2);
  const hasHighlights = topAlerts.length > 0 || topEnding.length > 0 || topBirthdays.length > 0;
  return (
    <section aria-label={t('profile.pulse.title')} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <FilterTabs
            label={t('profile.period.label')}
            value={period}
            onChange={onPeriod}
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
                onClick={() => onShift(shift - 1)}
              />
              <span className="min-w-28 text-center text-sm font-bold" aria-live="polite">
                {f.monthYear(firstDayOf(month))}
              </span>
              <IconButton
                icon="chevronStart"
                aria-label={t('pay.next')}
                disabled={shift >= 0}
                onClick={() => onShift(shift + 1)}
              />
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {pulse.headcount.trial > 0 && (
            <Chip tone="info" small>
              {t('state.trial')}: {f.number(pulse.headcount.trial)}
            </Chip>
          )}
          {pulse.headcount.joining > 0 && (
            <Chip tone="good" small>
              {t('state.joining')}: {f.number(pulse.headcount.joining)}
            </Chip>
          )}
          {pulse.headcount.leaving > 0 && (
            <Chip tone="warn" small>
              {t('state.leaving')}: {f.number(pulse.headcount.leaving)}
            </Chip>
          )}
          {ON_SERVER.hrOnboarding && pulse.headcount.forms_to_review > 0 && (
            <Chip tone="primary" small>
              {t('onboarding.today')}: {f.number(pulse.headcount.forms_to_review)}
            </Chip>
          )}
        </div>
      </div>
      <StatGrid
        label={t('profile.pulse.stats')}
        stats={[
          { label: t('profile.tasks.open'), value: f.number(pulse.tasks.open) },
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
      {hasHighlights && (
        <div className="flex flex-wrap items-center gap-2">
          {topAlerts.map((alert) => (
            <Link
              key={alert.team}
              to={teamPath(alert.team)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-semibold text-danger shadow-panel hover:bg-danger-tint"
            >
              <Icon name="alert" size={14} />
              {t('alerts.teamOverdue', {
                team: t(`team.${alert.team}`),
                n: f.number(alert.count),
              })}
            </Link>
          ))}
          {topEnding.map((item) => (
            <Link
              key={`end-${String(item.staff.id)}`}
              to={personPath(item.staff.id)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-semibold text-warn shadow-panel hover:bg-warn-tint"
            >
              <Icon name="document" size={14} />
              {item.staff.name} · {t('today.inDays', { n: f.number(daysUntil(item.end)) })}
            </Link>
          ))}
          {topBirthdays.map((item) => (
            <Link
              key={`bday-${String(item.staff.id)}`}
              to={personPath(item.staff.id)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-semibold text-primary-text shadow-panel hover:bg-tint"
            >
              {item.staff.name} ·{' '}
              {daysUntil(item.day) === 0 ? t('today.birthdayToday') : f.dateShort(dayOf(item.day))}
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function StaffTableRow({
  row,
  tasks,
  canPay,
  slip,
  result,
  onOpenSlip,
}: {
  row: StaffRow;
  tasks?: PulseTaskSummary | undefined;
  canPay: boolean;
  slip?: Slip | undefined;
  result?: ResultRow | undefined;
  onOpenSlip: (id: number) => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const sub = [row.position?.name, row.team && t(`team.${row.team}`)].filter(Boolean).join(' · ');
  const plus = slip ? slipRewards(slip) : 0;
  const minus = slip ? slipDeductions(slip) : 0;
  const numCell = 'px-3 py-3 text-end tabular-nums whitespace-nowrap';
  const showStateChip = row.state !== 'active';

  return (
    <tr className="border-t border-hair hover:bg-canvas/60">
      <td className="px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <PersonLink id={row.id} name={row.name} face={row.face} sub={sub} form={row.onboarding} />
          {showStateChip && (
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
          {!showStateChip && row.contract?.kind === 'trial' && (
            <Chip tone={CONTRACT_TONE.trial} small>
              {t('contract.trial')}
            </Chip>
          )}
        </div>
      </td>
      <td className="px-3 py-2.5 whitespace-nowrap">
        {tasks && (tasks.overdue > 0 || tasks.on_time !== null) ? (
          <div className="flex flex-col gap-0.5 text-xs">
            {tasks.overdue > 0 && (
              <span className="font-semibold text-danger">
                {t('profile.rowOverdue', { n: f.number(tasks.overdue) })}
              </span>
            )}
            {tasks.on_time !== null && (
              <span className="text-text-2">
                {t('profile.rowOnTime', { n: f.number(Math.round(tasks.on_time)) })}
              </span>
            )}
          </div>
        ) : (
          <span className="text-xs text-text-2">—</span>
        )}
      </td>
      {canPay && (
        <>
          <td className={numCell}>
            <div className="flex flex-col items-end gap-0.5">
              <span className="font-bold">
                {slip && slip.kpi_score !== null ? f.number(Math.round(slip.kpi_score)) : '—'}
              </span>
              {result && result.missing > 0 && (
                <span className="text-[11px] font-medium text-warn">
                  {t('pay.results.missing', { n: f.number(result.missing) })}
                </span>
              )}
            </div>
          </td>
          <td className={`${numCell} text-text-2`}>
            {slip && slip.base > 0 ? f.number(slip.base) : '—'}
          </td>
          <td className={`${numCell} ${plus > 0 ? 'font-medium text-good' : 'text-text-2'}`}>
            {plus > 0 ? `+${f.number(plus)}` : '—'}
          </td>
          <td className={`${numCell} text-text-2`}>{minus > 0 ? `−${f.number(minus)}` : '—'}</td>
          <td className={numCell}>
            {slip ? (
              <button
                type="button"
                className="min-h-10 rounded-lg px-2 font-extrabold text-primary-text hover:bg-tint"
                aria-label={t('pay.month.open', { name: slip.staff.name })}
                onClick={() => onOpenSlip(slip.id)}
              >
                {f.number(slip.net)}
              </button>
            ) : (
              <span className="text-text-2">—</span>
            )}
          </td>
        </>
      )}
    </tr>
  );
}
