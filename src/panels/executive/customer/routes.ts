import { redirect, type LoaderFunctionArgs, type RouteObject } from 'react-router';
import { idParam, lazyPage } from '@/lib/router/lazyPage';
import type { WorkspaceLoader } from './loaders';
import { customerWorkspacePath } from './paths';

const load = (page: Parameters<WorkspaceLoader>[0]) => async (args: LoaderFunctionArgs) =>
  (await import('./loaders')).loadWorkspacePage(page, args);

export const customerWorkspaceRoute: RouteObject = {
  path: 'customers/:id',
  ...lazyPage(() => import('./CustomerWorkspaceLayout'), ['executive', 'supervisor', 'writer'], {
    skeleton: 'detail',
  }),
  loader: load('frame'),
  children: [
    {
      index: true,
      loader: ({ params }) => {
        const id = idParam(params.id);
        return id === null ? null : redirect(customerWorkspacePath(id, 'desk'));
      },
    },
    {
      path: 'desk',
      ...lazyPage(() => import('./CustomerWorkDesk')),
      children: [
        {
          index: true,
          ...lazyPage(() => import('@/features/supervisor/CaseApplicationsPage')),
          loader: load('desk'),
        },
        {
          // «همه‌ی اپلای‌ها و ایمیل‌ها» of an admission tab (the old case file's applications tab).
          path: 'applications',
          ...lazyPage(() => import('@/features/supervisor/CaseApplicationsPage')),
          loader: load('applications'),
        },
        {
          path: ':service',
          ...lazyPage(() => import('./DeskServicePage')),
          loader: load('service'),
        },
      ],
    },
    {
      path: 'tasks',
      ...lazyPage(() => import('./CustomerTasksPage'), ['sales']),
      loader: load('tasks'),
    },
    {
      // The summary tab is gone; old links open the work desk.
      path: 'summary',
      loader: ({ params }) => {
        const id = idParam(params.id);
        return id === null ? null : redirect(customerWorkspacePath(id, 'desk'));
      },
    },
    {
      path: 'contract',
      ...lazyPage(() => import('./CustomerContractPage')),
      loader: load('contract'),
    },
    {
      path: 'information',
      ...lazyPage(() => import('./CustomerInformationPage'), ['sales']),
      loader: load('information'),
    },
    {
      path: 'documents',
      ...lazyPage(() => import('./CustomerDocumentsPage')),
      loader: load('documents'),
    },
    {
      path: 'reports',
      ...lazyPage(() => import('./CustomerReportsPage'), ['notes']),
      loader: load('reports'),
    },
  ],
};
