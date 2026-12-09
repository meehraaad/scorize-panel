import { useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, lazy, startTransition, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useSearchParams } from '@/lib/router/searchParams';
import { BackLink } from '@/components/ui/BackLink';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { STAFF_ACCESS_PERMISSION } from '@/lib/access/api';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { ATTENDANCE_PERMISSION, hasPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { idParam } from '@/lib/router/lazyPage';
import { HR_PERMISSION, PAY_PERMISSION, fileQuery, isStaffFile } from './api';
import { FileDetails } from './components/FileDetails';
import { FileAlerts, FileHero } from './components/FileSummary';
import { HistoryTimeline } from './components/HistoryTimeline';
import { KpiTab } from './components/KpiTab';
import { MoveCard } from './components/MoveCard';
import { PayDetailsSections } from './components/PayDetailsSections';
import { PersonOverview } from './components/PersonOverview';
import { EditRule } from './calc/EditRule';
import { PayCalculation, type AddKind, type EditTarget } from './calc/PayCalculation';
import { STATE_TONE, firstName, isPhoneName, waitsForForm } from './format';
import { hrPath } from './paths';
import { monthKey, monthOfKey } from './calc/model';
import { firstDayOf, payMonth, type PayMonth } from './pay/api';
import { staffOverviewQuery, type ReportPeriod, type StaffPayMonth } from './profileApi';

const monthIndex = ({ year, month }: PayMonth) => year * 12 + month;

const dialogs = () => import('./components/FileDialogs');
const InfoDialog = lazy(() => dialogs().then((module) => ({ default: module.InfoDialog })));
const ContractDialog = lazy(() => dialogs().then((module) => ({ default: module.ContractDialog })));
const SalaryDialog = lazy(() => dialogs().then((module) => ({ default: module.SalaryDialog })));
const ExitDialog = lazy(() => dialogs().then((module) => ({ default: module.ExitDialog })));
const ReturnDialog = lazy(() => dialogs().then((module) => ({ default: module.ReturnDialog })));
const DocumentDialog = lazy(() => dialogs().then((module) => ({ default: module.DocumentDialog })));

// The new-hire form's tab is HR's own chunk, opened only on that tab.
const OnboardingTab = lazy(() => import('./onboarding/components/OnboardingTab'));
// The access tab too: HR's access section's form, for this person.
const AccessTab = lazy(() => import('./components/AccessTab'));
// The slip sheet: opened from the Pay tab when editing a person's slip.
const PersonSheet = lazy(() => import('./pay/components/PersonSheet'));
const AddDialog = lazy(() => import('./pay/components/add/AddDialog'));
// «کار جدید»: the shared task composer, addressed to this person.
const NewTaskDialog = lazy(() =>
  import('@/components/tasks/NewTask').then((module) => ({ default: module.NewTaskDialog })),
);

/**
 * The profile's five places (canvas «پرونده‌ی همکار»): KPIs and pay for pay's key, the file and
 * its history for HR. The tab is in the address (`?tab=`).
 */
type Tab = 'overview' | 'kpi' | 'pay' | 'file' | 'history';
/** Inside «پرونده»: the file itself, the new-hire form (once Django serves it) and access. */
type FilePart = 'details' | 'form' | 'access';
type Open = 'info' | 'contract' | 'salary' | 'exit' | 'return' | 'document' | 'task' | null;

/** `/hr/staff/:id`: a staff member's unified profile (work overview, payroll, and HR file). */
export default function PersonPage() {
  const id = idParam(useParams().id);
  const { t } = useTranslation('hr');
  if (id === null)
    return (
      <PageStack>
        <BackLink to={hrPath('staff')}>{t('person.back')}</BackLink>
        <EmptyState variant="card">{t('person.missing')}</EmptyState>
      </PageStack>
    );
  return <PersonFile id={id} />;
}

/**
 * One staff member's unified profile: work overview & reports (for HR and Payroll), payroll & KPI
 * details (for Payroll), and personal details, contracts, documents, moves, history & access (for HR).
 */
function PersonFile({ id }: { id: number }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const me = useUser();
  const canManage = hasPermission(me, HR_PERMISSION);
  const canPay = hasPermission(me, PAY_PERMISSION);
  const { data: record } = useSuspenseQuery(fileQuery(id));
  const fullFile = isStaffFile(record) ? record : null;

  const [period, setPeriodNow] = useState<ReportPeriod>('week');
  const [reportShift, setReportShiftNow] = useState(0);
  // In a transition: the page keeps showing the last figures while the next ones load, instead of
  // falling back to its skeleton
  const setPeriod = (value: ReportPeriod) => startTransition(() => setPeriodNow(value));
  const setReportShift = (value: number) => startTransition(() => setReportShiftNow(value));
  const [params, setParams] = useSearchParams();
  // The pay tab's month is in the address (`?pay=1405-08`), so a link or a reload keeps it
  const payKey = params.get('pay');
  const payShift =
    payKey && /^\d{4}-\d{2}$/.test(payKey)
      ? Math.min(monthIndex(monthOfKey(payKey)) - monthIndex(payMonth(0)), 0)
      : 0;
  const setPayShift = (value: number) =>
    startTransition(() =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value === 0) next.delete('pay');
          else next.set('pay', monthKey(payMonth(value)));
          return next;
        },
        { replace: true },
      ),
    );
  const reportMonth = payMonth(reportShift);
  const payPeriod = payMonth(payShift);

  const { data: overview } = useSuspenseQuery(
    staffOverviewQuery(id, {
      period,
      year: period === 'month' ? reportMonth.year : undefined,
      month: period === 'month' ? reportMonth.month : undefined,
      pay: payShift === 0 ? undefined : payPeriod,
    }),
  );

  const phoneName = isPhoneName(record.name);
  const pending = waitsForForm(record.name, record.onboarding);
  const opened = (useLocation().state as { tab?: string } | null)?.tab;
  const navigate = useNavigate();
  const formFirst =
    !!fullFile &&
    canManage &&
    ON_SERVER.hrOnboarding &&
    (opened === 'form' || fullFile.onboarding?.status === 'submitted');
  const hrFile = !!fullFile && canManage;
  const tabs: readonly Tab[] = [
    'overview',
    ...(canPay && overview.pay ? (['kpi', 'pay'] as const) : []),
    ...(hrFile ? (['file', 'history'] as const) : []),
  ];
  const asked = params.get('tab');
  // Without `?tab=`, the tab the file opens on, chosen once (approving the form doesn't move it).
  const [fallback] = useState<Tab>(() =>
    formFirst
      ? 'file'
      : hrFile && fullFile.moves.some((move) => move.status === 'open')
        ? 'history'
        : 'overview',
  );
  const tab: Tab = tabs.find((value) => value === asked) ?? fallback;
  const setTab = (value: Tab) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set('tab', value);
        return next;
      },
      { replace: true },
    );
  const [part, setPart] = useState<FilePart>(formFirst ? 'form' : 'details');
  const [open, setOpen] = useState<Open>(null);
  const [documentSlot, setDocumentSlot] = useState<{ type: number | null; name: string } | null>(
    null,
  );

  const parts: readonly FilePart[] = [
    'details',
    ...(ON_SERVER.hrOnboarding ? (['form'] as const) : []),
    ...(fullFile?.is_active && hasPermission(me, STAFF_ACCESS_PERMISSION)
      ? (['access'] as const)
      : []),
  ];
  const leaving = fullFile?.moves.some((move) => move.kind === 'exit' && move.status === 'open');
  const sub = [record.position?.name, record.team && t(`team.${record.team}`), record.manager?.name]
    .filter(Boolean)
    .join(' · ');
  const close = () => setOpen(null);

  return (
    <PageStack>
      <BackLink to={hrPath('staff')}>{t('person.back')}</BackLink>
      {fullFile && canManage ? (
        <>
          <FileHero
            file={fullFile}
            overview={overview}
            onTask={() => setOpen('task')}
            onScore={() => setTab('kpi')}
            actions={
              <>
                <Button variant="soft" onClick={() => setOpen('info')}>
                  <Icon name="pen" size={16} />
                  {t('person.edit')}
                </Button>
                {fullFile.is_active && !leaving && (
                  <Button variant="danger" onClick={() => setOpen('exit')}>
                    {t('person.exit')}
                  </Button>
                )}
                {!fullFile.is_active && (
                  <Button variant="outline" onClick={() => setOpen('return')}>
                    {t('person.return')}
                  </Button>
                )}
              </>
            }
          />
          <FileAlerts
            file={fullFile}
            canDevice={hasPermission(me, ATTENDANCE_PERMISSION)}
            onAction={(to) => {
              if (to === 'form') {
                setTab('file');
                setPart('form');
              } else if (to === 'moves') setTab('history');
              else if (to === 'device') void navigate(hrPath('attendance/settings'));
              else {
                setDocumentSlot(null);
                setOpen(to);
              }
            }}
          />
        </>
      ) : (
        <PageHeader
          // A file made before names were asked is named by the phone until its form is approved.
          title={phoneName ? f.digits(record.name) : record.name}
          subtitle={
            <span className="flex flex-wrap items-center gap-2">
              {sub && <span>{sub}</span>}
              {pending && (
                <Chip tone="neutral" small>
                  {t('onboarding.pending')}
                </Chip>
              )}
              <Chip tone={STATE_TONE[record.state]} small dot>
                {t(`state.${record.state}`)}
              </Chip>
            </span>
          }
        />
      )}
      <FilterTabs
        look="segmented"
        label={t('person.tabs')}
        value={tab}
        onChange={setTab}
        options={tabs.map((value) => ({ value, label: t(`person.tab.${value}`) }))}
      />
      {tab === 'overview' && (
        <PersonOverview
          overview={overview}
          file={hrFile ? fullFile : null}
          period={period}
          month={reportMonth}
          shift={reportShift}
          onPeriod={setPeriod}
          onShift={setReportShift}
          payMonth={payPeriod}
          onKpis={() => setTab('kpi')}
        />
      )}
      {tab === 'kpi' && overview.pay && (
        <KpiTab
          data={overview.pay}
          month={payPeriod}
          shift={payShift}
          onShift={setPayShift}
          position={record.position}
        />
      )}
      {tab === 'pay' && overview.pay && (
        <ProfilePayTab
          payData={overview.pay}
          month={payPeriod}
          shift={payShift}
          onShift={setPayShift}
          person={firstName(record.name)}
          positionName={record.position?.name ?? null}
          staff={{ id, name: record.name }}
          onChangeSalary={canManage && fullFile ? () => setOpen('salary') : undefined}
        />
      )}
      {tab === 'file' && fullFile && (
        <div className="flex flex-col gap-4 lg:gap-5">
          {parts.length > 1 && (
            <FilterTabs
              label={t('person.fileParts')}
              value={part}
              onChange={setPart}
              options={parts.map((value) => ({ value, label: t(`person.part.${value}`) }))}
            />
          )}
          {part === 'details' && (
            <FileDetails
              file={fullFile}
              onEdit={() => setOpen('info')}
              onDocument={(slot) => {
                setDocumentSlot(slot ?? null);
                setOpen('document');
              }}
              onContract={() => setOpen('contract')}
              onSalary={() => setOpen('salary')}
              onAccess={parts.includes('access') ? () => setPart('access') : null}
              onPay={tabs.includes('pay') ? () => setTab('pay') : null}
            />
          )}
          {part === 'form' && (
            <Suspense fallback={<SkeletonRows rows={4} />}>
              <OnboardingTab file={fullFile} />
            </Suspense>
          )}
          {part === 'access' && parts.includes('access') && (
            <Suspense fallback={<SkeletonRows rows={4} />}>
              <AccessTab file={fullFile} />
            </Suspense>
          )}
        </div>
      )}
      {tab === 'history' && fullFile && (
        <div className="flex flex-col gap-4 lg:gap-5">
          {fullFile.moves
            .filter((move) => move.status === 'open')
            .map((move) => (
              <MoveCard key={move.id} move={move} />
            ))}
          <HistoryTimeline rows={fullFile.history} />
        </div>
      )}
      {open && fullFile && (
        <Suspense fallback={null}>
          {open === 'info' && <InfoDialog file={fullFile} onClose={close} />}
          {open === 'contract' && <ContractDialog file={fullFile} onClose={close} />}
          {open === 'salary' && <SalaryDialog file={fullFile} onClose={close} />}
          {open === 'exit' && <ExitDialog file={fullFile} onClose={close} />}
          {open === 'return' && <ReturnDialog file={fullFile} onClose={close} />}
          {open === 'document' && (
            <DocumentDialog
              file={fullFile}
              onClose={close}
              initialType={documentSlot?.type}
              kept={documentSlot?.name}
            />
          )}
          {open === 'task' && (
            <NewTaskDialog
              open
              panel="hr"
              onClose={close}
              to={{ id: fullFile.id, name: fullFile.name, role: fullFile.position?.name ?? '' }}
            />
          )}
        </Suspense>
      )}
    </PageStack>
  );
}

