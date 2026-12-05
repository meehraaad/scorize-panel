import { redirect } from 'react-router';
import { myServicesQuery, reportsQuery } from '@/features/supervisor/api';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { lazyPage } from '@/lib/router/lazyPage';

/** The services page waits for Django's client services. */
function servicesOn() {
  return Promise.resolve(ON_SERVER.clientServices ? null : redirect('/executive/customers'));
}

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
