import { redirect } from 'react-router';
import {
  MANAGER_AREA_PERMISSIONS,
  MANAGER_PERMISSION,
  activityQuery,
  applyQuery,
  approvalDocumentQuery,
  approvalsQuery,
  assignQuery,
  boardQuery,
  commissionQuery,
  stagesQuery,
  managerTagsQuery,
  consultationTypesQuery,
  sellingTypesQuery,
  managerConsultationsQuery,
  contractBuilderQuery,
  contractRegisterQuery,
  contractOverviewQuery,
  templateParam,
  tagsQuery,
  sellerCalendarQuery,
  contractDocumentQuery,
  customerQuery,
  firstLeadQuery,
  leadsQuery,
  healthQuery,
  historyQuery,
  callRecordingsQuery,
  infoQuery,
  leadFilterOf,
  handoffQuery,
  offerQuery,
  outreachQuery,
  agreementQuery,
  paymentsQuery,
  purchasesQuery,
  receiptsQuery,
  sellerDayQuery,
  teamQuery,
  teamSellerQuery,
  funnelQuery,
} from '@/features/sales/api';
import HeaderCustomerSearch from '@/features/sales/components/HeaderCustomerSearch';
import { PhoneBreakMenu, usePhoneStatus } from '@/features/sales/components/usePhoneStatus';
import { queryClient } from '@/lib/api/queryClient';
import { weekOf, weekStart } from '@/lib/calendar';
import i18n from '@/lib/i18n';
import { calendarKind } from '@/lib/i18n/useCalendar';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { hasAnyPermission, hasPermission } from '@/lib/auth/roles';
import { sessionQuery } from '@/lib/auth/session';
import { idParam, keepOnSearchChange, lazyPage } from '@/lib/router/lazyPage';
import { salesSourcesQuery } from '@/lib/leads/api';
import { managerSourcesQuery } from '@/lib/leads/api';
import { reportPageQuery } from '@/features/sales/report/query';
import { notebookQuery } from '@/lib/notes/api';
import { SALES_API } from '@/lib/sales/api';
import { callRatingsQuery } from '@/lib/sales/callRatings';
import {
  officeHoursQuery,
  phoneMenusQuery,
  phoneTeamsQuery,
  phoneBreakQuery,
  phoneExtensionsQuery,
  phoneVoicesQuery,
  teamBreaksQuery,
} from '@/lib/sales/phoneCalls';
import { PHONE_SECTIONS } from '@/features/sales/manager/phoneSections';
import { hubAddressFor, taskListQuery } from '@/lib/tasks/api';
import type { LoaderFunctionArgs } from 'react-router';
import { pathwayRoutes } from '../pathwayRoutes';
import type { PanelDefinition } from '../types';

/** A customer page's id, or null (the page says the customer doesn't exist). */
const customerOf = ({ params }: LoaderFunctionArgs) => idParam(params.id);

/** `customers/:id/purchases|payments` (with `?payment=`) → the one "contract and money" tab. */
const toMoney = ({ params, request }: LoaderFunctionArgs) =>
  redirect(`/sales/customers/${params.id ?? ''}/money${new URL(request.url).search}`);

/** A redirect to `to` that keeps the address's query string (`?draft=`, `?tab=`…). */
const withSearch =
  (to: string) =>
  ({ request }: LoaderFunctionArgs) =>
    redirect(`${to}${new URL(request.url).search}`);

/** Sellers without the manager's permission are sent back to the panel's home. */
async function managerOnly() {
  const user = await queryClient.query({ ...sessionQuery, staleTime: 'static' });
  return user && hasPermission(user, MANAGER_PERMISSION) ? null : redirect('/sales');
}

/**
 * What the phone key alone opens: the phone settings, and their earlier addresses (which redirect
 * there).
 */
const PHONE_ONLY_PAGES =
  /\/sales\/manager\/(settings\/phone|phone|hours|phone-teams|phone-menus|phone-voices)(\/|$)/;

/**
 * An address from before the settings area (round 3): the same page under `settings/<group>`,
 * with the rest of its path (`*`) and its query string.
 */
