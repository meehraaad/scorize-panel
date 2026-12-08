import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/Progress';
import { SectionCard } from '@/components/ui/SectionCard';
import { addDays, toCalendar } from '@/lib/calendar';
import { useFormat } from '@/lib/i18n/useFormat';
import type { StaffFile } from '../api';
import { dayOf } from '../format';
import { firstDayOf, type PayMonth } from '../pay/api';
import type { AttendanceDay, ReportPeriod, StaffOverview } from '../profileApi';
import { Big, PeriodBar, TeamReports } from './WorkOverview';

type DayStatus = AttendanceDay['status'] | 'off';

/** A day's square on the strip (canvas «این هفته»): green on time, gold late, red absent, grey off. */
const DAY_TONE: Record<DayStatus, string> = {
  present: 'bg-good',
  late: 'bg-warn',
  absent: 'bg-danger',
  pending: 'border-2 border-dashed border-text-3 bg-transparent',
  off: 'bg-hair',
};

/**
 * HR's «نمای کلی» of one person (canvas «پرونده‌ی همکار»): the period's work and each day at the
 * office, this month's KPIs (pay's key), the work facts beside them and the team's own report.
 */
export function PersonOverview({
  overview,
  file,
  period,
  month,
  shift,
  onPeriod,
  onShift,
  payMonth,
  onKpis,
}: {
  overview: StaffOverview;
  /** HR's file (the phone and the work email are on it); null for pay's key alone. */
  file: StaffFile | null;
  period: ReportPeriod;
  month: PayMonth;
  shift: number;
  onPeriod: (value: ReportPeriod) => void;
  onShift: (nextShift: number) => void;
  /** The month the KPIs are of (the pay tab's). */
  payMonth: PayMonth;
  /** «همه»: the KPI tab. */
  onKpis: () => void;
}) {
  const { t } = useTranslation('hr');
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <PeriodBar
        overview={overview}
        period={period}
        month={month}
        shift={shift}
        onPeriod={onPeriod}
        onShift={onShift}
        showRange={false}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5">
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <PeriodCard overview={overview} period={period} />
          <KpiMini overview={overview} month={payMonth} onAll={onKpis} />
          <TeamReports reports={overview.reports} />
          {overview.task_items && (
            <SectionCard id="profile-task-items" title={t('profile.taskItems.title')}>
              {overview.task_items.length === 0 ? (
                <EmptyState variant="inset">{t('profile.taskItems.empty')}</EmptyState>
              ) : (
                <TaskItems items={overview.task_items} />
              )}
            </SectionCard>
          )}
        </div>
        <WorkFacts overview={overview} file={file} />
      </div>
    </div>
  );
}

/** The period's tasks and, for someone on the terminal, the hours and each day's square. */
function PeriodCard({ overview, period }: { overview: StaffOverview; period: ReportPeriod }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { tasks, attendance } = overview;
  const onTime = tasks.on_time == null ? null : Math.round(tasks.on_time);
  return (
    <section
      aria-labelledby="overview-period"
      className="flex flex-col gap-5 rounded-card-sm bg-surface p-5 shadow-panel lg:rounded-card lg:px-7 lg:py-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="overview-period" className="m-0 text-section font-bold">
          {t(`overview.period.${period}`)}
        </h2>
        <span className="text-label text-text-2">
          {t('person.range', {
            from: f.dateShort(dayOf(overview.first)),
            to: f.dateShort(dayOf(overview.last)),
          })}
        </span>
      </div>
      <dl className="m-0 grid grid-cols-3 gap-x-6 gap-y-5">
        <Big label={t('profile.tasks.done')} value={f.number(tasks.done)} tone="text-good" />
        <Big
          label={t('overview.onTime')}
          value={onTime === null ? '—' : t('me.percent', { n: f.number(onTime) })}
          tone="text-primary-text"
        />
        <Big
          label={t('profile.attendance.workedHours')}
          value={attendance ? f.number(attendance.worked_hours) : '—'}
        />
      </dl>
      {attendance?.days ? (
        <DayStrip first={overview.first} last={overview.last} days={attendance.days} />
      ) : (
        !attendance && <p className="m-0 text-small text-text-2">{t('overview.noTerminal')}</p>
      )}
      {attendance && (attendance.late_days > 0 || attendance.absent_days > 0) && (
        <p className="m-0 text-small text-text-2">
          {t('overview.lateAbsent', {
            late: f.number(attendance.late_days),
            absent: f.number(attendance.absent_days),
          })}
        </p>
      )}
    </section>
  );
}

