import { redirect, type LoaderFunctionArgs } from 'react-router';
import {
  activityQuery,
  applicationsQuery,
  caseNotebook,
  caseQuery,
  documentsQuery,
  serviceQuery,
} from '@/features/supervisor/api';
import { orderQuery } from '@/features/writer/api';
import { queryClient } from '@/lib/api/queryClient';
import { getRoles } from '@/lib/auth/roles';
import { sessionQuery } from '@/lib/auth/session';
import { notebookQuery } from '@/lib/notes/api';
import { idParam, prefetchQueries, type PageQuery } from '@/lib/router/lazyPage';
import {
  customerReportQuery,
  customerTasksQuery,
  financeQuery,
  workspaceInfoQuery,
  workspaceQuery,
  type CustomerWorkspace,
} from './api';
import { customerWorkspacePath } from './paths';
import { canOpenCaseTabs } from './caseTabs';
import { mailWorkspaceQuery, searchWorkspaceQuery } from './serviceToolsApi';

type Page =
  | 'frame'
  | 'desk'
  | 'applications'
  | 'service'
  | 'tasks'
  | 'contract'
  | 'information'
  | 'documents'
  | 'reports';

export type WorkspaceLoader = (page: Page, args: LoaderFunctionArgs) => Promise<Response | null>;

function serviceQueries(workspace: CustomerWorkspace, value: string | undefined): PageQuery[] {
  if (value === 'writing') {
    const id = workspace.writing[0]?.id;
    return id === undefined ? [] : [orderQuery(id)];
  }
  const service = idParam(value);
  if (!workspace.case || service === null || !workspace.service_tabs.includes(service)) return [];
  const kind = workspace.services.find((item) => item.id === service)?.kind;
  const address = { customer: workspace.id, service };
  const queries: PageQuery[] = [serviceQuery(workspace.case.id, service)];
  if (kind === 'search') queries.push(searchWorkspaceQuery(address));
  if (kind === 'correspondence') queries.push(mailWorkspaceQuery(address));
  if (kind === 'admission' || kind === 'correspondence')
    queries.push(applicationsQuery(workspace.case.id));
  return queries;
}

export const loadWorkspacePage: WorkspaceLoader = async (page, { params, request }) => {
  const id = idParam(params.id);
  if (id === null) return null;
  const user = await queryClient.query({ ...sessionQuery, staleTime: 'static' });
  if (!user || !getRoles(user).includes('executive')) return null;

  // A tab change doesn't wait for the network when this customer is already in the cache: the
  // answer we have opens the tab, and a stale one is refreshed behind it (the page reads it too).
  const options = workspaceQuery(id);
  const workspace = await queryClient.query({ ...options, staleTime: 'static' });
  void queryClient.query(options).catch(() => undefined);
  if (!workspace) return null;
  const file = workspace.case;
  if (file) {
    const { queryKey } = caseQuery(file.id);
    if (!queryClient.getQueryData(queryKey)) queryClient.setQueryData(queryKey, file);
  }

  if (page === 'frame') return null;
  if (page === 'desk') {
    const services = workspace.services.filter(({ id }) => workspace.service_tabs.includes(id));
    const owned = services.find(({ owner }) => owner?.id === user.staff?.id);
    const service = owned?.id ?? (workspace.writing.length > 0 ? 'writing' : services[0]?.id);
    // The query goes along (`?from=`: the filtered «قراردادها» the desk was opened from).
    if (service !== undefined)
      return redirect(
        `${customerWorkspacePath(id, `desk/${String(service)}`)}${new URL(request.url).search}`,
      );
    if (file) prefetchQueries([applicationsQuery(file.id)]);
  } else if (page === 'applications') {
    // Every application of the case, the bot, the professors' emails and the application logins.
    if (file) prefetchQueries([applicationsQuery(file.id)]);
    else return redirect(customerWorkspacePath(id, 'desk'));
  } else if (page === 'service') {
    prefetchQueries(serviceQueries(workspace, params.service));
  } else if (page === 'tasks') {
    prefetchQueries([customerTasksQuery(id, 'open', 1)]);
  } else if (file) {
    const requests = {
      contract: [financeQuery(id)],
      information: [workspaceInfoQuery(id)],
      documents: [documentsQuery(file.id)],
      reports: [
        customerReportQuery(id),
        activityQuery(file.id, 1),
        notebookQuery(caseNotebook(file.id)),
      ],
    };
    prefetchQueries(requests[page]);
  } else if (!canOpenCaseTabs(user, workspace)) {
    return redirect(customerWorkspacePath(id, 'desk'));
  }
  return null;
};