function ProfilePayTab({
  payData,
  month,
  shift,
  onShift,
  person,
  positionName,
  staff,
  onChangeSalary,
}: {
  payData: StaffPayMonth;
  month: PayMonth;
  shift: number;
  onShift: (nextShift: number) => void;
  person: string;
  positionName: string | null;
  /** Who «تغییر» changes rules for (the tab itself needs the pay key). */
  staff: { id: number; name: string };
  /** «تغییر حقوق»: HR's salary dialog (HR's key). */
  onChangeSalary?: (() => void) | undefined;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [adding, setAdding] = useState<AddKind | null>(null);
  // «ماه‌ها»: a month as a shift from this month (the tab's month picker)
  const shiftTo = (row: PayMonth) => {
    const now = payMonth(0);
    onShift(row.year * 12 + row.month - (now.year * 12 + now.month));
  };
  // «تغییر» needs a Django that sends the month's rules (lang PR 465): until then it stays hidden.
  const canEdit = Array.isArray(payData.rules);
  const kpisMap = new Map(payData.results.kpis.map((kpi) => [kpi.id, kpi]));
  const resultRow = payData.results.rows[0];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <IconButton
            icon="chevronStart"
            aria-label={t('pay.previous')}
            onClick={() => onShift(shift - 1)}
          />
          <span className="min-w-32 text-center text-sm font-bold" aria-live="polite">
            {f.monthYear(firstDayOf(month))}
          </span>
          <IconButton
            icon="chevronEnd"
            aria-label={t('pay.next')}
            disabled={shift >= 0}
            onClick={() => onShift(shift + 1)}
          />
        </div>
        {payData.payroll_slip && (
          <Button variant="outline" onClick={() => setSheetOpen(true)}>
            {t('profile.openSlip')}
          </Button>
        )}
      </div>

      {payData.worked || payData.kpis.length > 0 ? (
        <PayCalculation
          data={payData}
          person={person}
          fullName={staff.name}
          positionName={positionName}
          onEdit={canEdit ? setEditing : undefined}
          onMonth={shiftTo}
          onAdd={setAdding}
          onChangeSalary={onChangeSalary}
        />
      ) : (
        <EmptyState variant="card" title={t('me.none')}>
          {t('me.noneHint')}
        </EmptyState>
      )}

      <PayDetailsSections data={payData} />

      {editing && (
        <Suspense fallback={null}>
          <EditRule
            target={editing}
            staff={staff}
            month={month}
            kpis={payData.kpis}
            positionName={positionName}
            onClose={() => setEditing(null)}
          />
        </Suspense>
      )}

      {adding && (
        <Suspense fallback={null}>
          <AddDialog
            initial={{ kind: adding === 'once' ? 'once' : 'reward', staff: staff.id }}
            onClose={() => setAdding(null)}
          />
        </Suspense>
      )}

      {sheetOpen && payData.payroll_slip && (
        <Suspense fallback={null}>
          <PersonSheet
            slip={payData.payroll_slip}
            month={month}
            row={resultRow}
            kpis={kpisMap}
            results={payData.results}
            paid={payData.final}
            onClose={() => setSheetOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
