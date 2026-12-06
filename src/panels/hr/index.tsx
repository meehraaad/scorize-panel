import { redirect } from 'react-router';
import {
  STAFF_ACCESS_PERMISSION,
  groupsQuery,
  historyQuery as accessHistoryQuery,
  keysQuery,
  peopleFilterOf,
  peopleQuery,
  sectionsQuery,
} from '@/features/access/api';
import {
  ATTENDANCE_PERMISSION,
  dailyQuery,
  devicesQuery,
  enrollmentsQuery,
  monthRange,
  peopleQuery as attendancePeopleQuery,
  scheduleQuery,
  summaryQuery,
  todayValue,
} from '@/features/attendance/api';
import {
  HR_OR_PAY_PERMISSIONS,
  HR_PERMISSION,
  OFFICE_HOURS_PERMISSIONS,
  PAY_PERMISSION,
  calendarQuery,
  fileQuery,
  movesQuery,
  optionsQuery,
  staffQuery,
} from '@/features/hr/api';
import {
  catalogQuery,
  kpisQuery,
  payMonth,
  paySettingsQuery,
  payrollQuery,
  plansQuery,
  resultsQuery,
  rulesQuery,
  writerRatesQuery,
} from '@/features/hr/pay/api';
import { pulseQuery, staffOverviewQuery } from '@/features/hr/profileApi';
import { hrPath, movesPath } from '@/features/hr/paths';
import { teamQuery, teamsQuery } from '@/features/hr/teams/api';
import { queryClient } from '@/lib/api/queryClient';
import { OFFICE_HOURS_PERMISSION, hasAnyPermission, hasPermission } from '@/lib/auth/roles';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { sessionQuery, START_PATH } from '@/lib/auth/session';
import { weekOf, weekStart } from '@/lib/calendar';
import i18n from '@/lib/i18n';
import { calendarKind } from '@/lib/i18n/useCalendar';
import { idParam, lazyPage } from '@/lib/router/lazyPage';
import { officeHoursQuery } from '@/lib/sales/phoneCalls';
import { hubAddressFor } from '@/lib/tasks/api';
import type { PanelDefinition } from '../types';

const SETTINGS_PERMISSIONS = [
  ...OFFICE_HOURS_PERMISSIONS,
  STAFF_ACCESS_PERMISSION,
  PAY_PERMISSION,
] as const;

/**
 * The pages check the key too: the role only decides what the menu shows. Someone without this
 * page's key goes to the first part of the panel they may open: unified staff (HR or Pay), else
 * attendance, else settings.
 */
const holders = (permission: string | readonly string[]) => async () => {
  const me = await queryClient.query({ ...sessionQuery, staleTime: 'static' });
  if (!me) return redirect(START_PATH);
  if (hasAnyPermission(me, permission)) return null;
  if (
    permission !== HR_OR_PAY_PERMISSIONS &&
    permission !== HR_PERMISSION &&
    permission !== PAY_PERMISSION &&
    hasAnyPermission(me, HR_OR_PAY_PERMISSIONS)
  )
    return redirect('/hr/staff');
  if (permission !== ATTENDANCE_PERMISSION && hasPermission(me, ATTENDANCE_PERMISSION))
    return redirect('/hr/attendance');
  if (
    ON_SERVER.officeHours &&
    permission !== OFFICE_HOURS_PERMISSIONS &&
    hasPermission(me, OFFICE_HOURS_PERMISSION)
  )
    return redirect('/hr/settings/phone-hours');
  if (permission !== SETTINGS_PERMISSIONS && hasAnyPermission(me, SETTINGS_PERMISSIONS))
    return redirect('/hr/settings');
  return redirect(START_PATH);
};
const hrOnly = holders(HR_PERMISSION);
const hrOrPay = holders(HR_OR_PAY_PERMISSIONS);
const payOnly = holders(PAY_PERMISSION);
const attendanceOnly = holders(ATTENDANCE_PERMISSION);
const accessOnly = holders(STAFF_ACCESS_PERMISSION);
const phoneHoursOnly = holders(OFFICE_HOURS_PERMISSIONS);
const settingsOnly = holders(SETTINGS_PERMISSIONS);

