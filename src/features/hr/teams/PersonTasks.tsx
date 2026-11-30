import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { useNow } from '@/lib/useNow';
import { personTasksQuery, type PersonTask, type PersonTaskFilter, type TeamMember } from './api';

/** As the tasks pages colour a status (features/tasks `STATUS_TONE`; a feature can't import it). */
const STATUS_TONE: Record<PersonTask['status'], ChipTone> = {
  open: 'primary',
  sent: 'primary',
  seen: 'neutral',
  in_progress: 'info',
  done: 'good',
  rejected: 'danger',
  queued: 'info',
};

/** An overdue task this old reads as urgent (as the team's overdue list). */
const OLD_DAYS = 7;

/**
 * A person's open or overdue tasks, behind their numbers on a team's page (canvas "HR · کارهای یک
 * نفر"): a panel at the end side from lg, a bottom sheet on phones. Read-only: HR sees a title,
 * status and due time, and a task about a customer only by its kind; opening it marks nothing seen.
 */
export function PersonTasks({
  member,
  filter,
  onFilter,
  onClose,
}: {
  member: TeamMember;
  filter: PersonTaskFilter | null;
  onFilter: (filter: PersonTaskFilter) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  return (
    <Dialog
      open={filter !== null}
      onClose={onClose}
      title={t('personTasks.title', { name: member.name })}
      subtitle={member.position ?? undefined}
      closeLabel={t('personTasks.close')}
    >
      {filter && (
        <div className="flex flex-col gap-3">
          <FilterTabs
            label={t('personTasks.which')}
            value={filter}
            onChange={onFilter}
            options={[
              { value: 'open', label: t('personTasks.open'), count: f.number(member.tasks.open) },
              {
                value: 'overdue',
                label: t('personTasks.overdue'),
                count: f.number(member.tasks.overdue),
              },
            ]}
          />
          <TaskList id={member.id} filter={filter} onFilter={onFilter} />
        </div>
      )}
    </Dialog>
  );
}

function TaskList({
  id,
  filter,
  onFilter,
}: {
  id: number;
  filter: PersonTaskFilter;
  onFilter: (filter: PersonTaskFilter) => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { data, error, isPending, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery(personTasksQuery(id, filter));
  const now = useNow(60_000);

  if (isPending)
    return (
      <div role="status" aria-label={t('personTasks.loading')}>
        <SkeletonRows rows={4} />
      </div>
    );
  if (error) {
    const code = error instanceof ApiError && error.status >= 500 ? error.requestId : null;
    return (
      <EmptyState
        title={t('personTasks.error')}
        icon="alert"
        action={
          <Button variant="primary" onClick={() => void refetch()}>
            {t('personTasks.retry')}
          </Button>
        }
      >
        {t('personTasks.errorHint')}
        {code && (
          <>
            {' '}
            {t('personTasks.code')}{' '}
            <span dir="ltr" className="font-mono tabular-nums">
              {code}
            </span>
          </>
        )}
      </EmptyState>
    );
  }

  const rows = data.pages.flatMap((page) => page.results);
  const count = data.pages[0]?.count ?? 0;
  if (!rows.length)
    return (
      <EmptyState
        title={t(filter === 'overdue' ? 'personTasks.noOverdue' : 'personTasks.noOpen')}
        action={
          filter === 'overdue' && (
            <Button variant="quiet" onClick={() => onFilter('open')}>
              {t('personTasks.seeOpen')}
            </Button>
          )
        }
      >
        {t(filter === 'overdue' ? 'personTasks.noOverdueHint' : 'personTasks.noOpenHint')}
      </EmptyState>
    );

  return (
    <div className="flex flex-col">
      <p className="m-0 text-xs text-text-2">
        {t(filter === 'overdue' ? 'personTasks.oldestFirst' : 'personTasks.soonestFirst')}
      </p>
      <ul className="m-0 flex list-none flex-col p-0">
        {rows.map((task) => (
          <TaskRow key={task.id} task={task} now={now} />
        ))}
      </ul>
      {hasNextPage && (
        <Button
          variant="outline"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {t('personTasks.more', { n: f.number(count - rows.length) })}
        </Button>
      )}
    </div>
  );
}

function TaskRow({ task, now }: { task: PersonTask; now: number }) {
  const { t } = useTranslation('hr');
  const tasks = useTranslation('tasks').t;
  const f = useFormat();
  const meta = [
    task.about_customer && t('personTasks.aboutCustomer'),
    task.kind === 'request' && t('personTasks.request'),
    task.panel ? t(`personTasks.panel.${task.panel}`) : t('personTasks.noPanel'),
    task.automatic && t('personTasks.automatic'),
  ].filter(Boolean);
  const due = task.timed
    ? t('personTasks.dueAt', { day: f.dateShort(task.due_at), time: f.time(task.due_at) })
    : t('personTasks.dueOn', { day: f.dateShort(task.due_at) });
  return (
    <li className="flex items-start gap-3 border-t border-hair py-3.5 first:border-t-0">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-1.5 text-sm leading-7 font-medium">
          {task.about_customer && <Icon name="user" size={16} className="flex-none text-text-2" />}
          <span className="line-clamp-2 [overflow-wrap:anywhere]">{task.title}</span>
        </span>
        <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-text-2">
          {meta.map((item) => (
            <span key={String(item)}>{item}</span>
          ))}
          {task.days_late > 0 && <span>{due}</span>}
        </span>
      </div>
      <div className="flex flex-none flex-col items-end gap-1.5">
        {task.days_late > 0 ? (
          <span
            className={`text-[13px] font-bold whitespace-nowrap ${task.days_late >= OLD_DAYS ? 'text-danger' : 'text-warn'}`}
          >
            {t('personTasks.daysLate', { n: f.number(task.days_late) })}
          </span>
        ) : (
          <span
            className={`text-xs whitespace-nowrap ${new Date(task.due_at).getTime() < now ? 'font-bold text-warn' : 'text-text-2'}`}
          >
            {due}
          </span>
        )}
        <Chip tone={STATUS_TONE[task.status]} small>
          {tasks(`status.${task.status}`)}
        </Chip>
      </div>
    </li>
  );
}
