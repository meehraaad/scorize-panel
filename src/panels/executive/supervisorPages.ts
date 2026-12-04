import { redirect } from 'react-router';
import {
  myServicesQuery,
  reportsQuery,
  todayBoardQuery,
  todayCountsQuery,
  todayWaitingQuery,
} from '@/features/supervisor/api';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { lazyPage } from '@/lib/router/lazyPage';

/** The services page waits for Django's client services. */
function servicesOn() {
  return Promise.resolve(ON_SERVER.clientServices ? null : redirect('/executive/today'));
}

// The old supervisor panel's home, «my services» and monthly report (the panel itself is retired).
export const todayPage = lazyPage(() => import('@/features/supervisor/TodayPage'), ['supervisor'], {
  data: () => [todayBoardQuery(1), todayWaitingQuery(1), todayCountsQuery],
  skeleton: 'dashboard',
});
export const servicesPage = lazyPage(
  () => import('@/features/supervisor/MyServicesPage'),
  ['supervisor'],
  { guard: servicesOn, data: () => [myServicesQuery], skeleton: 'list' },
);
export const reportsPage = lazyPage(
  () => import('@/features/supervisor/ReportsPage'),
  ['supervisor'],
  {
    data: () => [reportsQuery('month')],
    skeleton: 'dashboard',
  },
);
