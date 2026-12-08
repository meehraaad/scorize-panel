import { redirect, replace, type RouteObject } from 'react-router';
import {
  botRulesQuery,
  FIRST_MAILBOXES,
  gmailStatusQuery,
  MAIL_PERMISSION,
  mailboxesQuery,
  serversQuery,
} from '@/features/mail/api';
import {
  ASSIGN_PERMISSION,
  casesQuery,
  contractsFilterOf,
  contractsQuery,
  firstCasesQuery,
  handoffsQuery,
  managerTeamQuery,
  scopesQuery,
  serviceKindsQuery,
  servicesReportPeriodOf,
  servicesReportQuery,
} from '@/features/supervisor/api';
import { managerPath } from '@/features/supervisor/paths';
import { queryClient } from '@/lib/api/queryClient';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { hasPermission } from '@/lib/auth/roles';
import { sessionQuery } from '@/lib/auth/session';
import { keepOnSearchChange, lazyPage, prefetchQueries } from '@/lib/router/lazyPage';
import type { NavItem } from '../types';

const EXECUTIVE_HOME = '/executive';

/** The keys that open the tab: each opens its own sub-tabs (ManagerLayout). */
export const MANAGER_PERMISSIONS = ON_SERVER.mailServers
  ? [ASSIGN_PERMISSION, MAIL_PERMISSION]
  : [ASSIGN_PERMISSION];

export const managerNavItem: NavItem = {
  id: 'manager',
  to: 'manager',
  label: 'panels.executive.nav.manager',
  icon: 'settings',
  permission: MANAGER_PERMISSIONS,
};

const session = () => queryClient.query({ ...sessionQuery, staleTime: 'static' });
const canMail = (user: Awaited<ReturnType<typeof session>>) =>
  Boolean(ON_SERVER.mailServers && user && hasPermission(user, MAIL_PERMISSION));

/** The supervisor manager's pages: without that key, the mail page (or the panel's home). */
async function assignersOnly() {
  const user = await session();
  if (user && hasPermission(user, ASSIGN_PERMISSION)) return null;
  return redirect(canMail(user) ? managerPath('mail') : EXECUTIVE_HOME);
}

/**
 * The old «پرونده‌های تیم» address: «قراردادها» with its person (`?supervisor=<id>|none`), or no
 * filter. Replaced, so Back doesn't land on it again.
 */
function casesMoved({ request }: { request: Request }) {
  const supervisor = new URL(request.url).searchParams.get('supervisor');
  const keep = supervisor === 'none' || /^[1-9]\d*$/.test(supervisor ?? '');
  return replace(`${managerPath()}${keep ? `?supervisor=${supervisor ?? ''}` : ''}`);
}

/** The old «انتقال پرونده‌ها» address: «تیم», with its person's move open. Replaced, as above. */
function moveMoved({ request }: { request: Request }) {
  const person = new URL(request.url).searchParams.get('person') ?? '';
  return replace(`${managerPath('team')}${/^[1-9]\d*$/.test(person) ? `?person=${person}` : ''}`);
}

/** The mail page, for `mail_server.manage_mailboxes` once Django serves it. */
async function mailManagersOnly() {
  const user = await session();
  if (canMail(user)) return null;
  return redirect(user && hasPermission(user, ASSIGN_PERMISSION) ? managerPath() : EXECUTIVE_HOME);
}

/** The manager's pages about services wait for Django's client services. */
function managerServicesOn() {
  return Promise.resolve(ON_SERVER.clientServices ? null : redirect(managerPath()));
}

/**
 * The executive panel's management tab (/executive/manager): the supervisor manager's section and
 * the mail servers, moved here from the supervisor panel (whose old addresses redirect here).
 */
