import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useLocation, useMatch, useParams } from 'react-router';
import { BackLink } from '@/components/ui/BackLink';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Icon } from '@/components/ui/Icon';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageStack } from '@/components/ui/PageColumns';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { BotProblems } from '@/features/supervisor/components/BotProblems';
import { CaseHero } from '@/features/supervisor/components/CaseHero';
import { CaseIdContext } from '@/features/supervisor/useCaseId';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { idParam } from '@/lib/router/lazyPage';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { workspaceKey, workspaceQuery, type CustomerWorkspace } from './api';
import { CASE_TABS, canOpenCaseTabs } from './caseTabs';
import { customerWorkspacePath } from './paths';
import { TaskCompleteButton } from './TaskCompleteButton';
import './workspace.css';

/**
 * The manager's filtered «قراردادها» this page was opened from (`?from=`, then kept in the tabs'
 * history state), to go back to it. Only an address of that section, never another site.
 */
function fromContracts(from: unknown): string | null {
  return typeof from === 'string' && /^\/executive\/manager(?:[/?]|$)/.test(from) ? from : null;
}

const PRIMARY_TABS = ['desk', 'tasks'] as const;

export default function CustomerWorkspaceLayout() {
  const id = idParam(useParams().id);
  return id === null ? <WorkspaceMissing /> : <LoadedWorkspace id={id} key={id} />;
}

function LoadedWorkspace({ id }: { id: number }) {
  const { data } = useSuspenseQuery(workspaceQuery(id));
  return data ? <WorkspaceFrame workspace={data} /> : <WorkspaceMissing />;
}

function WorkspaceMissing() {
  const { t } = useTranslation('executive');
  return (
    <EmptyState
      variant="card"
      title={t('workspace.missing')}
      action={
        <Link to="/executive/customers" className={buttonClass('outline')}>
          {t('customers.list')}
        </Link>
      }
    >
      {t('workspace.unavailable')}
    </EmptyState>
  );
}

function WorkspaceFrame({ workspace }: { workspace: CustomerWorkspace }) {
  const { t } = useTranslation('executive');
  const f = useFormat();
  const user = useUser();
  const queryClient = useQueryClient();
  const { id, name, case: file, next_task: next } = workspace;
  const tab = useMatch(customerWorkspacePath(id, ':tab'))?.params.tab;
  const caseTab = CASE_TABS.find((item) => item === tab);
  const showCaseTabs = canOpenCaseTabs(user, workspace);
  const location = useLocation();
  const from = fromContracts(
    new URLSearchParams(location.search).get('from') ??
      (location.state as { from?: unknown } | null)?.from,
  );
  useDocumentTitle(name);

  return (
    <CaseIdContext value={file?.id ?? null}>
      <PageStack>
        {from ? (
          <BackLink to={from}>{t('customers.backToContracts')}</BackLink>
        ) : (
          <BackLink to="/executive/customers">{t('customers.list')}</BackLink>
        )}
        <CaseHero
          data={file}
          name={name}
          appearance="executive"
          callLabel={t('workspace.call')}
          onFace={(face) =>
            queryClient.setQueryData<CustomerWorkspace | null>(workspaceKey(id), (data) =>
              data?.case ? { ...data, case: { ...data.case, face } } : data,
            )
          }
        >
          {next && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl p-3 text-on-hero bg-luxe">
              <span className="text-on-luxe-gold flex size-11 items-center justify-center rounded-xl bg-luxe-gold">
                <Icon name="clock" size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-label text-on-hero-2">
                  {t('workspace.nextDue', { when: f.dateTime(next.due_at) })}
                </div>
                <div className="font-semibold wrap-anywhere">{next.text}</div>
              </div>
              <TaskCompleteButton workspace={workspace} task={next} onHero />
              <Link to={customerWorkspacePath(id, 'tasks')} className={buttonClass('onLuxe')}>
                {t('workspace.myTasks', { n: f.number(workspace.open_tasks) })}
              </Link>
            </div>
          )}
        </CaseHero>
        {file && <BotProblems caseId={file.id} problems={file.bot.problems} />}
        <nav className="customer-workspace-tabs" aria-label={t('workspace.navigation')}>
          {(showCaseTabs ? [...PRIMARY_TABS, ...CASE_TABS] : PRIMARY_TABS).map((tab) => {
            const count =
              tab === 'tasks'
                ? workspace.open_tasks
                : tab === 'documents'
                  ? file?.documents_waiting
                  : undefined;
            const path = customerWorkspacePath(id, tab);
            return (
              <NavLink
                key={tab}
                end={tab !== 'desk'}
                to={path}
                state={from ? { from } : undefined}
                className="customer-workspace-tab"
              >
                {t(`workspace.tab.${tab}`)}
                {!!count && <span className="text-label text-text-2">{f.number(count)}</span>}
              </NavLink>
            );
          })}
        </nav>
        <Suspense fallback={<PageSkeleton kind="tab" />}>
          {!file && showCaseTabs && caseTab ? (
            <EmptyState variant="card">{t(`workspace.empty.${caseTab}`)}</EmptyState>
          ) : (
            <Outlet context={workspace} />
          )}
        </Suspense>
      </PageStack>
    </CaseIdContext>
  );
}
