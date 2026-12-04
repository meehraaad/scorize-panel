import { redirect } from 'react-router';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { WRITING_QUEUE } from '@/features/writer/paths';
import { queryClient } from '@/lib/api/queryClient';
import { getRoles } from '@/lib/auth/roles';
import { sessionQuery, useSession } from '@/lib/auth/session';
import { lazyPage, prefetchQueries } from '@/lib/router/lazyPage';
import { hubAddressFor } from '@/lib/tasks/api';
import { reportsPage, servicesPage, todayPage } from './supervisorPages';
import type { PanelDefinition } from '../types';
import { customerWorkspaceRoute } from './customer/routes';
import { managerNavItem, managerRoute } from './manager';
import { writingRoutes } from './writing';

const session = () => queryClient.query({ ...sessionQuery, staleTime: 'static' });
const HIDE_WRITING = new Set(['writing']);
const WRITING_ONLY = new Set([
  'customers',
  'today',
  'services',
  'reports',
  'tickets',
  'manager',
  'board',
]);
const NO_HIDDEN = new Set<string>();
// The supervisor panel's pages read the supervisor API: writers without a supervisor role don't see them.
const SUPERVISOR_PAGES = ['today', 'services', 'reports'];
const HIDE_SUPERVISOR = new Set(SUPERVISOR_PAGES);
const HIDE_WRITING_AND_SUPERVISOR = new Set(['writing', ...SUPERVISOR_PAGES]);

export const executivePanel: PanelDefinition = {
  id: 'executive',
  path: 'executive',
  name: 'panels.executive.name',
  description: 'panels.executive.description',
  // Its own icon: the supervisor panel's is fileCheck, and people in both tell them apart in the switcher.
  icon: 'list',
  tone: 'info',
  navLabel: 'panels.executive.nav.label',
  useHiddenNav: () => {
    const user = useSession();
    const roles = user ? getRoles(user) : [];
    if (!roles.includes('executive')) return WRITING_ONLY;
    const supervisor = roles.includes('supervisor');
    if (roles.includes('writer')) return supervisor ? NO_HIDDEN : HIDE_SUPERVISOR;
    return supervisor ? HIDE_WRITING : HIDE_WRITING_AND_SUPERVISOR;
  },
  navigation: [
    {
      id: 'customers',
      to: 'customers',
      label: 'panels.executive.nav.customers',
      tab: 'panels.executive.nav.customers',
      icon: 'user',
    },
    // The supervisor panel's own pages, moved here as that panel is retired.
    {
      id: 'today',
      to: 'today',
      label: 'panels.supervisor.nav.today',
      tab: 'panels.supervisor.tabs.today',
      icon: 'home',
    },
    ...(ON_SERVER.clientServices
      ? [
          {
            id: 'services',
            to: 'services',
            label: 'panels.supervisor.nav.services',
            icon: 'list',
          } as const,
        ]
      : []),
    {
      id: 'writing',
      to: 'writing',
      label: 'panels.executive.nav.writing',
      tab: 'panels.executive.nav.orders',
      icon: 'pen',
    },
    {
      id: 'tickets',
      to: 'tickets',
      label: 'panels.executive.nav.tickets',
      tab: 'panels.executive.nav.tickets',
      icon: 'chat',
    },
    { id: 'board', to: 'board', label: 'panels.executive.nav.board', icon: 'grid' },
    { id: 'reports', to: 'reports', label: 'panels.supervisor.nav.reports', icon: 'chart' },
    // Executive management: the supervisor manager's pages and the mail servers, by key.
    managerNavItem,
  ],
  routes: [
    {
      index: true,
      loader: async () => {
        const user = await session();
        const roles = user ? getRoles(user) : [];
        if (roles.includes('executive')) return redirect('/executive/customers');
        return roles.includes('writer') ? redirect(WRITING_QUEUE) : null;
      },
    },
    { path: 'work', loader: () => redirect('/executive') },
    {
      path: 'board',
      ...lazyPage(
        () =>
          import('@/features/tasks/TeamBoardPage').then((module) => ({
            default: module.ExecutiveBoard,
          })),
        ['tasks'],
        { skeleton: 'board' },
      ),
    },
    ...writingRoutes,
    // The Writer APIs also serve writers without Executive customer access.
    {
      loader: async () => {
        const user = await session();
        const roles = user ? getRoles(user) : [];
        return roles.includes('writer') && !roles.includes('executive')
          ? redirect(WRITING_QUEUE)
          : null;
      },
      children: [
        {
          path: 'customers',
          ...lazyPage(() => import('./CustomersPage'), ['executive', 'supervisor', 'writer'], {
            skeleton: 'list',
          }),
          loader: async ({ request }) => {
            const [user, { customerListQueries }] = await Promise.all([
              session(),
              import('./customersApi'),
            ]);
            if (user && getRoles(user).includes('executive')) {
              prefetchQueries(customerListQueries(new URL(request.url).searchParams));
            }
            return null;
          },
        },
        customerWorkspaceRoute,
        // The retired supervisor panel's home, monthly report and «my services».
        { path: 'today', ...todayPage },
        { path: 'reports', ...reportsPage },
        { path: 'services', ...servicesPage },
        {
          path: 'tickets',
          ...lazyPage(() => import('./TicketsPage'), ['executive', 'supervisor', 'writer'], {
            skeleton: 'list',
          }),
          loader: async ({ request }) => {
            const [user, { caseInboxQuery, ticketDepartment, writingInboxQuery }] =
              await Promise.all([session(), import('./tickets')]);
            const roles = user ? getRoles(user) : [];
            if (roles.includes('executive')) {
              const department = ticketDepartment(roles, new URL(request.url).searchParams);
              prefetchQueries([
                department === 'writing'
                  ? writingInboxQuery('waiting', 1)
                  : caseInboxQuery('waiting', 1),
              ]);
            }
            return null;
          },
        },
        // Its tasks are on the shared page now: old links and bookmarks open them there.
        {
          path: 'tasks',
          loader: ({ request }) => redirect(hubAddressFor('executive', request.url)),
        },
        managerRoute,
      ],
    },
  ],
};