export const managerRoute: RouteObject = {
  path: 'manager',
  ...lazyPage(() => import('@/features/supervisor/manager/ManagerLayout'), ['supervisor']),
  children: [
    {
      loader: assignersOnly,
      children: [
        // Every contract: new ones to start, services waiting for an owner, the rest
        // (before Django serves it: new cases waiting for a supervisor and unowned services).
        ON_SERVER.contractsPage
          ? {
              index: true,
              shouldRevalidate: keepOnSearchChange,
              ...lazyPage(() => import('@/features/supervisor/contracts/ContractsPage'), [], {
                data: ({ request }) => [
                  contractsQuery(contractsFilterOf(new URL(request.url).searchParams)),
                ],
                skeleton: 'list',
              }),
            }
          : {
              index: true,
              ...lazyPage(() => import('@/features/supervisor/HandoffsPage'), [], {
                data: () => [handoffsQuery],
                skeleton: 'list',
              }),
            },
        // The whole team's report: today's overview, or one period against another (`?view=compare`).
        {
          path: 'report',
          shouldRevalidate: keepOnSearchChange,
          ...lazyPage(() => import('@/features/supervisor/manager/TeamReportPage'), [], {
            skeleton: 'list',
          }),
          // Its query comes with its own small chunk, so the panel's first load doesn't carry it.
          loader: async ({ request }) => {
            const { teamReportFilterOf, teamReportQuery } =
              await import('@/features/supervisor/api/teamReport');
            prefetchQueries([
              teamReportQuery(teamReportFilterOf(new URL(request.url).searchParams)),
            ]);
            return null;
          },
        },
        // «پرونده‌های تیم» is «قراردادها» `?supervisor=` now (the old address keeps its person);
        // the old page only while «قراردادها» is off.
        ON_SERVER.contractsPage
          ? { path: 'cases', loader: casesMoved }
          : {
              path: 'cases',
              ...lazyPage(() => import('@/features/supervisor/manager/TeamCasesPage'), [], {
                data: ({ request }) => [
                  casesQuery(firstCasesQuery(new URL(request.url).searchParams, true)),
                  managerTeamQuery,
                ],
                skeleton: 'list',
              }),
            },
        // Each person's load against their capacity, and moving their work («انتقال کار», `?person=`).
        {
          path: 'team',
          shouldRevalidate: keepOnSearchChange,
          ...lazyPage(() => import('@/features/supervisor/manager/TeamPage'), [], {
            data: () => [managerTeamQuery],
            skeleton: 'list',
          }),
        },
        // The old «انتقال پرونده‌ها» page is «تیم» now; its person opens the move there.
        { path: 'move', loader: moveMoved },
        // How the services are answered, per team and owner (ServiceStatus.dc.html).
        {
          path: 'services',
          // `?period=` and `?team=`: the page's own query follows them.
          shouldRevalidate: keepOnSearchChange,
          ...lazyPage(() => import('@/features/supervisor/ServicesReportPage'), [], {
            guard: managerServicesOn,
            data: ({ request }) => [
              servicesReportQuery(servicesReportPeriodOf(new URL(request.url).searchParams)),
            ],
            skeleton: 'list',
          }),
        },
        // Supervisors' scopes and where they differ from today's rule (SVC5).
        {
          path: 'scopes',
          ...lazyPage(() => import('@/features/supervisor/ScopesPage'), [], {
            guard: managerServicesOn,
            data: () => [scopesQuery],
            skeleton: 'list',
          }),
        },
        // The services: name, team, country rule, stages; new simple ones.
        {
          path: 'kinds',
          // `?kind=` picks the service in the list without fetching again.
          shouldRevalidate: keepOnSearchChange,
          ...lazyPage(() => import('@/features/supervisor/manager/KindsPage'), [], {
            guard: managerServicesOn,
            data: () => [serviceKindsQuery],
            skeleton: 'list',
          }),
        },
      ],
    },
    // Our mail servers and the applicants' mailboxes.
    {
      path: 'mail',
      ...lazyPage(() => import('@/features/mail/MailPage'), ['mail'], {
        guard: mailManagersOnly,
        data: () => [
          serversQuery,
          gmailStatusQuery,
          botRulesQuery,
          mailboxesQuery(FIRST_MAILBOXES),
        ],
        skeleton: 'list',
      }),
    },
  ],
};
