import { useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, lazy, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router';
import { BackLink } from '@/components/ui/BackLink';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { SectionCard } from '@/components/ui/SectionCard';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { STAFF_ACCESS_PERMISSION } from '@/lib/access/api';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { hasPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { idParam } from '@/lib/router/lazyPage';
import { safeHref } from '@/lib/url';
import {
  HR_PERMISSION,
  PAY_PERMISSION,
  fileQuery,
  isStaffFile,
  type HistoryRow,
  type StaffFile,
} from './api';
import { Facts } from './components/Facts';
import { FileAlerts, FileHero } from './components/FileSummary';
import { MoveCard } from './components/MoveCard';
import { PayDetailsSections } from './components/PayDetailsSections';
import { EditRule } from './calc/EditRule';
import { PayCalculation, type EditTarget } from './calc/PayCalculation';
import { WorkOverview } from './components/WorkOverview';
import { CONTRACT_TONE, STATE_TONE, dayOf, isPhoneName, waitsForForm } from './format';
import { useAnswerText } from './onboarding/answerText';
import { EMPTY_ANSWERS, type FieldKey } from './onboarding/fields';
import { hrPath, planPath } from './paths';
import { firstDayOf, payMonth, type PayMonth } from './pay/api';
import { staffOverviewQuery, type ReportPeriod, type StaffPayMonth } from './profileApi';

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

/** The profile's five places (canvas «پرونده‌ی همکار»): HR's file and history only for HR. */
type Tab = 'overview' | 'pay' | 'file' | 'history';
/** Inside «پرونده»: the file itself, the new-hire form (once Django serves it) and access. */
type FilePart = 'details' | 'form' | 'access';
/** What an approved form added to the file, in the form's order. */
const PERSONAL: readonly FieldKey[] = [
  'preferred_name',
  'first_name_en',
  'last_name_en',
  'gender',
  'id_issue_place',
  'education',
  'field_of_study',
  'university',
  'military_status',
  'iban',
  'bank_name',
  'emergency_name',
  'emergency_relation',
  'emergency_phone',
];
type Open = 'info' | 'contract' | 'salary' | 'exit' | 'return' | 'document' | null;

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

  const [period, setPeriod] = useState<ReportPeriod>('week');
  const [reportShift, setReportShift] = useState(0);
  const [payShift, setPayShift] = useState(0);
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
  const formFirst =
    !!fullFile &&
    canManage &&
    ON_SERVER.hrOnboarding &&
    (opened === 'form' || fullFile.onboarding?.status === 'submitted');
  const [tab, setTab] = useState<Tab>(() => {
    if (!fullFile || !canManage) return 'overview';
    if (formFirst) return 'file';
    if (fullFile.moves.some((move) => move.status === 'open')) return 'history';
    return 'overview';
  });
  const [part, setPart] = useState<FilePart>(formFirst ? 'form' : 'details');
  const [open, setOpen] = useState<Open>(null);

  const hrFile = !!fullFile && canManage;
  const tabs: readonly Tab[] = [
    'overview',
    ...(canPay ? (['pay'] as const) : []),
    ...(hrFile ? (['file', 'history'] as const) : []),
  ];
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
            actions={
              <>
                <Button variant="outline" onClick={() => setOpen('info')}>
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
            onAction={(to) => {
              if (to === 'form') {
                setTab('file');
                setPart('form');
              } else if (to === 'moves') setTab('history');
              else setOpen(to);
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
          actions={
            fullFile && canManage ? (
              <>
                <Button variant="outline" onClick={() => setOpen('info')}>
                  <Icon name="pen" size={16} />
                  {t('person.edit')}
                </Button>
                {fullFile.is_active && !leaving && (
                  <Button variant="danger" onClick={() => setOpen('exit')}>
                    {t('person.exit')}
                  </Button>
                )}
                {!fullFile.is_active && (
                  <Button onClick={() => setOpen('return')}>{t('person.return')}</Button>
                )}
              </>
            ) : undefined
          }
        />
      )}
      <FilterTabs
        label={t('person.tabs')}
        value={tab}
        onChange={setTab}
        options={tabs.map((value) => ({ value, label: t(`person.tab.${value}`) }))}
      />
      {tab === 'overview' && (
        <WorkOverview
          overview={overview}
          period={period}
          month={reportMonth}
          shift={reportShift}
          onPeriod={setPeriod}
          onShift={setReportShift}
        />
      )}
      {tab === 'pay' && canPay && overview.pay && (
        <ProfilePayTab
          payData={overview.pay}
          month={payPeriod}
          shift={payShift}
          onShift={setPayShift}
          person={record.name.split(' ')[0] ?? record.name}
          positionName={record.position?.name ?? null}
          staff={{ id, name: record.name }}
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
            <>
              <InfoTab file={fullFile} />
              <WorkTab
                file={fullFile}
                onContract={() => setOpen('contract')}
                onSalary={() => setOpen('salary')}
              />
              <SectionCard
                id="hr-documents"
                title={t('person.documents')}
                end={
                  <Button variant="outline" onClick={() => setOpen('document')}>
                    <Icon name="upload" size={16} />
                    {t('person.addDocument')}
                  </Button>
                }
              >
                {fullFile.documents.length === 0 ? (
                  <EmptyState variant="inset">{t('person.noDocuments')}</EmptyState>
                ) : (
                  <ul className="m-0 list-none p-0 pb-3">
                    {fullFile.documents.map((document) => {
                      const href = safeHref(document.url);
                      return (
                        <li
                          key={document.id}
                          className="flex min-h-11 items-center gap-3 border-t border-hair px-5 py-2 first:border-t-0 lg:px-8"
                        >
                          <Icon name="document" size={18} className="text-text-2" />
                          <span className="flex-1 font-medium">{document.type.name}</span>
                          {href && (
                            <a
                              href={href}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sm font-semibold text-primary-text"
                            >
                              {t('person.open')}
                            </a>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionCard>
            </>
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
          {fullFile.moves.map((move) => (
            <MoveCard key={move.id} move={move} />
          ))}
          <HistoryTab rows={fullFile.history} />
        </div>
      )}
      {open && fullFile && (
        <Suspense fallback={null}>
          {open === 'info' && <InfoDialog file={fullFile} onClose={close} />}
          {open === 'contract' && <ContractDialog file={fullFile} onClose={close} />}
          {open === 'salary' && <SalaryDialog file={fullFile} onClose={close} />}
          {open === 'exit' && <ExitDialog file={fullFile} onClose={close} />}
          {open === 'return' && <ReturnDialog file={fullFile} onClose={close} />}
          {open === 'document' && <DocumentDialog file={fullFile} onClose={close} />}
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
}: {
  payData: StaffPayMonth;
  month: PayMonth;
  shift: number;
  onShift: (nextShift: number) => void;
  person: string;
  positionName: string | null;
  /** Who «تغییر» changes rules for (the tab itself needs the pay key). */
  staff: { id: number; name: string };
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  // «تغییر» needs a Django that sends the month's rules (lang PR 465): until then it stays hidden.
  const canEdit = Array.isArray(payData.rules);
  const kpisMap = new Map(payData.results.kpis.map((kpi) => [kpi.id, kpi]));
  const resultRow = payData.results.rows[0];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <IconButton
            icon="chevronEnd"
            aria-label={t('pay.previous')}
            onClick={() => onShift(shift - 1)}
          />
          <span className="min-w-32 text-center text-sm font-bold" aria-live="polite">
            {f.monthYear(firstDayOf(month))}
          </span>
          <IconButton
            icon="chevronStart"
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
          positionName={positionName}
          onEdit={canEdit ? setEditing : undefined}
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
            onClose={() => setEditing(null)}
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

function InfoTab({ file }: { file: StaffFile }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { info } = file;
  const date = (value: string | null) => (value ? f.date(dayOf(value)) : '');
  const latin = (value: string | null) => (value ? <bdi dir="ltr">{f.digits(value)}</bdi> : '');
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
      <SectionCard id="hr-person" title={t('person.personal')}>
        <Facts
          label={t('person.personal')}
          rows={[
            [t('info.full_name'), info.full_name],
            [t('info.fathers_name'), info.fathers_name],
            [t('info.national_code'), latin(info.national_code)],
            [t('info.id_number'), latin(info.id_number)],
            [t('info.birth_date'), date(info.birth_date)],
            [t('info.birth_place'), info.birth_place],
            [t('info.marital_status'), info.marital_status && t(`marital.${info.marital_status}`)],
            [
              t('info.number_of_children'),
              info.number_of_children !== null ? f.number(info.number_of_children) : '',
            ],
            [t('info.address'), info.address],
          ]}
        />
      </SectionCard>
      <SectionCard id="hr-contact" title={t('person.workContact')}>
        <Facts
          label={t('person.workContact')}
          rows={[
            [t('info.phone_number'), latin(info.phone_number)],
            [t('info.work_email'), latin(info.work_email)],
            [t('info.internal_email'), latin(info.internal_email)],
            [t('info.office_extension'), latin(info.office_extension)],
            [t('info.mobile_extension'), latin(info.mobile_extension)],
            [t('person.personnelCode'), latin(file.personnel_code)],
            [t('person.entryDate'), date(file.entry_date)],
            [
              t('person.devices'),
              file.devices.length > 0 ? (
                f.list(file.devices.map((number) => f.number(number)))
              ) : (
                <span className="text-warn">{t('staff.noDevice')}</span>
              ),
            ],
          ]}
        />
      </SectionCard>
      {file.personal && (
        <div className="lg:col-span-2">
          <PersonalCard personal={file.personal} />
        </div>
      )}
    </div>
  );
}

/** The details an approved new-hire form added (OB1). */
function PersonalCard({ personal }: { personal: NonNullable<StaffFile['personal']> }) {
  const { t } = useTranslation('hr');
  const text = useAnswerText();
  const answers = { ...EMPTY_ANSWERS, ...personal };
  return (
    <SectionCard id="hr-personal-more" title={t('onboarding.personal')}>
      <Facts
        label={t('onboarding.personal')}
        rows={PERSONAL.map((key) => [t(`onboarding.field.${key}`), text(key, answers)])}
      />
    </SectionCard>
  );
}

function WorkTab({
  file,
  onContract,
  onSalary,
}: {
  file: StaffFile;
  onContract: () => void;
  onSalary: () => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const toman = (amount: number) => t('toman', { amount: f.number(amount) });
  return (
    <>
      <SectionCard
        id="hr-contracts"
        title={t('person.contracts')}
        end={
          <Button variant="outline" onClick={onContract}>
            <Icon name="plus" size={16} />
            {t('person.addContract')}
          </Button>
        }
      >
        {file.contracts.length === 0 ? (
          <EmptyState variant="inset">{t('person.noContracts')}</EmptyState>
        ) : (
          <ul className="m-0 list-none p-0 pb-3">
            {file.contracts.map((contract, index) => {
              const href = safeHref(contract.file);
              return (
                <li
                  key={contract.id}
                  className="flex flex-wrap items-center gap-3 border-t border-hair px-5 py-2.5 first:border-t-0 lg:px-8"
                >
                  <Chip tone={CONTRACT_TONE[contract.kind]} small>
                    {t(`contract.${contract.kind}`)}
                  </Chip>
                  <span className="flex-1 text-[15px]">
                    {contract.end
                      ? t('person.range', {
                          from: f.date(dayOf(contract.start)),
                          to: f.date(dayOf(contract.end)),
                        })
                      : t('person.from', { from: f.date(dayOf(contract.start)) })}
                    {contract.note && (
                      <span className="block text-xs text-text-2">{contract.note}</span>
                    )}
                  </span>
                  {index === 0 && (
                    <Chip tone="good" small>
                      {t('person.inForce')}
                    </Chip>
                  )}
                  {href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-semibold text-primary-text"
                    >
                      {t('person.open')}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>
      <SectionCard
        id="hr-pay"
        title={t('person.pay')}
        subtitle={t('person.payHint')}
        end={
          <Button variant="outline" onClick={onSalary}>
            <Icon name="pen" size={16} />
            {t('person.changeSalary')}
          </Button>
        }
      >
        <Facts
          label={t('person.pay')}
          rows={[
            [t('person.salary'), file.pay.salary !== null ? toman(file.pay.salary) : ''],
            [t('person.insurance'), t(file.pay.has_insurance ? 'yes' : 'no')],
            [t('person.commission'), file.pay.commission],
          ]}
        />
        {file.pay.changes.length > 0 && (
          <ul aria-label={t('person.salaryHistory')} className="m-0 list-none p-0 pb-3">
            {file.pay.changes.map((change) => (
              <li
                key={change.id}
                className="flex flex-wrap items-center gap-3 border-t border-hair px-5 py-2 lg:px-8"
              >
                <span className="font-semibold">{toman(change.amount)}</span>
                <span className="flex-1 text-sm text-text-2">
                  {[
                    t('person.effective', { day: f.date(dayOf(change.effective)) }),
                    change.by,
                    change.note,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 flex flex-wrap gap-x-5 border-t border-hair px-5 py-2 text-[14px] lg:px-8">
          <Link
            className="min-h-11 content-center font-semibold text-primary-text"
            to={planPath(`person:${String(file.id)}`)}
          >
            {t('person.ownRule')}
          </Link>
          <Link
            className="min-h-11 content-center font-semibold text-primary-text"
            to={hrPath('staff')}
          >
            {t('person.slips')}
          </Link>
        </p>
      </SectionCard>
    </>
  );
}

function HistoryTab({ rows }: { rows: HistoryRow[] }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const text = (row: HistoryRow) => {
    switch (row.kind) {
      case 'contract':
        return t('history.contract', { kind: t(`contract.${row.contract ?? 'fixed'}`) });
      case 'salary':
        return t('history.salary', {
          amount: t('toman', { amount: f.number(row.amount ?? 0) }),
        });
      case 'entry':
      case 'exit':
        return t(`history.${row.kind}`, { status: t(`move.status.${row.status ?? 'open'}`) });
      default:
        return t(`history.${row.kind}`);
    }
  };
  return (
    <Card aria-label={t('person.tab.history')}>
      <ol className="m-0 list-none p-0 py-3">
        {rows.map((row, index) => (
          <li
            key={`${row.kind}-${row.at}-${String(index)}`}
            className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-5 py-2 lg:px-8"
          >
            <span className="w-28 flex-none text-sm text-text-2">{f.date(dayOf(row.at))}</span>
            <span className="flex-1 text-[15px]">
              {text(row)}
              {row.reason && <span className="text-text-2"> · {row.reason}</span>}
            </span>
            {row.by && <span className="text-xs text-text-2">{row.by}</span>}
          </li>
        ))}
      </ol>
    </Card>
  );
}
