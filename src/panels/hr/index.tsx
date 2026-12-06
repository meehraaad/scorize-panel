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
  HR_PERMISSION,
  OFFICE_HOURS_PERMISSIONS,
  PAY_PERMISSION,
  calendarQuery,
  fileQuery,
  movesQuery,
  optionsQuery,
  staffQuery,
  todayQuery,
} from '@/features/hr/api';
import {
  catalogQuery,
  kpisQuery,
  payMonth,
  payrollQuery,
  plansQuery,
  resultsQuery,
  rulesQuery,
  writerRatesQuery,
} from '@/features/hr/pay/api';
import { hrPath, movesPath, payListPath } from '@/features/hr/paths';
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

/**
 * The pages check the key too: the role only decides what the menu shows. Someone without this
 * page's key goes to the first part of the panel they may open: HR's day, else attendance, else
 * the phone hours (the attendance key or the hours key alone opens the panel for its section only).
 */
const holders = (permission: string | readonly string[]) => async () => {
  const me = await queryClient.query({ ...sessionQuery, staleTime: 'static' });
  if (!me) return redirect(START_PATH);
  if (hasAnyPermission(me, permission)) return null;
  if (permission !== HR_PERMISSION && hasPermission(me, HR_PERMISSION)) return redirect('/hr');
  if (hasPermission(me, PAY_PERMISSION) && !hasAnyPermission(me, permission))
    return redirect(payListPath);
  if (permission !== ATTENDANCE_PERMISSION && hasPermission(me, ATTENDANCE_PERMISSION))
    return redirect('/hr/attendance');
  if (
    ON_SERVER.officeHours &&
    permission !== OFFICE_HOURS_PERMISSIONS &&
    hasPermission(me, OFFICE_HOURS_PERMISSION)
  )
    return redirect('/hr/settings/phone-hours');
  return redirect(START_PATH);
};
const hrOnly = holders(HR_PERMISSION);
const payOnly = holders(PAY_PERMISSION);
const STAFF_PERMISSIONS = [HR_PERMISSION, PAY_PERMISSION] as const;
const staffOrPay = holders(STAFF_PERMISSIONS);
/** The month the staff list's pay columns open on: last month, the one to pay. */
const payPage = () => [resultsQuery(payMonth(-1)), payrollQuery(payMonth(-1))];
const attendanceOnly = holders(ATTENDANCE_PERMISSION);
const accessOnly = holders(STAFF_ACCESS_PERMISSION);
const phoneHoursOnly = holders(OFFICE_HOURS_PERMISSIONS);
const SETTINGS_PERMISSIONS = [...OFFICE_HOURS_PERMISSIONS, STAFF_ACCESS_PERMISSION] as const;
const settingsOnly = holders(SETTINGS_PERMISSIONS);
/** «تنظیمات» opens on the phone hours, else the access, whichever the user may open. */
const firstSetting = async () => {
  const me = await queryClient.query({ ...sessionQuery, staleTime: 'static' });
  return redirect(
    hrPath(
      me && ON_SERVER.officeHours && hasAnyPermission(me, OFFICE_HOURS_PERMISSIONS)
        ? 'settings/phone-hours'
        : 'settings/access',
    ),
  );
};