const toSettings =
  (group: string) =>
  ({ params, request }: LoaderFunctionArgs) => {
    const rest = params['*'] ?? '';
    return redirect(
      `/sales/manager/settings/${group}${rest ? `/${rest}` : ''}${new URL(request.url).search}`,
    );
  };

/** An older phone address (`hours`, `phone-teams`…): its page under the settings, query string kept. */
const toPhonePage =
  (page: string) =>
  ({ request }: LoaderFunctionArgs) =>
    redirect(`/sales/manager/settings/phone/${page}${new URL(request.url).search}`);

/** The settings area's first group (the order of SettingsLayout's row). */
const FIRST_SETTING = ON_SERVER.customerTags
  ? 'tags'
  : ON_SERVER.pathwaysManagement
    ? 'pathways'
    : 'stages';

/**
 * The manager section: sales managers open all of it; the phone key alone (PHONE_PERMISSION) opens
 * only the phone settings, so any other address there goes to them.
 */
async function managerArea({ request }: LoaderFunctionArgs) {
  const user = await queryClient.query({ ...sessionQuery, staleTime: 'static' });
  if (user && hasPermission(user, MANAGER_PERMISSION)) return null;
  if (!user || !hasAnyPermission(user, MANAGER_AREA_PERMISSIONS)) return redirect('/sales');
  return PHONE_ONLY_PAGES.test(new URL(request.url).pathname)
    ? null
    : redirect('/sales/manager/settings/phone');
}

