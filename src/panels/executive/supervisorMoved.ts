import { replace, type LoaderFunctionArgs } from 'react-router';
import { caseQuery } from '@/features/supervisor/api';
import { managerPath } from '@/features/supervisor/paths';
import { queryClient } from '@/lib/api/queryClient';
import { getRoles } from '@/lib/auth/roles';
import { sessionQuery } from '@/lib/auth/session';
import { idParam } from '@/lib/router/lazyPage';
import { openCaseChat } from '@/lib/supervisor/caseChats';
import { hubAddressFor } from '@/lib/tasks/api';
import { customerWorkspacePath } from './customer/paths';

const HOME = '/executive';

/** The old panel's pages and where the executive panel shows the same. */
const PAGES: Record<string, string> = {
  '': '/executive/customers',
  today: '/executive/customers',
  files: '/executive/customers',
  tickets: '/executive/tickets',
  services: '/executive/services',
  board: '/executive/board',
  reports: '/executive/reports',
  // The manager's pages moved to the executive management tab earlier.
  mail: managerPath('mail'),
  new: managerPath(),
  scopes: managerPath('scopes'),
  'services/report': managerPath('services'),
};

/** A case file's tab and the customer page's tab that shows the same. */
const CASE_TABS: Record<string, string> = {
  '': 'desk',
  documents: 'documents',
  applications: 'desk/applications',
  activity: 'reports',
  tickets: 'desk',
};

/** `/supervisor/files/<case>/<tab>…`: the customer's page (the case's user), or the customer list. */
async function caseFile(id: number, rest: string[], search: string) {
  const user = await queryClient.query({ ...sessionQuery, staleTime: 'static' });
  if (!user || !getRoles(user).includes('executive')) return HOME;
  const file = await queryClient.query(caseQuery(id)).catch(() => null);
  if (!file) return '/executive/customers';
  const [tab = '', ...more] = rest;
  let target = CASE_TABS[tab] ?? 'desk';
  if (tab === 'services' && idParam(more[0]) !== null) target = `desk/${more[0] ?? ''}`;
  // The old address of a conversation: the chat window opens on it over the customer's page.
  if (tab === 'tickets') openCaseChat(id, file.name, more.length > 0 ? more.join('/') : null);
  return `${customerWorkspacePath(file.user, target)}${search}`;
}

/** Where an old `/supervisor/…` address opens now. */
export async function movedTarget(url: URL): Promise<string> {
  const rest = (url.pathname.split('/supervisor')[1] ?? '').replace(/^\/|\/$/g, '');
  const parts = rest ? rest.split('/') : [];
  const [page = '', ...more] = parts;
  if (page === 'files' && more.length > 0) {
    const id = idParam(more[0]);
    return id === null ? '/executive/customers' : caseFile(id, more.slice(1), url.search);
  }
  if (page === 'tasks') return hubAddressFor('executive', url.href);
  if (page === 'manager')
    return `${managerPath()}${more.length ? `/${more.join('/')}` : ''}${url.search}`;
  const target = PAGES[rest];
  return target === undefined ? HOME : `${target}${url.search}`;
}

export async function supervisorMoved({ request }: LoaderFunctionArgs) {
  // Replaced: Back goes past the old address, not into it again.
  return replace(await movedTarget(new URL(request.url)));
}
