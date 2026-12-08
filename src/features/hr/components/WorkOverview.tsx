import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { SectionCard } from '@/components/ui/SectionCard';
import { ProgressBar } from '@/components/ui/Progress';
import { useFormat } from '@/lib/i18n/useFormat';
import { safeHref } from '@/lib/url';
import { CONTRACT_TONE, dayOf } from '../format';
import { firstDayOf, type PayMonth } from '../pay/api';
import type {
  DeliveryWorkReport,
  MarketingWorkReport,
  ReportPeriod,
  SalesWorkReport,
  StaffOverview,
  WritingWorkReport,
} from '../profileApi';

const PERIODS: readonly ReportPeriod[] = ['week', 'month'];

/**
 * Shared work-report view for both `/hr/staff/:id` (Overview tab) and `/me` (self overview):
 * period selector (7 days or Jalali month), task counts & on-time share, attendance, team work
 * reports (sales/support, executive, visa, writing, marketing), and optional task items.
 */
export function WorkOverview({
  overview,
  period,
  month,
  shift,
  onPeriod,
  onShift,
  showContract = true,
}: {
  overview: StaffOverview;
  period: ReportPeriod;
  month: PayMonth;
  shift: number;
  onPeriod: (value: ReportPeriod) => void;
  onShift: (nextShift: number) => void;
  showContract?: boolean;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();

  const contract = overview.work.contract;
  const contractHref = contract?.file ? safeHref(contract.file) : null;
  const { reports } = overview;

  return (
    <div className="flex flex-col gap-4">
      <PeriodBar
        overview={overview}
        period={period}
        month={month}
        shift={shift}
        onPeriod={onPeriod}
        onShift={onShift}
      />

      <Glance overview={overview} />

      {showContract && contract && (
        <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Chip tone={CONTRACT_TONE[contract.kind]} small>
              {t(`contract.${contract.kind}`)}
            </Chip>
            <span className="text-sm text-text-2">
              {contract.end
                ? t('person.range', {
                    from: f.date(dayOf(contract.start)),
                    to: f.date(dayOf(contract.end)),
                  })
                : t('person.from', { from: f.date(dayOf(contract.start)) })}
            </span>
          </div>
          {contractHref && (
            <a
              href={contractHref}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-semibold text-primary-text"
            >
              {t('profile.contractFile')}
            </a>
          )}
        </Card>
      )}

      <TeamReports reports={reports} />

      {overview.task_items && (
        <SectionCard id="profile-task-items" title={t('profile.taskItems.title')} variant="panel">
          {overview.task_items.length === 0 ? (
            <EmptyState variant="inset">{t('profile.taskItems.empty')}</EmptyState>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {overview.task_items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 border-t border-hair py-2 first:border-t-0"
                >
                  <span className="flex min-w-0 items-center gap-2 text-sm">
                    <Icon
                      name={item.done ? 'check' : 'clock'}
                      size={16}
                      className={item.done ? 'text-good' : 'text-text-2'}
                    />
                    <span className={item.done ? 'truncate text-text-2 line-through' : 'truncate'}>
                      {item.text}
                    </span>
                  </span>
                  {item.due && (
                    <span className="flex-none text-xs text-text-2">
                      {f.dateShort(dayOf(item.due.slice(0, 10)))}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}
    </div>
  );
}

/** The report's period: the last 7 days or a Jalali month (with its arrows), and its dates. */
export function PeriodBar({
  overview,
  period,
  month,
  shift,
  onPeriod,
  onShift,
  showRange = true,
}: {
  overview: Pick<StaffOverview, 'first' | 'last'>;
  /** The dates beside the arrows (left out where the card under it shows them). */
  showRange?: boolean;
  period: ReportPeriod;
  month: PayMonth;
  shift: number;
  onPeriod: (value: ReportPeriod) => void;
  onShift: (nextShift: number) => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <FilterTabs
        label={t('profile.period.label')}
        value={period}
        onChange={onPeriod}
        options={PERIODS.map((value) => ({ value, label: t(`profile.period.${value}`) }))}
      />
      <div className="flex items-center gap-2">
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
        {showRange && (
          <span className="text-xs text-text-2">
            {t('person.range', {
              from: f.dateShort(dayOf(overview.first)),
              to: f.dateShort(dayOf(overview.last)),
            })}
          </span>
        )}
      </div>
    </div>
  );
}

/** Each of the person's teams' own report for the period (sales, delivery, writing, marketing). */
export function TeamReports({ reports }: { reports: StaffOverview['reports'] }) {
  return (
    <>
      {reports.sales && <SalesReportCard team="sales" report={reports.sales} />}
      {reports.support && <SalesReportCard team="support" report={reports.support} />}
      {reports.executive && <DeliveryReportCard team="executive" report={reports.executive} />}
      {reports.visa && <DeliveryReportCard team="visa" report={reports.visa} />}
      {reports.writing && <WritingReportCard report={reports.writing} />}
      {reports.marketing && <MarketingReportCard report={reports.marketing} />}
    </>
  );
}

/**
 * The period at a glance: one sentence on how the work stands (overdue first), then the task
 * numbers and, for staff on the terminal, attendance, in one card.
 */
function Glance({ overview }: { overview: StaffOverview }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const n = (value: number) => f.number(value);
  const { tasks, attendance } = overview;
  const onTime = tasks.on_time == null ? null : Math.round(tasks.on_time);
  const verdict =
    tasks.overdue > 0
      ? {
          tone: 'bg-warn-tint text-warn',
          icon: 'alert' as const,
          text: t('profile.glance.overdue', { count: tasks.overdue, n: n(tasks.overdue) }),
        }
      : tasks.open > 0
        ? {
            tone: 'bg-good-tint text-good',
            icon: 'check' as const,
            text: t('profile.glance.onTrack', { count: tasks.open, n: n(tasks.open) }),
          }
        : {
            tone: 'bg-good-tint text-good',
            icon: 'check' as const,
            text: t('profile.glance.clear'),
          };
  return (
    <section
      aria-label={t('profile.tasks.title')}
      className="flex flex-col gap-5 rounded-card-sm bg-surface p-5 shadow-panel lg:rounded-card lg:px-7 lg:py-6"
    >
      <p
        className={`m-0 flex items-center gap-2.5 self-start rounded-full px-3.5 py-1.5 text-[14px] font-semibold ${verdict.tone}`}
      >
        <Icon name={verdict.icon} size={16} />
        {verdict.text}
      </p>
      <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
        <Big label={t('profile.tasks.open')} value={n(tasks.open)} />
        <Big
          label={t('profile.tasks.overdue')}
          value={n(tasks.overdue)}
          tone={tasks.overdue > 0 ? 'text-urgent' : ''}
        />
        <Big label={t('profile.tasks.done')} value={n(tasks.done)} tone="text-good" />
        <Big
          label={t('profile.tasks.onTime')}
          value={onTime === null ? '—' : t('me.percent', { n: n(onTime) })}
          tone="text-primary-text"
        >
          {onTime !== null && (
            <ProgressBar value={onTime} size="sm" tone={onTime >= 80 ? 'good' : 'primary'} />
          )}
        </Big>
      </dl>
      {attendance && (
        <>
          <h3 className="m-0 border-t border-hair pt-4 text-[15px] font-bold">
            {t('profile.attendance.title')}
          </h3>
          <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
            <Big
              label={t('profile.attendance.workedHours')}
              value={t('profile.hours', { n: f.number(attendance.worked_hours) })}
            />
            <Big
              label={t('profile.attendance.lateDays')}
              value={n(attendance.late_days)}
              tone={attendance.late_days > 0 ? 'text-urgent' : ''}
            />
            <Big
              label={t('profile.attendance.absentDays')}
              value={n(attendance.absent_days)}
              tone={attendance.absent_days > 0 ? 'text-danger' : ''}
            />
            <Big
              label={t('profile.attendance.presentToday')}
              value={t(attendance.present_today > 0 ? 'yes' : 'no')}
              tone={attendance.present_today > 0 ? 'text-good' : 'text-text-2'}
            />
          </dl>
        </>
      )}
    </section>
  );
}

export function Big({
  label,
  value,
  tone = '',
  children,
}: {
  label: string;
  value: string;
  tone?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <dt className="text-[13px] text-text-2">{label}</dt>
      <dd className={`m-0 text-[28px] leading-none font-extrabold tabular-nums ${tone}`}>
        {value}
      </dd>
      {children}
    </div>
  );
}

function MetricCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl bg-canvas p-3">
      <dt className="text-xs text-text-2">{label}</dt>
      <dd className="m-0 text-lg font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function SalesReportCard({ team, report }: { team: 'sales' | 'support'; report: SalesWorkReport }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  return (
    <SectionCard
      id={`profile-report-${team}`}
      title={t('profile.reports.teamTitle', { team: t(`team.${team}`) })}
      variant="panel"
    >
      <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <MetricCell label={t('profile.reports.sales.leads')} value={f.number(report.leads)} />
        <MetricCell label={t('profile.reports.sales.calls')} value={f.number(report.calls)} />
        <MetricCell
          label={t('profile.reports.sales.consultations')}
          value={f.number(report.consultations)}
        />
        <MetricCell label={t('profile.reports.sales.won')} value={f.number(report.contracts_won)} />
        <MetricCell
          label={t('profile.reports.sales.conversion')}
          value={
            report.conversion == null
              ? '—'
              : t('me.percent', { n: f.number(Math.round(report.conversion)) })
          }
        />
        <MetricCell
          label={t('profile.reports.sales.rating')}
          value={report.rating == null ? '—' : f.number(Math.round(report.rating * 10) / 10)}
        />
      </dl>
    </SectionCard>
  );
}

function DeliveryReportCard({
  team,
  report,
}: {
  team: 'executive' | 'visa';
  report: DeliveryWorkReport;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  return (
    <SectionCard
      id={`profile-report-${team}`}
      title={t('profile.reports.teamTitle', { team: t(`team.${team}`) })}
      variant="panel"
    >
      <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCell
          label={t('profile.reports.delivery.activeCases')}
          value={f.number(report.active_cases)}
        />
        <MetricCell
          label={t('profile.reports.delivery.waitingReplies')}
          value={f.number(report.waiting_replies)}
        />
        <MetricCell
          label={t('profile.reports.delivery.waitingDocuments')}
          value={f.number(report.waiting_documents)}
        />
        <MetricCell
          label={t('profile.reports.delivery.replyHours')}
          value={
            report.ticket_reply_hours == null
              ? '—'
              : t('profile.hours', { n: f.number(report.ticket_reply_hours) })
          }
        />
        <MetricCell
          label={t('profile.reports.delivery.submitted')}
          value={f.number(report.submitted)}
        />
        <MetricCell
          label={t('profile.reports.delivery.accepted')}
          value={f.number(report.accepted)}
        />
        {report.satisfaction != null && (
          <MetricCell
            label={t('profile.reports.delivery.satisfaction')}
            value={t('me.percent', { n: f.number(Math.round(report.satisfaction)) })}
          />
        )}
        {report.on_time !== undefined && (
          <MetricCell
            label={t('profile.reports.delivery.onTime')}
            value={
              report.on_time == null
                ? '—'
                : t('me.percent', { n: f.number(Math.round(report.on_time)) })
            }
          />
        )}
      </dl>
    </SectionCard>
  );
}

function WritingReportCard({ report }: { report: WritingWorkReport }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const deliveredTotal = Object.entries(report).reduce(
    (sum, [key, value]) =>
      key.startsWith('delivered_') && typeof value === 'number' && value > 0 ? sum + value : sum,
    0,
  );
  return (
    <SectionCard
      id="profile-report-writing"
      title={t('profile.reports.teamTitle', { team: t('team.writing') })}
      variant="panel"
    >
      <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <MetricCell
          label={t('profile.reports.writing.openOrders')}
          value={f.number(report.open_orders)}
        />
        <MetricCell
          label={t('profile.reports.writing.waitingApplicant')}
          value={f.number(report.waiting_applicant)}
        />
        <MetricCell
          label={t('profile.reports.writing.delivered')}
          value={f.number(deliveredTotal)}
        />
      </dl>
    </SectionCard>
  );
}

function MarketingReportCard({ report }: { report: MarketingWorkReport }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  return (
    <SectionCard
      id="profile-report-marketing"
      title={t('profile.reports.teamTitle', { team: t('team.marketing') })}
      variant="panel"
    >
      <dl className="m-0 grid grid-cols-3 gap-3">
        <MetricCell
          label={t('profile.reports.marketing.inWork')}
          value={f.number(report.in_work)}
        />
        <MetricCell
          label={t('profile.reports.marketing.waitingReview')}
          value={f.number(report.waiting_review)}
        />
        <MetricCell
          label={t('profile.reports.marketing.completed')}
          value={f.number(report.completed)}
        />
      </dl>
    </SectionCard>
  );
}
