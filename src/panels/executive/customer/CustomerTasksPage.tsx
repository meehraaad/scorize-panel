import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useOutletContext } from 'react-router';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { Pager } from '@/components/ui/Pager';
import { SectionCard } from '@/components/ui/SectionCard';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { TaskById } from '@/features/tasks/components/TaskById';
import { TASK_CONTEXTS } from '@/panels/taskContexts';
import { TaskList } from '@/features/sales/components/CustomerTasks';
import { NewTaskDialog } from '@/features/supervisor/components/NewTaskDialog';
import { pagesOf } from '@/lib/api/page';
import { useFormat } from '@/lib/i18n/useFormat';
import {
  customerTasksQuery,
  useRefreshCustomerWorkspace,
  type CustomerWorkspace,
  type TaskState,
} from './api';
import { TaskCompleteButton } from './TaskCompleteButton';

export default function CustomerTasksPage() {
  const { t } = useTranslation('executive');
  const { t: ts } = useTranslation('sales');
  const f = useFormat();
  const workspace = useOutletContext<CustomerWorkspace>();
  const [state, setState] = useState<TaskState>('open');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [opened, setOpened] = useState<number | null>(null);
  const refresh = useRefreshCustomerWorkspace(workspace.id, workspace.case?.id);
  const { data, isPlaceholderData, error } = useQuery(
    customerTasksQuery(workspace.id, state, page),
  );
  if (error && !data) throw error;
  const first = workspace.name.split(' ')[0] ?? workspace.name;
  return (
    <PageStack>
      <SectionCard
        id="customer-tasks"
        title={ts('customer.tasks.title', { name: first })}
        badge={
          data && data.open > 0 ? (
            <span className="text-base font-medium text-text-2">{f.number(data.open)}</span>
          ) : undefined
        }
        end={
          <span className="flex items-center gap-1">
            <Link
              to="/executive/tasks"
              className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-text-2 hover:text-text"
            >
              {ts('customer.tasks.all')}
            </Link>
            {workspace.case && (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setCreating(true)}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-tint px-4 text-[13px] font-semibold text-primary-text"
              >
                <Icon name="plus" size={15} />
                {ts('customer.tasks.add')}
              </button>
            )}
          </span>
        }
      >
        <div className="px-5 pb-3">
          <FilterTabs<TaskState>
            label={t('workspace.tab.tasks')}
            value={state}
            options={[
              {
                value: 'open',
                label: t('workspace.openTasks'),
                ...(data && { count: f.number(data.open) }),
              },
              {
                value: 'completed',
                label: t('workspace.completedTasks'),
                ...(data && { count: f.number(data.completed) }),
              },
            ]}
            onChange={(next) => {
              setState(next);
              setPage(1);
            }}
          />
        </div>
        {!data || isPlaceholderData ? (
          <SkeletonRows rows={4} />
        ) : (
          <TaskList
            tasks={data.results}
            onOpen={(task) => setOpened(task.id)}
            action={(task) => <TaskCompleteButton workspace={workspace} task={task} />}
          />
        )}
        {data && pagesOf(data) > 1 && (
          <Pager page={page} pages={pagesOf(data)} onPage={setPage} pending={isPlaceholderData} />
        )}
      </SectionCard>
      {opened !== null && (
        <TaskById
          id={opened}
          config={TASK_CONTEXTS.executive}
          onClose={() => {
            setOpened(null);
            refresh();
          }}
        />
      )}
      {workspace.case && creating && (
        <NewTaskDialog
          caseId={workspace.case.id}
          panel="executive"
          user={workspace.id}
          name={workspace.name}
          open
          onClose={() => {
            setCreating(false);
            refresh();
          }}
        />
      )}
    </PageStack>
  );
}
