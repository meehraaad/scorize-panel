import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, lazy, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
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
import { ON_SERVER } from '@/lib/applicant/onServer';
import { hasPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { matchesSearch } from '@/lib/text';
import { HR_PERMISSION, PAY_PERMISSION, staffQuery, type StaffRow, type StaffState } from './api';
import { OrgChart } from './components/OrgChart';
import { PersonLink } from './components/PersonLink';
import { CONTRACT_TONE, STATE_TONE, dayOf } from './format';
import { hrPath } from './paths';

const NewStaffDialog = lazy(() => import('./components/NewStaffDialog'));
const TeamsView = lazy(() => import('./teams/TeamsView'));
const MovesView = lazy(() => import('./MovesView'));
const MonthPage = lazy(() => import('./pay/MonthPage'));
const AddDialog = lazy(() => import('./pay/components/AddDialog'));
const SettingsDialog = lazy(() => import('./pay/SettingsDialog'));

type Filter = 'all' | Exclude<StaffState, 'active'>;
const FILTERS: readonly Filter[] = ['all', 'trial', 'joining', 'leaving', 'inactive'];
type View = 'list' | 'chart' | 'teams' | 'moves' | 'rules';
const VIEWS: readonly View[] = ['list', 'chart', 'teams', 'moves'];
/** The list's columns: the file (`work`) or the month's pay (`pay`, `?cols=pay`, the pay key's). */
type Cols = 'work' | 'pay';
const COLS: readonly Cols[] = ['work', 'pay'];
/** The view in the address (`?view=teams`, `?view=moves`), so a team's page links back to it. */
const viewOf = (params: URLSearchParams): View => {
  const value = params.get('view');
  return VIEWS.find((view) => view === value) ?? 'list';
};

/** Whether the user holds HR's key and pay's. */
function useKeys() {
  const user = useUser();
  return { hr: hasPermission(user, HR_PERMISSION), pay: hasPermission(user, PAY_PERMISSION) };
}

/**
 * Everyone who works here (canvas "کارکنان"): position, team, direct manager, the contract in
 * force, whether the attendance terminal knows them, and a joining or leaving under way. "Left"
 * also lists the people who no longer work here. A new staff member starts here. «تیم‌ها»: each
 * team's state from its people's tasks (teams/TeamsView.tsx). «استخدام و جدایی»: the joinings and
 * leavings under way (MovesView.tsx; `/hr/moves` redirects there).
 */
export default function StaffPage() {
  const keys = useKeys();
  return keys.hr ? <Staff pay={keys.pay} /> : <PayOnly />;
}

/** Pay's key without HR's: the month's pay of everyone, nothing of the files. */
function PayOnly() {
  const { t } = useTranslation('hr');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  return (
    <PageStack>
      <PageHeader
        title={t('staff.payTitle')}
        subtitle={t('pay.subtitle')}
        actions={<PayActions onAdd={() => setAdding(true)} />}
      />
      <SearchField
        className="min-w-56"
        label={t('staff.search')}
        placeholder={t('staff.searchHint')}
        value={search}
        onChange={setSearch}
      />
      <Suspense fallback={<SkeletonRows rows={6} />}>
        <MonthPage search={search} />
      </Suspense>
      {adding && (
        <Suspense fallback={null}>
          <AddDialog onClose={() => setAdding(false)} />
        </Suspense>
      )}
    </PageStack>
  );
}

/** Pay's own actions on the staff page: insurance and tax settings, the rules and «افزودن». */
function PayActions({ onAdd, rules = true }: { onAdd: () => void; rules?: boolean }) {
  const { t } = useTranslation('hr');
  const navigate = useNavigate();
  const [settings, setSettings] = useState(false);
  return (
    <>
      <IconButton
        icon="settings"
        aria-label={t('pay.settings.title')}
        className="bg-surface shadow-panel"
        onClick={() => setSettings(true)}
      />
      {settings && (
        <Suspense fallback={null}>
          <SettingsDialog onClose={() => setSettings(false)} />
        </Suspense>
      )}
      {rules && (
        <Button variant="outline" onClick={() => void navigate(hrPath('pay/plans'))}>
          {t('staff.views.rules')}
        </Button>
      )}
      <Button onClick={onAdd}>
        <Icon name="plus" size={18} />
        {t('pay.add.open')}
      </Button>
    </>
  );
}

function Staff({ pay }: { pay: boolean }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = viewOf(params);
  const cols: Cols = pay && params.get('cols') === 'pay' ? 'pay' : 'work';
  const setView = (value: View) => {
    if (value === 'rules') {
      void navigate(hrPath('pay/plans'));
      return;
    }
    setParams(value === 'list' ? {} : { view: value }, { replace: true });
  };
  const setCols = (value: Cols) => {
    setParams(value === 'pay' ? { cols: 'pay' } : {}, { replace: true });
  };
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [composing, setComposing] = useState(false);
  const { data } = useSuspenseQuery(staffQuery());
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
          <>
            <Button variant={pay ? 'outline' : 'primary'} onClick={() => setAdding(true)}>
              <Icon name="plus" size={18} />
              {t('staff.new')}
            </Button>
            {pay && <PayActions rules={false} onAdd={() => setComposing(true)} />}
          </>
        }
      />
      <FilterTabs
        label={t('staff.view')}
        value={view}
        onChange={setView}
        options={[...VIEWS, ...(pay ? (['rules'] as const) : [])].map((value) => ({
          value,
          label: t(`staff.views.${value}`),
        }))}
      />
      {view === 'teams' ? (
        <Suspense fallback={<SkeletonRows rows={4} />}>
          <TeamsView />
        </Suspense>
      ) : view === 'moves' ? (
        <Suspense fallback={<SkeletonRows rows={4} />}>
          <MovesView />
        </Suspense>
      ) : view === 'chart' ? (
        <Card aria-label={t('chart.label')}>
          <OrgChart staff={data.results} />
        </Card>
      ) : (
        <>
          <Card aria-label={t('staff.label')}>
            <div
              className={`flex flex-wrap items-center gap-3 px-5 pt-5 lg:px-8 ${cols === 'pay' ? 'pb-5' : ''}`}
            >
              {pay && (
                <FilterTabs
                  label={t('staff.cols.label')}
                  look="pills"
                  value={cols}
                  onChange={setCols}
                  options={COLS.map((value) => ({ value, label: t(`staff.cols.${value}`) }))}
                />
              )}
              {cols === 'work' && (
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
              )}
              <SearchField
                className="min-w-56 flex-1"
                label={t('staff.search')}
                placeholder={t('staff.searchHint')}
                value={search}
                onChange={setSearch}
              />
            </div>
            {cols === 'work' &&
              (filter === 'inactive' && everyone.isPending ? (
                <EmptyState variant="padded">{t('loading')}</EmptyState>
              ) : rows.length === 0 ? (
                <EmptyState variant="padded">{t('staff.empty')}</EmptyState>
              ) : (
                <ul aria-label={t('staff.list')} className="m-0 list-none p-0 pt-3 pb-3">
                  {rows.map((row) => (
                    <StaffItem key={row.id} row={row} />
                  ))}
                </ul>
              ))}
          </Card>
          {cols === 'pay' && (
            <Suspense fallback={<SkeletonRows rows={6} />}>
              <MonthPage search={search} />
            </Suspense>
          )}
        </>
      )}
      {composing && (
        <Suspense fallback={null}>
          <AddDialog onClose={() => setComposing(false)} />
        </Suspense>
      )}
      {adding && (
        <Suspense fallback={null}>
          <NewStaffDialog open onClose={() => setAdding(false)} />
        </Suspense>
      )}
    </PageStack>
  );
}

function StaffItem({ row }: { row: StaffRow }) {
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
