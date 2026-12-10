import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@/lib/api/queryClient';
import i18n from '@/lib/i18n';
import { withoutExecutivePanel } from '@/mocks/handlers';
import { renderApp } from '@/test/renderApp';
import '@/test/server';

/*
 * The page-data rule (docs/performance.md): opening a page starts every request its first screen
 * needs together with its code, in the route's loader (`lazyPage(…, data)`). A request the page
 * itself starts after it renders is a waterfall. This opens every panel page against the fake Django
 * and fails on any first load that started after the route had loaded. (Refetches, e.g. after the
 * page marks something seen, are not waterfalls.)
 */

// Turkey, the founders assistant, the mail page, customer tags and the
// office line's phone settings and the client services page aren't on the server yet (onServer.ts): their pages are checked as they will be once they are.
vi.mock('@/lib/applicant/onServer', async (original) => {
  const { ON_SERVER } = await original<{ ON_SERVER: Record<string, boolean> }>();
  return {
    ON_SERVER: {
      ...ON_SERVER,
      turkey: true,
      foundersAssistant: true,
      siteHealth: true,
      salesReport: true,
      acquisition: true,
      customerTags: true,
      mailServers: true,
      clientServices: true,
      contractsPage: true,
      officeHours: true,
      phoneTeams: true,
      phoneExtensions: true,
      phoneMenus: true,
      phoneVoices: true,
      hrOnboarding: true,
    },
  };
});

const SARA = 1; // applicant with a contract (src/mocks/applicant.ts)
const MARYAM = 2; // supervisor and writer (src/mocks/supervisor.ts, writer.ts)
const NIMA = 3; // seller
const REZA = 4; // sales manager
const BAHAR = 5; // a founder (src/mocks/assistant.ts)
const AMIR = 6; // a superuser: the messages section (src/mocks/messages.ts)
const ELHAM = 7; // the marketing team (src/mocks/marketing.ts)
const FATEMEH = 8; // finance reviewer (src/mocks/finance.ts)
const HIRE = 603; // a new hire with her personal details form open (src/mocks/hr.ts)
const ERFAN = 105; // a customer with history, purchases and payments (src/mocks/sales.ts)

interface PageCase {
  path: string;
  user: number;
  writerOnly?: boolean;
  /** Requests allowed to start after the page renders, each with the reason. */
  later?: { key: string; why: string }[];
}