/** `/hr` opens on unified staff for HR/Pay, else attendance, else settings. */
const firstHrPage = async () => {
  const me = await queryClient.query({ ...sessionQuery, staleTime: 'static' });
  if (!me) return redirect(START_PATH);
  if (hasAnyPermission(me, HR_OR_PAY_PERMISSIONS)) return redirect(hrPath('staff'));
  if (hasPermission(me, ATTENDANCE_PERMISSION)) return redirect(hrPath('attendance'));
  if (hasAnyPermission(me, SETTINGS_PERMISSIONS)) return redirect(hrPath('settings'));
  return redirect(START_PATH);
};

/** «تنظیمات» opens on phone hours, else access, else score plans — whichever the user may open. */
const firstSetting = async () => {
  const me = await queryClient.query({ ...sessionQuery, staleTime: 'static' });
  if (!me) return redirect(START_PATH);
  if (ON_SERVER.officeHours && hasAnyPermission(me, OFFICE_HOURS_PERMISSIONS))
    return redirect(hrPath('settings/phone-hours'));
  if (hasPermission(me, STAFF_ACCESS_PERMISSION)) return redirect(hrPath('settings/access'));
  return redirect(hrPath('settings/plans'));
};

/**
 * Human resources panel: unified staff directory + payroll workflow (`/hr/staff`), calendar, board,
 * attendance, and settings (phone hours, staff access, score plans, pay rules, writer rates, pay
 * settings). Django: `api/hr/v1/`, `api/attendance/v1/`. Every page is its own lazy chunk.
 */
