import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import {
  Fragment,
  Suspense,
  lazy,
  startTransition,
  useDeferredValue,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { QuerySection } from '@/components/ui/QuerySection';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs, SearchField } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { ProgressBar } from '@/components/ui/Progress';
import { Sheet } from '@/components/ui/Sheet';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { StatGrid } from '@/components/ui/StatGrid';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { hasPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { matchesSearch } from '@/lib/text';
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { HR_PERMISSION, PAY_PERMISSION, staffQuery, type StaffRow } from './api';
import { AttentionList, type Attention } from './components/AttentionList';
import { OrgChart } from './components/OrgChart';
import { PayrollWorkflowCard } from './components/PayrollWorkflowCard';
import { PersonPane } from './components/PersonPane';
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
import { missingValues, slipDeductions, slipRewards, useDraftPay } from './pay/monthState';
import { pulseQuery, type PulseData, type ReportPeriod } from './profileApi';
import {
  STAFF_FILTERS,
  useStaffParams,
  type StaffCols,
  type StaffFilter,
  type StaffView,
} from './staffParams';

const NewStaffDialog = lazy(() => import('./components/NewStaffDialog'));
const TeamsView = lazy(() => import('./teams/TeamsView'));
const MovesView = lazy(() => import('./MovesView'));
const RulesView = lazy(() => import('./pay/RulesView'));
const AddDialog = lazy(() => import('./pay/components/add/AddDialog'));

const PERIODS: readonly ReportPeriod[] = ['week', 'month'];
const ENDING_DAYS = 30;

/**
 * «کارکنان» (canvas "کارکنان"): one list of people with two column sets, «کار و قرارداد»
 * (manager, contract, state, salary) and «حقوق و عملکرد» (the month's salary, score, rewards,
 * deductions and net). Above it, with the pay columns, the month's pay band; then «نیاز به توجه».
 * A row opens the person beside the list (a sheet on phones). The org chart, teams, joinings and
 * leavings, and «قاعده‌های حقوق و KPI» are views of the same page. Everything that picks what is
 * shown sits in the address.
 */
export default function StaffPage() {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const me = useUser();
  const canManage = hasPermission(me, HR_PERMISSION);
  const canPay = hasPermission(me, PAY_PERMISSION);
  const views: StaffView[] = [
    'list',
    'chart',
    ...(canManage ? (['teams', 'moves'] as const) : []),
    ...(canPay ? (['rules'] as const) : []),
  ];
  const params = useStaffParams(views, canPay);
  const { view, cols, month, shift, filter, team } = params;
  // What is typed shows at once; the address follows (a navigation, which may lag a keystroke)
  const [search, setSearch] = useState(params.search);
  // The address follows once typing pauses; the list filters on a deferred copy, so typing stays
  // smooth on a long list
  const settledSearch = useDebouncedValue(search);
  const listSearch = useDeferredValue(search);
  useEffect(() => {
    if (settledSearch !== params.search) params.set({ q: settledSearch || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the typed text settles
  }, [settledSearch]);
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const [adding, setAdding] = useState(false);
  const [composing, setComposing] = useState(false);

  // The pulse's own period (not in the address: it is a glance, not a place)
  const [period, setPeriod] = useState<ReportPeriod>('week');
  const [pulseShift, setPulseShift] = useState(0);
  const pulseMonth = payMonth(pulseShift);

  const { data } = useSuspenseQuery(staffQuery());
  const { data: pulse } = useSuspenseQuery(
    pulseQuery({
      period,
      year: period === 'month' ? pulseMonth.year : undefined,
      month: period === 'month' ? pulseMonth.month : undefined,
      all: filter === 'inactive',
    }),
  );
  const results = useQuery({ ...resultsQuery(month), enabled: canPay });
  const payroll = useQuery({ ...payrollQuery(month), enabled: canPay });
  useDraftPay(month, shift, results.data, payroll.data, canPay);

  const everyone = useQuery({ ...staffQuery(true), enabled: filter === 'inactive' });
  const source = filter === 'inactive' ? (everyone.data?.results ?? []) : data.results;

  const slipsByStaff = new Map((payroll.data?.slips ?? []).map((slip) => [slip.staff.id, slip]));
  const resultByStaff = new Map((results.data?.rows ?? []).map((row) => [row.staff.id, row]));
  const kpisMap = new Map((results.data?.kpis ?? []).map((kpi) => [kpi.id, kpi]));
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
      (!team || row.team === team) &&
      matchesSearch(
        listSearch,
        row.name,
        row.position?.name ?? '',
        row.personnel_code,
        row.manager?.name ?? '',
      ),
  );

  const count = (value: StaffFilter) =>
    value === 'all'
      ? data.results.length
      : value === 'inactive'
        ? undefined
        : value === 'attention'
          ? data.results.filter(needsAttention).length
          : data.results.filter((row) => row.state === value).length;

  // «نیاز به توجه»: values not entered while the month is checked, open objections, contracts and
  // trials about to end.
  const attention: Attention[] = [
    ...(results.data && !results.data.closed && !results.data.final
      ? missingValues(results.data).map((item) => ({
          key: `m${String(item.row.staff.id)}-${String(item.kpi.id)}`,
          kind: 'missing' as const,
          staff: item.row.staff,
          kpi: item.kpi.name,
        }))
      : []),
    ...(results.data?.disputes ?? [])
      .filter((item) => item.status === 'open')
      .map((item) => ({
        key: `d${String(item.id)}`,
        kind: 'dispute' as const,
        staff: item.staff,
        kpi: item.kpi.name,
        text: item.text,
      })),
    ...pulse.ending
      .map((item) => ({ item, days: daysUntil(item.end) }))
      .filter(({ days }) => days >= 0 && days <= ENDING_DAYS)
      .map(({ item, days }) => ({
        key: `e${String(item.staff.id)}`,
        kind: 'ending' as const,
        staff: item.staff,
        days,
        trial: item.kind === 'trial',
      })),
  ];

  const opened = params.open === null ? undefined : source.find((row) => row.id === params.open);
  const pane = opened && (
    <PersonPane
      row={opened}
      month={month}
      tab={params.tab}
      onTab={(tab) => params.set({ tab })}
      onClose={params.closePerson}
      canPay={canPay}
      canManage={canManage}
      slip={slipsByStaff.get(opened.id)}
      result={resultByStaff.get(opened.id)}
      results={results.data}
      kpis={kpisMap}
      paid={payFinal}
      monthLoad={{
        pending: results.isPending || payroll.isPending,
        error: results.error ?? payroll.error,
        retry: () => {
          void results.refetch();
          void payroll.refetch();
        },
      }}
      inSheet={!desktop}
    />
  );
  const columns = columnsOf(
    cols,
    canPay,
    data.results.some((row) => row.pay),
  );

  return (
    <PageStack>
      <PageHeader
        title={t('staff.title')}
        subtitle={t('staff.subtitle', { n: f.number(data.results.length) })}
        actions={
          canManage || canPay ? (
            // One bubble, two halves: «افزودن» (a KPI, a reward or a penalty, a one-off line or a
            // salary change) and «کارمند جدید»; each half shows only with its own key
            <div className="inline-flex h-11 items-stretch overflow-hidden rounded-full bg-primary text-[15px] font-semibold text-on-primary">
              {canPay && (
                <button
                  type="button"
                  onClick={() => setComposing(true)}
                  className="inline-flex items-center gap-2 px-5 transition-colors hover:bg-primary-hover"
                >
                  <Icon name="plus" size={18} />
                  {t('pay.add.open')}
                </button>
              )}
              {canPay && canManage && <span aria-hidden className="my-2.5 w-px bg-on-primary/30" />}
              {canManage && (
                <button
                  type="button"
                  onClick={() => setAdding(true)}
                  className="inline-flex items-center gap-2 px-5 transition-colors hover:bg-primary-hover"
                >
                  <Icon name="userPlus" size={18} />
                  {t('staff.new')}
                </button>
              )}
            </div>
          ) : undefined
        }
      />
      <FilterTabs
        label={t('staff.view')}
        value={view}
        onChange={params.setView}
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
      ) : view === 'rules' && canPay ? (
        <Suspense fallback={<SkeletonRows rows={6} />}>
          <RulesView
            plan={params.plan}
            onPlan={(key) => params.set({ plan: key === 'all' ? null : key })}
            settingsOpen={params.settings}
            onSettings={(open) => params.set({ settings: open ? '1' : null })}
          />
        </Suspense>
      ) : view === 'chart' ? (
        <Card aria-label={t('chart.label')}>
          <OrgChart staff={data.results} />
        </Card>
      ) : (
        <>
          {cols === 'pay' && canPay && (results.isError || payroll.isError) && (
            <QuerySection
              pending={false}
              error={results.error ?? payroll.error}
              retry={() => {
                void results.refetch();
                void payroll.refetch();
              }}
            >
              {null}
            </QuerySection>
          )}
          {cols === 'pay' && results.data && payroll.data && (
            <PayrollWorkflowCard
              key={`${String(month.year)}-${String(month.month)}`}
              month={month}
              shift={shift}
              onShift={(value) => params.setMonth(payMonth(value))}
              results={results.data}
              payroll={payroll.data}
            />
          )}

          {cols === 'work' && (
            <PulseCard
              pulse={pulse}
              period={period}
              month={pulseMonth}
              shift={pulseShift}
              onPeriod={(value) => startTransition(() => setPeriod(value))}
              onShift={(value) => startTransition(() => setPulseShift(value))}
            />
          )}

          <AttentionList items={attention} onOpen={params.openPerson} />

          <div
            className={`grid grid-cols-[minmax(0,1fr)] items-start gap-5 ${pane && desktop ? 'lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]' : ''}`}
          >
            <Card aria-label={t('staff.label')}>
              <div className="flex flex-col gap-3 px-5 pt-5 lg:px-6">
                <div className="flex flex-wrap items-center gap-3">
                  {canPay && (
                    <FilterTabs
                      label={t('staff.cols.label')}
                      look="pills"
                      value={cols}
                      onChange={(value: StaffCols) =>
                        params.set({ cols: value === 'pay' ? 'pay' : null })
                      }
                      options={[
                        { value: 'work', label: t('staff.cols.work') },
                        {
                          value: 'pay',
                          label: t('staff.cols.pay', { month: f.month(firstDayOf(month)) }),
                        },
                      ]}
                    />
                  )}
                  <SearchField
                    className="min-w-48 flex-1"
                    label={t('staff.search')}
                    placeholder={t('staff.searchHint')}
                    value={search}
                    onChange={setSearch}
                  />
                </div>
                <FilterTabs
                  label={t('staff.filter')}
                  value={filter}
                  onChange={(value) => params.set({ state: value === 'all' ? null : value })}
                  options={STAFF_FILTERS.map((value) => {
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
                {teams.length > 1 && (
                  <FilterTabs
                    label={t('form.team')}
                    look="pills"
                    value={team}
                    onChange={(value) => params.set({ team: value || null })}
                    options={[
                      { value: '', label: t('staff.allTeams') },
                      ...teams.map((value) => ({ value, label: t(`team.${value}`) })),
                    ]}
                  />
                )}
              </div>
              {filter === 'inactive' && everyone.isPending ? (
                <EmptyState variant="padded">{t('loading')}</EmptyState>
              ) : rows.length === 0 ? (
                <EmptyState variant="padded">{t('staff.empty')}</EmptyState>
              ) : (
                <div className="relative mt-4 overflow-x-auto pb-2">
                  <table className="w-full min-w-[680px] border-collapse text-[14px]">
                    <caption className="sr-only">{t('staff.list')}</caption>
                    <thead>
                      <tr className="border-y border-hair text-[12px] text-text-2">
                        <th className="px-5 py-2.5 text-start font-semibold">
                          {t('pay.month.col.person')}
                        </th>
                        {columns.map((column) => (
                          <th
                            key={column}
                            className={`px-2.5 py-2.5 font-semibold whitespace-nowrap ${NUMERIC.has(column) ? 'text-end' : 'text-start'}`}
                          >
                            {column === 'score' || column === 'net'
                              ? t(`staff.col.${column}`, { month: f.month(firstDayOf(month)) })
                              : t(`staff.col.${column}`)}
                          </th>
                        ))}
                        <th className="w-12 px-2 py-2.5">
                          <span className="sr-only">{t('staff.openCol')}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <StaffTableRow
                          key={row.id}
                          row={row}
                          columns={columns}
                          month={month}
                          overdue={pulse.people_tasks[String(row.id)]?.overdue ?? 0}
                          slip={slipsByStaff.get(row.id)}
                          result={resultByStaff.get(row.id)}
                          current={row.id === params.open}
                          onOpen={() => params.openPerson(row.id)}
                        />
                      ))}
                    </tbody>
                    {cols === 'pay' && payroll.data && payroll.data.slips.length > 0 && (
                      <tfoot>
                        <tr className="border-t-2 border-hair font-bold tabular-nums">
                          <td className="px-5 py-3">{t('pay.payroll.totals')}</td>
                          <td className="px-3 py-3 text-end text-text-2">
                            {f.number(payroll.data.totals.base)}
                          </td>
                          <td className="px-3 py-3" />
                          <td className="px-3 py-3 text-end text-good">
                            {f.number(slipRewards(payroll.data.totals))}
                          </td>
                          <td className="px-3 py-3 text-end text-danger">
                            {f.number(slipDeductions(payroll.data.totals))}
                          </td>
                          <td className="px-3 py-3 text-end text-[15px] font-extrabold">
                            {f.number(payroll.data.totals.net)}
                          </td>
                          <td />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              )}
              <p className="m-0 px-5 pb-4 text-[13px] text-text-2">
                {cols === 'pay' ? t('staff.payNote') : t('staff.listNote')}
              </p>
            </Card>
            {opened &&
              (desktop ? (
                <div className="sticky top-4 overflow-hidden rounded-card bg-surface shadow-panel">
                  {pane}
                </div>
              ) : (
                <Sheet
                  open
                  onClose={params.closePerson}
                  title={opened.name}
                  closeLabel={t('close')}
                >
                  {pane}
                </Sheet>
              ))}
          </div>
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
    </PageStack>
  );
}

type Column = 'manager' | 'contract' | 'state' | 'salary' | 'score' | 'reward' | 'penalty' | 'net';
const NUMERIC: ReadonlySet<Column> = new Set(['salary', 'reward', 'penalty', 'net']);

/** The columns after the person's: work (who, contract, state, salary) or the month's pay. */
function columnsOf(cols: StaffCols, canPay: boolean, hasPay: boolean): Column[] {
  if (cols === 'pay') return ['salary', 'score', 'reward', 'penalty', 'net'];
  return [
    'manager',
    'contract',
    'state',
    ...(hasPay ? (['salary'] as const) : []),
    ...(canPay ? (['score'] as const) : []),
  ];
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
  const topBirthdays = pulse.birthdays.slice(0, 2);
  const hasHighlights = topAlerts.length > 0 || topBirthdays.length > 0;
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
                icon="chevronStart"
                aria-label={t('pay.previous')}
                onClick={() => onShift(shift - 1)}
              />
              <span className="min-w-28 text-center text-sm font-bold" aria-live="polite">
                {f.monthYear(firstDayOf(month))}
              </span>
              <IconButton
                icon="chevronEnd"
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

/**
 * One person: their name (opens them beside the list) and the column set's cells. An empty slip
 * shows «—», a measured nothing «۰», a score still missing values «ناقص».
 */
function StaffTableRow({
  row,
  columns,
  month,
  overdue,
  slip,
  result,
  current,
  onOpen,
}: {
  row: StaffRow;
  columns: Column[];
  month: { year: number; month: number };
  overdue: number;
  slip?: Slip | undefined;
  result?: ResultRow | undefined;
  current: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const sub = [row.position?.name, row.team && t(`team.${row.team}`)].filter(Boolean).join(' · ');
  const cell = 'px-2.5 py-3 align-middle';
  const num = `${cell} text-end tabular-nums whitespace-nowrap`;
  const contract = row.contract;
  const left = contract?.end ? daysUntil(contract.end) : null;
  const soon = left !== null && left >= 0 && left <= ENDING_DAYS;
  const score = slip?.kpi_score ?? result?.score ?? null;
  const incomplete = (result?.missing ?? 0) > 0;
  // A sign stays on the number's left in a right-to-left row
  const signed = (value: number, sign: '+' | '−') =>
    value === 0 ? f.number(0) : <span dir="ltr">{`${sign}${f.number(value)}`}</span>;

  const cells: Record<Column, ReactNode> = {
    manager: <td className={cell}>{row.manager?.name ?? '—'}</td>,
    contract: (
      <td className={cell}>
        {contract ? (
          <span className="flex flex-col">
            <span>{t(`contract.${contract.kind}`)}</span>
            <span
              className={`text-[12px] whitespace-nowrap ${soon ? 'font-semibold text-warn' : 'text-text-2'}`}
            >
              {contract.end
                ? t('pane.until', {
                    day: f.dateShort(dayOf(contract.end)),
                    left: soon ? t('pane.daysLeft', { n: f.number(left) }) : '',
                  })
                : t('pane.noEnd')}
            </span>
          </span>
        ) : (
          <span className="text-text-2">—</span>
        )}
      </td>
    ),
    state: (
      <td className={cell}>
        <span className="flex flex-wrap gap-1">
          <Chip tone={STATE_TONE[row.state]} small dot>
            {row.move
              ? t('staff.moveProgress', {
                  kind: t(`state.${row.state}`),
                  done: f.number(row.move.done),
                  total: f.number(row.move.total),
                })
              : t(`state.${row.state}`)}
          </Chip>
          {row.state === 'active' && contract?.kind === 'trial' && (
            <Chip tone={CONTRACT_TONE.trial} small>
              {t('contract.trial')}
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
        </span>
      </td>
    ),
    salary: (
      <td className={num}>
        {row.pay ? (
          <span className="flex flex-col items-end">
            <b>{f.number(row.pay.total)}</b>
            {row.pay.official !== null && (
              <span className="text-[11px] font-normal text-text-2">
                {t('staff.split', {
                  official: f.number(row.pay.official),
                  extra: f.number(row.pay.total - row.pay.official),
                })}
              </span>
            )}
            {row.pay.next && (
              <span className="text-[11px] font-semibold text-good">
                {t('staff.next', {
                  month: f.month(dayOf(row.pay.next.effective)),
                  amount: f.number(row.pay.next.amount),
                })}
              </span>
            )}
          </span>
        ) : (
          <span className="text-text-2">—</span>
        )}
      </td>
    ),
    score: (
      <td className={cell}>
        {incomplete ? (
          <Chip tone="warn" small>
            {t('pane.incomplete')}
          </Chip>
        ) : score === null ? (
          <span className="text-text-2">—</span>
        ) : (
          <span className="flex items-center gap-2">
            <ProgressBar className="w-16" value={Math.min(score, 100)} />
            <b className="tabular-nums">{t('me.percent', { n: f.number(Math.round(score)) })}</b>
          </span>
        )}
      </td>
    ),
    reward: (
      <td
        className={`${num} ${slip && slipRewards(slip) > 0 ? 'font-semibold text-good' : 'text-text-2'}`}
      >
        {slip ? signed(slipRewards(slip), '+') : '—'}
      </td>
    ),
    penalty: (
      <td
        className={`${num} ${slip && slipDeductions(slip) > 0 ? 'font-semibold text-danger' : 'text-text-2'}`}
      >
        {slip ? signed(slipDeductions(slip), '−') : '—'}
      </td>
    ),
    net: <td className={`${num} font-extrabold`}>{slip ? f.number(slip.net) : '—'}</td>,
  };

  return (
    <tr
      className={`cursor-pointer border-b border-hair hover:bg-canvas/60 ${current ? 'bg-tint/60' : ''}`}
      onClick={onOpen}
    >
      <td className="py-2.5 ps-5 pe-2">
        <button
          type="button"
          className="flex min-h-11 max-w-48 min-w-0 items-center gap-3 rounded-xl text-start focus-visible:outline-2 focus-visible:outline-focus"
          aria-current={current || undefined}
          onClick={(event) => {
            event.stopPropagation();
            onOpen();
          }}
        >
          <Avatar name={row.name} size="sm" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold">{row.name}</span>
            <span className="truncate text-xs text-text-2">
              {sub}
              {overdue > 0 && (
                <span className="font-semibold text-danger">
                  {sub ? ' · ' : ''}
                  {t('profile.rowOverdue', { n: f.number(overdue) })}
                </span>
              )}
            </span>
          </span>
        </button>
      </td>
      {columns.map((column) => (
        <Fragment key={column}>{cells[column]}</Fragment>
      ))}
      <td className="px-2 py-2.5 text-end">
        <IconButton
          icon="chevronEnd"
          aria-label={t('staff.open', { name: row.name, month: f.month(firstDayOf(month)) })}
          onClick={(event) => {
            event.stopPropagation();
            onOpen();
          }}
        />
      </td>
    </tr>
  );
}