/**
 * Human resources, for holders of `can_manage_support_staff` (design: "HR panel" canvas v2): HR's
 * day, tasks and calendar like every panel, the staff files, joining and leaving checklists, and
 * the office terminal's attendance (its day, month and settings: holders of the attendance key
 * alone see only that section). Django: `api/hr/v1/`, `api/attendance/v1/`. Every page is its own lazy chunk.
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
      id: 'today',
      permission: HR_PERMISSION,
      to: '',
      label: 'panels.hr.nav.today',
      tab: 'panels.hr.tabs.today',
      icon: 'home',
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
    // The staff and their pay are one list: pay's key alone opens it with the pay columns.
    {
      id: 'staff',
      permission: STAFF_PERMISSIONS,
      to: 'staff',
      label: 'panels.hr.nav.staff',
      tab: 'panels.hr.tabs.staff',
      icon: 'user',
    },
    {
      id: 'attendance',
      to: 'attendance',
      label: 'panels.hr.nav.attendance',
      icon: 'clock',
      permission: ATTENDANCE_PERMISSION,
    },
    // «تنظیمات»: the office line's hours (the same page as Sales' phone tab: attendance reads its
    // workdays from them) and the staff's access, each a sub-tab for its own key.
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
    {
      index: true,
      ...lazyPage(() => import('@/features/hr/TodayPage'), ['hr'], {
        guard: hrOnly,
        data: () => [todayQuery],
        skeleton: 'dashboard',
      }),
    },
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
        guard: staffOrPay,
        // «تیم‌ها» (`?view=teams`): the teams' cards; «استخدام و جدایی» (`?view=moves`): the moves;
        // `?cols=pay` (or pay's key alone): the month's pay under the list.
        data: ({ request }) => {
          const params = new URL(request.url).searchParams;
          const view = params.get('view');
          const me = queryClient.getQueryData(sessionQuery.queryKey);
          const hr = !!me && hasPermission(me, HR_PERMISSION);
          const pay = !!me && hasPermission(me, PAY_PERMISSION);
          if (!hr) return payPage();
          return [
            staffQuery(),
            view === 'teams' && teamsQuery,
            view === 'moves' && movesQuery,
            ...(pay && params.get('cols') === 'pay' ? payPage() : []),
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
        guard: hrOnly,
        data: ({ params }) => {
          const id = idParam(params.id);
          return [id !== null && fileQuery(id)];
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
    // Pay's rules: the groups' score plans, the reward and fine rules, the writers' rates; the
    // month's pay itself is the staff list's pay columns.
    {
      path: 'pay',
      ...lazyPage(() => import('@/features/hr/pay/PayLayout'), ['hr'], { guard: payOnly }),
      children: [
        // The month's pay is on the staff list now (its pay columns): old links open it there.
        { index: true, loader: () => redirect(payListPath) },
        {
          path: 'plans',
          ...lazyPage(() => import('@/features/hr/pay/PlansPage'), [], {
            data: () => [plansQuery, optionsQuery],
            skeleton: 'list',
          }),
        },
        {
          path: 'plans/:key',
          ...lazyPage(() => import('@/features/hr/pay/PlanPage'), [], {
            data: () => [plansQuery, catalogQuery, optionsQuery],
            skeleton: 'detail',
          }),
        },
        // What a writer earns per delivered order (moved from finance; finance still pays it).
        {
          path: 'writers',
          ...lazyPage(() => import('@/features/hr/pay/WritersPage'), [], {
            data: () => [writerRatesQuery],
            skeleton: 'list',
          }),
        },
        // The month's pay and the settings once had their own pages: both are on «ماه» now.
        { path: 'payroll', loader: () => redirect(payListPath) },
        { path: 'settings', loader: () => redirect(payListPath) },
        {
          path: 'results',
          ...lazyPage(() => import('@/features/hr/pay/ResultsPage'), [], {
            data: () => [resultsQuery(payMonth())],
            skeleton: 'list',
          }),
        },
        {
          path: 'kpis',
          ...lazyPage(() => import('@/features/hr/pay/KpisPage'), [], {
            data: () => [kpisQuery, optionsQuery, catalogQuery],
            skeleton: 'list',
          }),
        },
        {
          path: 'rules',
          ...lazyPage(() => import('@/features/hr/pay/RulesPage'), [], {
            data: () => [rulesQuery, kpisQuery, optionsQuery, catalogQuery],
            skeleton: 'list',
          }),
        },
      ],
    },
    // «تنظیمات»: its first sub-tab the user may open; the old addresses open the same pages.
    {
      path: 'settings',
      ...lazyPage(() => import('@/features/hr/SettingsLayout'), [], { guard: settingsOnly }),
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