export const hrPanel: PanelDefinition = {
  id: 'hr',
  path: 'hr',
  name: 'panels.hr.name',
  description: 'panels.hr.description',
  icon: 'users',
  tone: 'info',
  navLabel: 'panels.hr.nav.label',
  navigation: [
    {
      id: 'staff',
      permission: HR_OR_PAY_PERMISSIONS,
      to: 'staff',
      label: 'panels.hr.nav.staff',
      tab: 'panels.hr.tabs.staff',
      icon: 'user',
    },
    {
      id: 'calendar',
      permission: HR_PERMISSION,
      to: 'calendar',
      label: 'panels.hr.nav.calendar',
      tab: 'panels.hr.tabs.calendar',
      icon: 'calendar',
    },
    {
      id: 'board',
      permission: HR_PERMISSION,
      to: 'board',
      label: 'panels.hr.nav.board',
      icon: 'grid',
    },
    {
      id: 'attendance',
      to: 'attendance',
      label: 'panels.hr.nav.attendance',
      icon: 'clock',
      permission: ATTENDANCE_PERMISSION,
    },
    // «تنظیمات»: phone hours, staff access, and KPI/Pay setup (plans, rules, writers, pay settings).
    {
      id: 'settings',
      to: 'settings',
      label: 'panels.hr.nav.settings',
      icon: 'settings',
      permission: SETTINGS_PERMISSIONS,
    },
  ],
  // Each route lists what its page shows first (docs/performance.md, "Page data").
  routes: [
    // Today and Pay are unified into `/hr/staff`.
    { index: true, loader: firstHrPage },
    // Its tasks are on the shared page now: old links and bookmarks open them there.
    { path: 'tasks', loader: ({ request }) => redirect(hubAddressFor('hr', request.url)) },
    {
      path: 'calendar',
      // `tasks`: a click on a day opens the new-task composer.
      ...lazyPage(() => import('@/features/hr/CalendarPage'), ['hr', 'tasks'], {
        guard: hrOnly,
        data: () => [calendarQuery(weekOf(new Date(), weekStart(calendarKind(i18n.language))))],
        skeleton: 'board',
      }),
    },
    {
      path: 'board',
      ...lazyPage(
        () =>
          import('@/features/tasks/TeamBoardPage').then((module) => ({ default: module.HrBoard })),
        ['tasks', 'hr'],
        { guard: hrOnly, skeleton: 'board' },
      ),
    },
    {
      path: 'staff',
      ...lazyPage(() => import('@/features/hr/StaffPage'), ['hr'], {
        guard: hrOrPay,
        data: ({ request }) => {
          const view = new URL(request.url).searchParams.get('view');
          const me = queryClient.getQueryData(sessionQuery.queryKey);
          const canPay = !!me && hasPermission(me, PAY_PERMISSION);
          const last = payMonth(-1);
          return [
            staffQuery(),
            pulseQuery(),
            canPay && resultsQuery(last),
            canPay && payrollQuery(last),
            view === 'teams' && teamsQuery,
            view === 'moves' && movesQuery,
          ];
        },
        skeleton: 'list',
      }),
    },
    {
      // One team: its people's tasks (canvas "وضعیت تیم‌ها").
      path: 'staff/teams/:team',
      ...lazyPage(() => import('@/features/hr/teams/TeamPage'), ['hr'], {
        guard: hrOnly,
        data: ({ params }) => [teamQuery(params.team ?? '')],
        skeleton: 'detail',
      }),
    },
    {
      path: 'staff/:id',
      ...lazyPage(() => import('@/features/hr/PersonPage'), ['hr'], {
        guard: hrOrPay,
        data: ({ params }) => {
          const id = idParam(params.id);
          return id !== null ? [fileQuery(id), staffOverviewQuery(id)] : [];
        },
        skeleton: 'detail',
      }),
    },
    // Joinings and leavings are a tab of the staff page now: old links open it there.
    { path: 'moves', loader: () => redirect(movesPath) },
    // Attendance (once its own panel, whose addresses redirect here): the day, the month per
    // person and the settings, each a sub-tab.
    {
      path: 'attendance',
      ...lazyPage(() => import('@/features/attendance/AttendanceLayout'), ['attendance'], {
        guard: attendanceOnly,
      }),
      children: [
        {
          index: true,
          ...lazyPage(() => import('@/features/attendance/DailyPage'), [], {
            data: () => {
              const today = todayValue();
              return [dailyQuery({ from: today, to: today })];
            },
            skeleton: 'list',
          }),
        },
        {
          path: 'month',
          ...lazyPage(() => import('@/features/attendance/MonthlyPage'), [], {
            data: () => [summaryQuery(monthRange(calendarKind(i18n.language)))],
            skeleton: 'list',
          }),
        },
        {
          path: 'settings',
          ...lazyPage(() => import('@/features/attendance/SettingsPage'), [], {
            data: () => [scheduleQuery, enrollmentsQuery, attendancePeopleQuery, devicesQuery],
            skeleton: 'list',
          }),
        },
      ],
    },
    // Retired `/hr/pay/*` addresses redirect cleanly to `/hr/staff` or `/hr/settings/*`.
    { path: 'pay', loader: () => redirect(hrPath('staff')) },
    { path: 'pay/payroll', loader: () => redirect(hrPath('staff')) },
    { path: 'pay/plans', loader: () => redirect(hrPath('settings/plans')) },
    {
      path: 'pay/plans/:key',
      loader: ({ params }) =>
        redirect(hrPath(`settings/plans/${encodeURIComponent(params.key ?? '')}`)),
    },
    { path: 'pay/rules', loader: () => redirect(hrPath('settings/rules')) },
    { path: 'pay/writers', loader: () => redirect(hrPath('settings/writers')) },
    { path: 'pay/settings', loader: () => redirect(hrPath('settings/pay')) },
    { path: 'pay/results', loader: () => redirect(hrPath('settings/results')) },
    { path: 'pay/kpis', loader: () => redirect(hrPath('settings/kpis')) },
    // «تنظیمات»: phone hours, staff access, and KPI/Pay setup.
    {
      path: 'settings',
      ...lazyPage(() => import('@/features/hr/SettingsLayout'), ['hr'], { guard: settingsOnly }),
      children: [
        { index: true, loader: firstSetting },
        ...(ON_SERVER.officeHours
          ? [
              {
                path: 'phone-hours',
                ...lazyPage(() => import('@/features/sales/manager/OfficeHoursPage'), ['sales'], {
                  guard: phoneHoursOnly,
                  data: () => [officeHoursQuery],
                  skeleton: 'form',
                }),
              },
            ]
          : []),
        // Access (management > access's pages): HR gives staff keys and groups within limits; the API
        // keeps superusers, one's own access and protected keys out of reach.
        {
          path: 'access',
          ...lazyPage(() => import('@/features/access/AccessLayout'), ['access'], {
            guard: accessOnly,
          }),
          children: [
            {
              index: true,
              ...lazyPage(() => import('@/features/access/PeoplePage'), [], {
                data: ({ request }) => [
                  peopleQuery(peopleFilterOf(new URL(request.url).searchParams)),
                  sectionsQuery,
                ],
                skeleton: 'list',
              }),
            },
            {
              path: 'groups',
              ...lazyPage(() => import('@/features/access/GroupsPage'), [], {
                data: () => [groupsQuery, keysQuery()],
                skeleton: 'list',
              }),
            },
            {
              path: 'keys',
              ...lazyPage(() => import('@/features/access/KeysPage'), [], {
                data: () => [keysQuery(), groupsQuery],
                skeleton: 'list',
              }),
            },
            {
              path: 'history',
              ...lazyPage(() => import('@/features/access/HistoryPage'), [], {
                data: () => [accessHistoryQuery(1), keysQuery()],
                skeleton: 'list',
              }),
            },
          ],
        },
        // KPI & Payroll setup (gated by `manage_pay`).
        {
          path: 'plans',
          ...lazyPage(() => import('@/features/hr/pay/PlansPage'), ['hr'], {
            guard: payOnly,
            data: () => [plansQuery, optionsQuery],
            skeleton: 'list',
          }),
        },
        {
          path: 'plans/:key',
          ...lazyPage(() => import('@/features/hr/pay/PlanPage'), ['hr'], {
            guard: payOnly,
            data: () => [plansQuery, catalogQuery, optionsQuery],
            skeleton: 'detail',
          }),
        },
        {
          path: 'rules',
          ...lazyPage(() => import('@/features/hr/pay/RulesPage'), ['hr'], {
            guard: payOnly,
            data: () => [rulesQuery, kpisQuery, optionsQuery, catalogQuery],
            skeleton: 'list',
          }),
        },
        {
          path: 'writers',
          ...lazyPage(() => import('@/features/hr/pay/WritersPage'), ['hr'], {
            guard: payOnly,
            data: () => [writerRatesQuery],
            skeleton: 'list',
          }),
        },
        {
          path: 'pay',
          ...lazyPage(() => import('@/features/hr/pay/PaySettingsPage'), ['hr'], {
            guard: payOnly,
            data: () => [paySettingsQuery],
            skeleton: 'form',
          }),
        },
        {
          path: 'results',
          ...lazyPage(() => import('@/features/hr/pay/ResultsPage'), ['hr'], {
            guard: payOnly,
            data: () => [resultsQuery(payMonth())],
            skeleton: 'list',
          }),
        },
        {
          path: 'kpis',
          ...lazyPage(() => import('@/features/hr/pay/KpisPage'), ['hr'], {
            guard: payOnly,
            data: () => [kpisQuery, optionsQuery, catalogQuery],
            skeleton: 'list',
          }),
        },
      ],
    },
    { path: 'phone-hours', loader: () => redirect(hrPath('settings/phone-hours')) },
    {
      path: 'access/*',
      loader: ({ params }) =>
        redirect(hrPath(['settings/access', params['*']].filter(Boolean).join('/'))),
    },
  ],
};