/** Sales and support teams (User.is_seller). Design: canvas "Scorize Seller Panel". */
export const salesPanel: PanelDefinition = {
  id: 'sales',
  path: 'sales',
  name: 'panels.sales.name',
  description: 'panels.sales.description',
  icon: 'phone',
  tone: 'warn',
  navLabel: 'panels.sales.nav.label',
  navigation: [
    {
      id: 'today',
      to: '',
      label: 'panels.sales.nav.today',
      tab: 'panels.sales.tabs.today',
      icon: 'home',
    },
    {
      id: 'board',
      to: 'board',
      label: 'panels.sales.nav.board',
      tab: 'panels.sales.tabs.board',
      icon: 'grid',
    },
    {
      id: 'calendar',
      to: 'calendar',
      label: 'panels.sales.nav.calendar',
      tab: 'panels.sales.tabs.calendar',
      icon: 'calendar',
    },
    {
      id: 'leads',
      to: 'leads',
      label: 'panels.sales.nav.leads',
      tab: 'panels.sales.tabs.leads',
      icon: 'user',
    },
    {
      id: 'manager',
      to: 'manager',
      label: 'panels.sales.nav.manager',
      icon: 'settings',
      permission: MANAGER_AREA_PERMISSIONS,
    },
  ],
  // Search every customer from any page (S63), not only the leads page's button.
  ...(ON_SERVER.customerSearch && { headerAction: HeaderCustomerSearch }),
  // The avatar ring reads the break state on every page.
  ...(ON_SERVER.phoneBreak && { data: () => [phoneBreakQuery] }),
  // Phone state on the avatar ring and the break button in the account menu.
  ...(ON_SERVER.phoneBreak && { account: { useStatus: usePhoneStatus, Menu: PhoneBreakMenu } }),
  // Each route lists what its page shows first (docs/performance.md, "Page data").
  routes: [
    {
      index: true,
      ...lazyPage(() => import('@/features/sales/TodayPage'), ['sales'], {
        data: () => [
          outreachQuery(1, 1, 'overdue'),
          activityQuery(1),
          receiptsQuery(1),
          taskListQuery('sales', 'mine', 1),
          taskListQuery('sales', 'requests', 1),
          // Today's calendar: the popup a consultation or follow-up card opens.
          sellerDayQuery(new Date(new Date().setHours(0, 0, 0, 0))),
          // The header's break from team calls.
        ],
        skeleton: 'dashboard',
      }),
    },
    {
      path: 'leads',
      ...lazyPage(() => import('@/features/sales/LeadsLayout'), ['sales']),
      children: [
        {
          index: true,
          ...lazyPage(() => import('@/features/sales/LeadsPage'), [], {
            data: ({ request }) => [
              leadsQuery(
                firstLeadQuery(
                  leadFilterOf(new URL(request.url).searchParams.get('stage')),
                  new URL(request.url).searchParams.get('uncalled') === '1',
                ),
              ),
              ON_SERVER.customerTags && tagsQuery,
              salesSourcesQuery,
            ],
            skeleton: 'list',
          }),
        },
        // Its address while it was a sub-tab of the leads.
        { path: 'consultations', loader: () => redirect('/sales/calendar') },
      ],
    },
    // The seller's calendar has its own nav tab: consultations and timed follow-ups.
    {
      path: 'calendar',
      // `tasks`: a click on a day's tasks opens the new-task composer.
      ...lazyPage(() => import('@/features/sales/LeadsLayout'), ['sales', 'tasks']),
      children: [
        {
          index: true,
          ...lazyPage(() => import('@/features/sales/ConsultationsPage'), [], {
            // Opens on this week's calendar; the list reads its own page when chosen.
            data: () => [
              sellerCalendarQuery(weekOf(new Date(), weekStart(calendarKind(i18n.language)))),
            ],
            skeleton: 'board',
          }),
        },
      ],
    },
    {
      path: 'board',
      // `tasks`: «برد من» (`?board=mine`) and its composer.
      ...lazyPage(() => import('@/features/sales/BoardPage'), ['sales', 'tasks'], {
        data: () => [boardQuery],
        skeleton: 'board',
      }),
    },
    // Personal sales reports moved to «من», alongside pay.
    { path: 'month', loader: () => redirect('/me/sales') },
    { path: 'call-ratings', loader: () => redirect('/me/call-ratings') },
    // Its first address.
    { path: 'consultations', loader: () => redirect('/sales/calendar') },
    {
      path: 'customers/:id',
      ...lazyPage(() => import('@/features/sales/CustomerLayout'), ['sales', 'notes'], {
        data: (args) => {
          const id = customerOf(args);
          return [
            id !== null && customerQuery(id),
            ON_SERVER.customerTags && tagsQuery,
            id !== null && notebookQuery(`${SALES_API}/customers/${String(id)}/notes/`),
          ];
        },
        skeleton: 'customer',
      }),
      // The page's dialogs live in the search (`?sell=`, `?sold=`, `?payment=`): opening one doesn't
      // refetch the customer's page under it.
      shouldRevalidate: keepOnSearchChange,
      // Each tab's data starts with the customer's, not after it.
      children: [
        {
          index: true,
          shouldRevalidate: keepOnSearchChange,
          // `pathways`: the quiz card names the factors and choices as the quiz words them.
          ...lazyPage(() => import('@/features/sales/CustomerSummaryPage'), ['pathways'], {
            data: (args) => {
              const id = customerOf(args);
              // The contract card (S71): the open offer, or the approved contract.
              return id === null
                ? []
                : [historyQuery(id), callRecordingsQuery(id), offerQuery(id), handoffQuery(id)];
            },
          }),
        },
        {
          path: 'money',
          shouldRevalidate: keepOnSearchChange,
          ...lazyPage(() => import('@/features/sales/CustomerMoneyPage'), [], {
            data: (args) => {
              const id = customerOf(args);
              return id === null
                ? []
                : [purchasesQuery(id), paymentsQuery(id), agreementQuery(id), handoffQuery(id)];
            },
          }),
        },
        // Their first addresses (links in old messages and other pages): one tab now.
        { path: 'purchases', loader: toMoney },
        { path: 'payments', loader: toMoney },
        {
          path: 'info',
          shouldRevalidate: keepOnSearchChange,
          ...lazyPage(() => import('@/features/sales/CustomerInfoPage'), [], {
            data: (args) => {
              const id = customerOf(args);
              return [id !== null && infoQuery(id)];
            },
          }),
        },
        {
          path: 'apply',
          shouldRevalidate: keepOnSearchChange,
          ...lazyPage(() => import('@/features/sales/CustomerApplyPage'), [], {
            data: (args) => {
              const id = customerOf(args);
              return [id !== null && applyQuery(id), id !== null && handoffQuery(id)];
            },
          }),
        },
      ],
    },
    // Its own page (no customer card): building an offer takes the whole screen.
    {
      path: 'customers/:id/offer',
      ...lazyPage(() => import('@/features/sales/OfferPage'), ['sales'], {
        data: (args) => {
          const id = customerOf(args);
          if (id === null) return [];
          const template = new URL(args.request.url).searchParams.get('template');
          return [
            customerQuery(id),
            offerQuery(id, template === null ? undefined : templateParam(template)),
          ];
        },
        skeleton: 'form',
      }),
    },
    // The approved contract to print and sign (S52): a page of its own, without the customer card.
    {
      path: 'customers/:id/contract',
      ...lazyPage(() => import('@/features/sales/ContractPrintPage'), ['sales'], {
        data: (args) => {
          const id = customerOf(args);
          return id === null ? [] : [customerQuery(id), contractDocumentQuery(id)];
        },
        skeleton: 'detail',
      }),
    },
    // An offer's contract before approval (S68), to print: a page of its own, outside the section's tabs.
    {
      path: 'manager/contracts/agreements/:id/contract',
      ...lazyPage(() => import('@/features/sales/manager/ApprovalPrintPage'), ['sales'], {
        guard: managerOnly,
        data: ({ params }) => {
          const id = idParam(params.id);
          return id === null ? [] : [approvalDocumentQuery(id)];
        },
        skeleton: 'detail',
      }),
    },
    // Its address before the contracts area (round 3).
    {
      path: 'manager/approvals/:id/contract',
      loader: ({ params, request }) =>
        redirect(
          `/sales/manager/contracts/agreements/${params.id ?? ''}/contract${new URL(request.url).search}`,
        ),
    },
    // The sales manager's section (nav item and routes need can_assign_to_seller).
    {
      path: 'manager',
      loader: managerArea,
      ...lazyPage(() => import('@/features/sales/manager/ManagerLayout'), ['sales']),
      children: [
        {
          index: true,
          // `leads`: the CSV upload dialog.
          ...lazyPage(() => import('@/features/sales/manager/AssignPage'), ['leads'], {
            // The sources' names: a system source a manager renamed shows by that name in the rules.
            data: () => [assignQuery(1), salesSourcesQuery],
            skeleton: 'list',
          }),
        },
        {
          // «قراردادها» (round 3): the contracts' text and kinds, the agreement desk, and every
          // customer's contract with its status. The desk's waiting number is on its tab.
          path: 'contracts',
          ...lazyPage(() => import('@/features/sales/manager/ContractsLayout'), [], {
            data: () => [approvalsQuery],
          }),
          children: [
            { index: true, loader: withSearch('/sales/manager/contracts/agreements') },
            {
              path: 'templates',
              ...lazyPage(() => import('@/features/sales/manager/ContractListPage'), [], {
                data: () => [contractOverviewQuery, contractBuilderQuery(null)],
                skeleton: 'list',
              }),
            },
            {
              path: 'templates/:kind',
              ...lazyPage(() => import('@/features/sales/manager/ContractBuilderPage'), [], {
                data: ({ params }) => [contractBuilderQuery(templateParam(params.kind ?? null))],
                skeleton: 'form',
              }),
            },
            {
              path: 'agreements',
              ...lazyPage(() => import('@/features/sales/manager/ApprovalsPage'), [], {
                data: () => [approvalsQuery],
                skeleton: 'list',
              }),
            },
            {
              path: 'list',
              ...lazyPage(() => import('@/features/sales/manager/ContractRegisterPage'), [], {
                data: ({ request }) => [contractRegisterQuery(new URL(request.url).searchParams)],
                skeleton: 'list',
              }),
            },
          ],
        },
        // The addresses before the contracts area (round 3), with their ids and query strings.
        { path: 'approvals', loader: withSearch('/sales/manager/contracts/agreements') },
        { path: 'contract', loader: withSearch('/sales/manager/contracts/templates') },
        {
          path: 'contract/:kind',
          loader: (args) =>
            withSearch(`/sales/manager/contracts/templates/${args.params.kind ?? ''}`)(args),
        },
        {
          path: 'team',
          ...lazyPage(() => import('@/features/sales/manager/TeamPage'), [], {
            data: () => [teamQuery('month'), funnelQuery('month')],
            skeleton: 'dashboard',
          }),
        },
        // «گزارش فروش» (lang docs/sales-report): the same page as the founders' menu item. Its
        // filters live in the search, which the page's own query follows.
        ...(ON_SERVER.salesReport
          ? [
              {
                path: 'report',
                shouldRevalidate: keepOnSearchChange,
                ...lazyPage(() => import('@/features/sales/report/SalesReportPage'), [], {
                  // Its own guard too: the section's runs beside this prefetch, not before it.
                  guard: managerOnly,
                  data: ({ request }) => [reportPageQuery(new URL(request.url))],
                  skeleton: 'dashboard',
                }),
              },
            ]
          : []),
        {
          // One seller's month, from the team page's leaderboard (S75).
          path: 'team/:seller',
          ...lazyPage(() => import('@/features/sales/manager/SellerMonthPage'), [], {
            data: ({ params, request }) => {
              const seller = idParam(params.seller);
              const month = new URL(request.url).searchParams.get('month');
              return [teamQuery('month'), seller !== null && teamSellerQuery(seller, month)];
            },
            skeleton: 'dashboard',
          }),
        },
        {
          path: 'commission',
          ...lazyPage(() => import('@/features/sales/manager/CommissionPage'), [], {
            data: () => [commissionQuery],
            skeleton: 'form',
          }),
        },
        {
          path: 'follow-ups',
          ...lazyPage(() => import('@/features/sales/manager/FollowUpHealthPage'), [], {
            data: () => [healthQuery('all')],
            skeleton: 'list',
          }),
        },
        {
          // «تنظیمات» (round 3): customer tags, migration pathways, board stages, consultation
          // types and the office line, one group each (SettingsLayout).
          path: 'settings',
          ...lazyPage(() => import('@/features/sales/manager/SettingsLayout'), []),
          children: [
            { index: true, loader: () => redirect(`/sales/manager/settings/${FIRST_SETTING}`) },
            {
              path: 'tags',
              ...lazyPage(() => import('@/features/sales/manager/TagsPage'), [], {
                data: () => [managerTagsQuery],
                skeleton: 'list',
              }),
            },
            ...(ON_SERVER.leadSourceSettings
              ? [
                  {
                    // Lead sources: rename any (the system's too), add, archive (shared editor).
                    path: 'sources',
                    ...lazyPage(() => import('@/features/sales/manager/SourcesPage'), ['leads'], {
                      data: () => [managerSourcesQuery],
                      skeleton: 'list' as const,
                    }),
                  },
                ]
              : []),
            // Migration pathways, shared with the marketing manager.
            ...pathwayRoutes(),
            {
              path: 'stages',
              ...lazyPage(() => import('@/features/sales/manager/StagesPage'), [], {
                data: () => [stagesQuery],
                skeleton: 'form',
              }),
            },
            {
              // The consultation types with their prices and weekly times (S81); the team's booked
              // sessions (filters, consultant menu) are a page under them, linked from the types.
              path: 'consultations',
              children: [
                {
                  index: true,
                  ...lazyPage(() => import('@/features/sales/manager/ConsultationTypesPage'), [], {
                    // Paused types load when their section is opened.
                    data: () => [sellingTypesQuery],
                    skeleton: 'list',
                  }),
                },
                {
                  path: 'sessions',
                  ...lazyPage(
                    () => import('@/features/sales/manager/ManagerConsultationsPage'),
                    [],
                    {
                      data: ({ request }) => [
                        managerConsultationsQuery(new URL(request.url).searchParams),
                      ],
                      skeleton: 'list',
                    },
                  ),
                },
                // The types' addresses while the sessions list was the tab's first page.
                { path: 'types', loader: () => redirect('/sales/manager/settings/consultations') },
                {
                  path: 'types/:id',
                  loader: ({ params }) =>
                    redirect(`/sales/manager/settings/consultations/${params.id ?? ''}`),
                },
                {
                  // One type's editor; `new` makes a type.
                  path: ':id',
                  ...lazyPage(() => import('@/features/sales/manager/ConsultationTypePage'), [], {
                    data: () => [consultationTypesQuery],
                    skeleton: 'form',
                  }),
                },
              ],
            },
            // The office line: one tab, a sub-tab per setting (PhoneLayout).
            ...(PHONE_SECTIONS.length
              ? [
                  {
                    path: 'phone',
                    ...lazyPage(() => import('@/features/sales/manager/PhoneLayout'), []),
                    children: [
                      {
                        index: true,
                        loader: () =>
                          redirect(
                            `/sales/manager/settings/phone/${PHONE_SECTIONS[0]?.path ?? ''}`,
                          ),
                      },
                      {
                        path: 'overview',
                        ...lazyPage(
                          () => import('@/features/sales/manager/PhoneOverviewPage'),
                          [],
                          {
                            data: () => [
                              ...(ON_SERVER.officeHours ? [officeHoursQuery] : []),
                              ...(ON_SERVER.phoneTeams ? [phoneTeamsQuery] : []),
                              ...(ON_SERVER.phoneMenus ? [phoneMenusQuery] : []),
                              ...(ON_SERVER.phoneVoices ? [phoneVoicesQuery] : []),
                              ...(ON_SERVER.teamBreaks ? [teamBreaksQuery] : []),
                            ],
                            skeleton: 'list',
                          },
                        ),
                      },
                      ...(ON_SERVER.officeHours
                        ? [
                            {
                              path: 'hours',
                              ...lazyPage(
                                () => import('@/features/sales/manager/OfficeHoursPage'),
                                [],
                                {
                                  data: () => [officeHoursQuery],
                                  skeleton: 'form',
                                },
                              ),
                            },
                          ]
                        : []),
                      ...(ON_SERVER.phoneExtensions
                        ? [
                            {
                              path: 'extensions',
                              ...lazyPage(
                                () => import('@/features/sales/manager/PhoneExtensionsPage'),
                                [],
                                { data: () => [phoneExtensionsQuery], skeleton: 'list' },
                              ),
                            },
                          ]
                        : []),
                      ...(ON_SERVER.phoneTeams
                        ? [
                            {
                              path: 'teams',
                              ...lazyPage(
                                () => import('@/features/sales/manager/PhoneTeamsPage'),
                                [],
                                {
                                  data: () => [
                                    phoneTeamsQuery,
                                    ...(ON_SERVER.phoneMenus ? [phoneMenusQuery] : []),
                                    ...(ON_SERVER.teamBreaks ? [teamBreaksQuery] : []),
                                  ],
                                  skeleton: 'form',
                                },
                              ),
                            },
                          ]
                        : []),
                      ...(ON_SERVER.phoneMenus
                        ? [
                            {
                              path: 'menus',
                              ...lazyPage(
                                () => import('@/features/sales/manager/PhoneMenusPage'),
                                [],
                                {
                                  data: () => [
                                    phoneMenusQuery,
                                    ...(ON_SERVER.phoneVoices ? [phoneVoicesQuery] : []),
                                  ],
                                  skeleton: 'form',
                                },
                              ),
                            },
                          ]
                        : []),
                      {
                        path: 'ratings',
                        ...lazyPage(() => import('@/features/sales/CallRatingsPage'), [], {
                          data: () => [callRatingsQuery('team')],
                          skeleton: 'list',
                        }),
                      },
                      ...(ON_SERVER.phoneVoices
                        ? [
                            {
                              path: 'voices',
                              ...lazyPage(
                                () => import('@/features/sales/manager/PhoneVoicesPage'),
                                [],
                                {
                                  data: () => [phoneVoicesQuery],
                                  skeleton: 'list',
                                },
                              ),
                            },
                          ]
                        : []),
                    ],
                  },
                ]
              : []),
          ],
        },
        // The addresses before the settings area (round 3), with their ids and query strings.
        { path: 'tags', loader: toSettings('tags') },
        { path: 'stages', loader: toSettings('stages') },
        { path: 'pathways/*', loader: toSettings('pathways') },
        { path: 'consultations/*', loader: toSettings('consultations') },
        { path: 'phone/*', loader: toSettings('phone') },
        // Older addresses (bookmarks) of the phone pages.
        { path: 'hours', loader: toPhonePage('hours') },
        { path: 'phone-teams', loader: toPhonePage('teams') },
        { path: 'phone-menus', loader: toPhonePage('menus') },
        { path: 'phone-voices', loader: toPhonePage('voices') },
      ],
    },
    // Its tasks are on the shared page now: old links and bookmarks open them there.
    { path: 'tasks', loader: ({ request }) => redirect(hubAddressFor('sales', request.url)) },
  ],
};