/** Each day of the range: a square in its colour over its weekday (a week) or its day (a month). */
function DayStrip({ first, last, days }: { first: string; last: string; days: AttendanceDay[] }) {
  const { t, i18n } = useTranslation('hr');
  const f = useFormat();
  const byDate = new Map(days.map((day) => [day.date, day]));
  const start = dayOf(first);
  const end = dayOf(last);
  const all: Date[] = [];
  for (let day = start; day <= end && all.length < 62; day = addDays(day, 1)) all.push(day);
  const week = all.length <= 7;
  const narrow = new Intl.DateTimeFormat(i18n.language === 'fa' ? 'fa-IR' : 'en-GB', {
    weekday: week ? 'narrow' : undefined,
  });
  const iso = (day: Date) =>
    `${String(day.getFullYear())}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  return (
    <div className="flex flex-col gap-2">
      <ol aria-label={t('overview.days')} className={`m-0 grid list-none grid-cols-7 gap-1.5 p-0`}>
        {all.map((day) => {
          const found = byDate.get(iso(day));
          const status: DayStatus = found?.status ?? 'off';
          return (
            <li
              key={iso(day)}
              className="flex flex-col items-center gap-1"
              aria-label={`${f.date(day)}: ${t(`overview.day.${status}`)}${
                found && found.hours > 0
                  ? ` · ${t('profile.hours', { n: f.number(found.hours) })}`
                  : ''
              }`}
            >
              <span aria-hidden="true" className={`h-7 w-full rounded-lg ${DAY_TONE[status]}`} />
              <span aria-hidden="true" className="text-caption text-text-2">
                {week ? narrow.format(day) : f.number(toCalendar(day, 'persian').day)}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="m-0 text-caption text-text-2">{t('overview.legend')}</p>
    </div>
  );
}

/** «شاخص‌های <ماه>»: each KPI's value against its target (pay's key only). */
function KpiMini({
  overview,
  month,
  onAll,
}: {
  overview: StaffOverview;
  month: PayMonth;
  onAll: () => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const kpis = overview.pay?.kpis.filter((kpi) => kpi.weight > 0 || kpi.trial) ?? [];
  if (!overview.pay || kpis.length === 0) return null;
  const value = (n: number, unit: string) => `${f.number(n)} ${unit}`.trim();
  return (
    <section
      aria-labelledby="overview-kpis"
      className="flex flex-col gap-4 rounded-card-sm bg-surface p-5 shadow-panel lg:rounded-card lg:px-7 lg:py-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="overview-kpis" className="m-0 text-section font-bold">
          {t('overview.kpis', { month: f.month(firstDayOf(month)) })}
        </h2>
        <button
          type="button"
          onClick={onAll}
          className="min-h-11 rounded-full px-3 text-[14px] font-semibold text-primary-text hover:bg-tint"
        >
          {t('overview.allKpis')}
        </button>
      </div>
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {kpis.map((kpi) => {
          const part = kpi.detail?.part ?? null;
          return (
            <li key={kpi.id} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-[15px]">
                <span className="font-medium">{kpi.name}</span>
                <span className="text-small text-text-2 tabular-nums">
                  {kpi.detail
                    ? t('overview.of', {
                        value: value(kpi.detail.value, kpi.unit),
                        target: value(kpi.target, kpi.unit),
                      })
                    : t('calc.noValue')}
                </span>
              </div>
              <ProgressBar
                value={Math.min(part ?? 0, 100)}
                size="sm"
                tone={part !== null && part >= 100 ? 'good' : 'primary'}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TaskItems({ items }: { items: NonNullable<StaffOverview['task_items']> }) {
  const f = useFormat();
  return (
    <ul className="m-0 flex list-none flex-col p-0 pb-3">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-center justify-between gap-3 border-t border-hair px-5 py-2 first:border-t-0 lg:px-8"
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
  );
}

/** «اطلاعات کاری»: how to reach them at work and their numbers here. */
function WorkFacts({ overview, file }: { overview: StaffOverview; file: StaffFile | null }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { work } = overview;
  const latin = (value: string | number | null | undefined) =>
    value ? <bdi dir="ltr">{f.digits(value)}</bdi> : null;
  const info = file?.info;
  const rows: [string, ReactNode][] = [
    [t('info.phone_number'), latin(info?.phone_number)],
    [t('info.work_email'), latin(info ? info.work_email : work.work_email)],
    [t('info.office_extension'), latin(info ? info.office_extension : work.office_extension)],
    [t('info.mobile_extension'), latin(info ? info.mobile_extension : work.mobile_extension)],
    [t('person.personnelCode'), latin(work.personnel_code)],
    [t('person.entryDate'), work.entry_date ? f.date(dayOf(work.entry_date)) : null],
    [
      t('overview.device'),
      work.devices.length > 0 ? (
        f.list(work.devices.map((number) => t('overview.deviceNumber', { n: f.number(number) })))
      ) : (
        <span className="text-warn">{t('staff.noDevice')}</span>
      ),
    ],
  ];
  return (
    <aside
      aria-labelledby="overview-work"
      className="flex flex-col gap-3 rounded-card-sm bg-surface p-5 shadow-panel lg:rounded-card lg:px-6"
    >
      <h2 id="overview-work" className="m-0 text-section font-bold">
        {t('overview.work')}
      </h2>
      <dl className="m-0 flex flex-col">
        {rows
          .filter(([, value]) => Boolean(value))
          .map(([label, value]) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-3 border-t border-hair py-2.5 first:border-t-0"
            >
              <dt className="text-small text-text-2">{label}</dt>
              <dd className="m-0 text-end text-[15px] font-medium [overflow-wrap:anywhere]">
                {value}
              </dd>
            </div>
          ))}
      </dl>
    </aside>
  );
}