const PAGES: PageCase[] = [
  { path: '/dev/assessments', user: REZA },
  { path: '/dev/assessment-calculators', user: SARA },
  { path: '/dev/assessment-calculators?session=11111111-1111-4111-8111-111111111111', user: SARA },
  { path: '/dev/assessment-destinations', user: SARA },
  { path: '/dev/assessment-destinations?session=22222222-2222-4222-8222-222222222222', user: SARA },
  { path: '/dev/assessment-workflow', user: SARA },
  { path: '/dev/assessment-workflow?session=11111111-1111-4111-8111-111111111111', user: SARA },
  // Applicant panel.
  ...[
    '/',
    '/documents',
    '/documents/sop',
    '/documents/cv',
    '/documents/recommendation',
    '/documents/pl',
    '/documents/ps',
    '/documents/ds',
    '/contract',
    '/billing',
    '/payments',
    '/payments/501',
    // Paid: the result with the to-dos the purchase left.
    '/payments/510',
    '/campaigns/apply-week',
    '/services',
    '/services/packages/1',
    '/services/events/31',
    // A session's details over the home (old /consultations/41 links land here).
    '/?session=41',
    '/consultations/book',
    '/pathways',
    '/background',
    // The pathway finder alone, without the panel's menus.
    '/finder',
  ].map((path) => ({ path, user: SARA })),
  // No contract: the guest home, with the quiz card.
  { path: '/', user: MARYAM },
  // No contract: the new user's documents tab (the documents that start Turkey, writing offered).
  { path: '/documents', user: MARYAM },
  // No contract: the two contracts as tickets, with the research interests.
  { path: '/contract', user: MARYAM },
  // No contract: the money page lists purchases only.
  { path: '/billing', user: MARYAM },
  // No contract: the free Turkey application.
  { path: '/turkey', user: MARYAM },
  // No contract: the applications tab that sells the service, with the chance form.
  { path: '/applications', user: MARYAM },
  {
    path: '/applications',
    user: SARA,
    later: [
      {
        key: 'professor-emails',
        why: 'below the fold, only for files with emails, and can run into hundreds of rows',
      },
    ],
  },
  {
    path: '/tickets',
    user: SARA,
    later: [{ key: '"messages"', why: "the thread's id comes from the list (backend item H55)" }],
  },
  // Sales panel.
  {
    path: '/sales',
    user: NIMA,
    later: [
      {
        key: '"insights"',
        why: 'the month and the chances are far down the page: they load when scrolled into view',
      },
    ],
  },
  ...[
    '/sales/leads',
    '/sales/leads?stage=new',
    '/sales/calendar',
    '/sales/board',
    `/sales/customers/${String(ERFAN)}`,
    `/sales/customers/${String(ERFAN)}/money`,
    `/sales/customers/${String(ERFAN)}/info`,
    `/sales/customers/${String(ERFAN)}/apply`,
    `/sales/customers/${String(ERFAN)}/offer`,
    // An approved contract waiting for its signed scan (src/mocks/handoff.ts).
    '/sales/customers/112/apply',
    '/sales/customers/112/contract',
  ].map((path) => ({ path, user: NIMA })),
  ...[
    '/sales/manager',
    '/sales/manager/contracts/agreements',
    '/sales/manager/contracts/list',
    '/sales/manager/contracts/list?status=2&seller=none',
    '/sales/manager/contracts/templates',
    '/sales/manager/contracts/templates/standard',
    '/sales/manager/contracts/templates/1',
    // An offer's contract before approval, to print (S68): lead 11's draft (src/mocks/sales.ts).
    '/sales/manager/contracts/agreements/11/contract',
    '/sales/manager/team',
    '/sales/manager/report',
    '/sales/manager/report?start=consultation&kind=online',
    // A seller's month from the leaderboard (S75): Mahdi (src/mocks/salesManager.ts).
    '/sales/manager/team/31',
    '/sales/manager/commission',
    '/sales/manager/settings/consultations',
    '/sales/manager/settings/consultations/2',
    '/sales/manager/settings/consultations/new',
    '/sales/manager/settings/consultations/sessions',
    '/sales/manager/settings/consultations/sessions?view=unassigned&mode=in_person',
    '/sales/manager/follow-ups',
    '/sales/manager/settings/stages',
    '/sales/manager/settings/tags',
    '/sales/manager/settings/sources',
    '/sales/manager/settings/pathways',
    '/sales/manager/settings/pathways/new',
    '/sales/manager/settings/pathways/1',
    '/sales/manager/settings/phone/overview',
    '/sales/manager/settings/phone/extensions',
    '/sales/manager/settings/phone/hours',
    '/sales/manager/settings/phone/teams',
    '/sales/manager/settings/phone/menus',
    '/sales/manager/settings/phone/voices',
    '/sales/manager/settings/phone/ratings',
  ].map((path) => ({ path, user: REZA })),
  // The executive panel's management (the retired supervisor panel's manager pages).
  ...[
    '/executive/manager',
    '/executive/manager/report',
    '/executive/manager/report?view=compare',
    '/executive/manager/team',
    '/executive/manager/scopes',
    '/executive/manager/kinds',
    '/executive/manager/services',
    '/executive/manager/mail',
  ].map((path) => ({ path, user: MARYAM })),
  // Executive panel.
  ...[
    '/executive/customers',
    '/executive/reports',
    '/executive/services',
    '/executive/customers/1240/desk/124000',
    '/executive/customers/1240/desk/writing',
    '/executive/customers/1240/desk/124050',
    '/executive/customers/1240/desk/applications',
    '/executive/customers/1227/documents',
    '/executive/customers/1227/reports',
    '/executive/customers/1240/tasks',
    '/executive/customers/1240/contract',
    '/executive/customers/1240/information',
    '/executive/customers/1240/documents',
    '/executive/customers/1240/reports',
    '/executive/tickets',
    '/executive/tickets?department=writing',
  ].map((path) => ({ path, user: MARYAM })),
  { path: '/executive/orders', user: MARYAM, writerOnly: true },
  { path: '/executive/writing/orders/1240', user: MARYAM },
  // Founders panel.
  ...[
    '/founders',
    '/founders/conversations/900',
    '/founders/site-health',
    '/founders/sales-report',
    '/founders/sales-report?period=range&from=2026-11-01&to=2026-11-30&source=k1',
  ].map((path) => ({
    path,
    user: BAHAR,
  })),
  // Management > messages and access.
  ...[
    '/founders/messages',
    '/founders/messages/ready',
    '/founders/access',
    '/founders/access/groups',
    '/founders/access/keys',
    '/founders/access/history',
  ].map((path) => ({ path, user: AMIR })),
  // HR panel (src/mocks/hr.ts, attendance: src/mocks/attendance.ts): Bahar (3) is joining, the tasks are Amir's (src/mocks/tasks.ts).
  ...[
    '/hr/calendar',
    '/hr/staff',
    '/hr/staff?view=teams',
    '/hr/staff/teams/sales',
    '/hr/staff/3',
    '/hr/staff?view=moves',
    '/hr/staff?view=rules',
    '/hr/staff?cols=pay&open=1&tab=glance',
    '/hr/attendance',
    '/hr/attendance/month',
    '/hr/attendance/settings',
    '/hr/settings/results',
    '/hr/settings/kpis',
    '/hr/settings/rules',
    '/hr/settings/writers',
    '/hr/settings/access',
    '/hr/settings/access/groups',
    '/hr/settings/access/keys',
    '/hr/settings/access/history',
  ].map((path) => ({ path, user: AMIR })),
  // Finance panel (src/mocks/finance.ts): Amir holds every key, Fatemeh reviews and reads reports.
  ...[
    '/finance',
    '/finance?month=1405-08',
    '/finance/transactions',
    '/finance/transactions?tab=waiting&open=r48217',
    '/finance/transactions?tab=out&q=اجاره',
    '/finance/obligations',
    '/finance/flow',
    '/finance/flow?period=last&currency=usd',
    '/finance/accounts',
    '/finance/accounts/1',
    '/finance/settings',
    '/finance/settings/templates',
  ].map((path) => ({ path, user: AMIR })),
  { path: '/finance/settings', user: FATEMEH },
  { path: '/finance', user: FATEMEH },
  { path: '/finance/transactions', user: FATEMEH },
  // The new hire's form (docs/backend-changes.md OB3).
  { path: '/me/onboarding', user: HIRE },
  {
    path: '/hr/staff/rules/position%3A2',
    user: AMIR,
    later: [{ key: 'plan-preview', why: 'waits until the plan being edited stops changing' }],
  },
  // Marketing panel (src/mocks/marketing.ts): Elham is on the marketing team.
  ...[
    '/marketing',
    '/marketing/board',
    '/marketing/leads',
    '/marketing/calendar',
    '/marketing/performance',
    '/marketing/acquisition',
  ].map((path) => ({ path, user: ELHAM })),
  // The marketing manager's area (src/mocks/marketingBoard.ts): Amir holds the key.
  ...[
    '/marketing/manage',
    '/marketing/manage/stages',
    '/marketing/manage/types',
    '/marketing/manage/pathways',
    '/marketing/manage/pathways/1',
  ].map((path) => ({
    path,
    user: AMIR,
  })),
  // Shared pages.
  { path: '/account', user: SARA },
  { path: '/settings', user: SARA },
  { path: '/me', user: AMIR },
  // Staff's tasks and notifications (the bell's page): whose tasks follow the address.
  { path: '/tasks', user: MARYAM },
  { path: '/tasks?panel=sales', user: NIMA },
  { path: '/tasks?tab=notifications', user: ELHAM },
  { path: '/me/sales', user: NIMA },
  { path: '/me/call-ratings', user: NIMA },
];

