import { useSuspenseQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSearchParams } from '@/lib/router/searchParams';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionCard } from '@/components/ui/SectionCard';
import { useFormat } from '@/lib/i18n/useFormat';
import { AttendanceDays } from '../components/AttendanceDays';
import { TaskItems } from '../components/PersonOverview';
import { PeriodBar, TeamReports } from '../components/WorkOverview';
import { firstDayOf } from '../pay/api';
import type { ReportPeriod, StaffOverview } from '../profileApi';
import { workInput } from './workInput';

/**
 * «کار و حضور» (artboard «من · کار و حضور»): the last 7 days or a month: tasks done of those due,
 * on time, hours against the office's, late and absent days, each day of the month on a calendar,
 * my tasks, and my team's numbers.
 */
export default function WorkPage() {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const [params, setParams] = useSearchParams();
  const { period, shift, month, query } = workInput(params);
  const { data: overview } = useSuspenseQuery(query);
  const set = (next: { period?: ReportPeriod; shift?: number }) =>
    setParams(
      (current) => {
        const out = new URLSearchParams(current);
        const p = next.period ?? period;
        const s = next.period === 'week' ? 0 : (next.shift ?? shift);
        if (p === 'month') out.set('period', 'month');
        else out.delete('period');
        if (s) out.set('shift', String(s));
        else out.delete('shift');
        return out;
      },
      { replace: true },
    );
  const items = overview.task_items ?? [];
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <h1 className="sr-only">{t('me.tab.overview')}</h1>
      <PeriodBar
        overview={overview}
        period={period}
        month={month}
        shift={shift}
        onPeriod={(value) => set({ period: value })}
        onShift={(value) => set({ shift: value })}
      />
      <Numbers overview={overview} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-5">
        <SectionCard
          id="me-attendance"
          variant="panel"
          title={
            period === 'month'
              ? t('me.attendanceOf', { month: f.month(firstDayOf(month)) })
              : t('overview.days')
          }
        >
          {overview.attendance?.days ? (
            <AttendanceDays
              first={overview.first}
              last={overview.last}
              days={overview.attendance.days}
              calendar={period === 'month'}
            />
          ) : (
            <EmptyState variant="inset">{t('overview.noTerminal')}</EmptyState>
          )}
        </SectionCard>
        <SectionCard
          id="me-tasks"
          title={t('me.myTasks')}
          end={
            <Link to="/tasks" className="text-sm font-semibold text-primary-text">
              {t('profile.goTasks')}
            </Link>
          }
        >
          {items.length === 0 ? (
            <EmptyState variant="inset">{t('profile.taskItems.empty')}</EmptyState>
          ) : (
            <TaskItems items={items.slice(0, 8)} />
          )}
        </SectionCard>
      </div>
      <TeamReports reports={overview.reports} />
    </div>
  );
}

/** The period's four numbers (artboard): done of due, on time, hours of the office's, late and absent. */
function Numbers({ overview }: { overview: StaffOverview }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { tasks, attendance } = overview;
  const onTime = tasks.on_time == null ? null : Math.round(tasks.on_time);
  return (
    <dl className="m-0 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      <Cell
        label={t('me.doneTasks')}
        value={f.number(tasks.done)}
        note={
          tasks.eligible !== undefined
            ? t('me.ofTasks', { count: tasks.eligible, n: f.number(tasks.eligible) })
            : undefined
        }
      />
      <Cell
        label={t('overview.onTime')}
        value={onTime === null ? '—' : t('me.percent', { n: f.number(onTime) })}
        note={
          tasks.late ? t('me.lateTasks', { count: tasks.late, n: f.number(tasks.late) }) : undefined
        }
      />
      <Cell
        label={t('profile.attendance.workedHours')}
        value={attendance ? f.number(attendance.worked_hours) : '—'}
        note={
          attendance?.target_hours !== undefined
            ? t('me.targetHours', { n: f.number(attendance.target_hours) })
            : undefined
        }
      />
      <Cell
        label={t('me.lateAbsent')}
        value={
          attendance
            ? t('me.days', {
                count: attendance.late_days + attendance.absent_days,
                n: f.number(attendance.late_days + attendance.absent_days),
              })
            : '—'
        }
        note={
          attendance
            ? t('me.lateAbsentNote', {
                late: f.number(attendance.late_days),
                absent: f.number(attendance.absent_days),
              })
            : undefined
        }
        tone={attendance && attendance.late_days + attendance.absent_days > 0 ? 'text-urgent' : ''}
      />
    </dl>
  );
}

function Cell({
  label,
  value,
  note,
  tone = '',
}: {
  label: string;
  value: ReactNode;
  note?: string | undefined;
  tone?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-card-sm bg-surface p-4 shadow-panel lg:p-5">
      <dt className="text-caption text-text-2">{label}</dt>
      <dd className={`m-0 text-[26px] leading-none font-extrabold tabular-nums ${tone}`}>
        {value}
      </dd>
      {note && <dd className="m-0 text-caption text-text-2">{note}</dd>}
    </div>
  );
}