/** Queries first loaded while `path` opens, and whether the load began after the route had. */
async function openAndRecord(path: string) {
  const fetches: { key: string; late: boolean }[] = [];
  let routed = false;
  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (
      event.type === 'updated' &&
      event.action.type === 'fetch' &&
      event.query.state.dataUpdateCount === 0
    )
      fetches.push({ key: event.query.queryHash, late: routed });
  });
  try {
    const router = renderApp(path);
    const update = () => {
      routed ||= router.state.initialized && router.state.navigation.state === 'idle';
    };
    update();
    const unsubscribeRouter = router.subscribe(update);
    await waitFor(() => {
      expect(routed).toBe(true);
    });
    unsubscribeRouter();
    // Settled: nothing in flight for a while, so dependent requests have had their chance to start.
    let quietSince = 0;
    await waitFor(() => {
      if (queryClient.isFetching() > 0) quietSince = 0;
      else quietSince ||= Date.now();
      expect(quietSince && Date.now() - quietSince).toBeGreaterThanOrEqual(300);
    });
    return { fetches, location: router.state.location.pathname + router.state.location.search };
  } finally {
    unsubscribe();
  }
}

describe('page data loads with the page, not after it', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it.each(PAGES)('$path', async ({ path, user, writerOnly, later = [] }) => {
    localStorage.setItem('scorize.mock.session', String(user));
    if (writerOnly) withoutExecutivePanel(user);
    const { fetches, location } = await openAndRecord(path);

    // The page itself opened (no redirect to login or elsewhere).
    expect(location).toBe(path);
    // The global seller call listener starts after the page; it is background polling, not page data.
    // (Amir is a superuser, so a seller too.)
    const phoneCalls = [NIMA, REZA, AMIR].includes(user)
      ? JSON.stringify(['sales', 'phone-calls', user])
      : null;
    const waterfalls = fetches
      .filter(
        ({ late, key }) =>
          late && key !== phoneCalls && !later.some((allowed) => key.includes(allowed.key)),
      )
      .map(({ key }) => key);
    expect(waterfalls, 'started by the page after it rendered: add them to its route data').toEqual(
      [],
    );
  });
});
