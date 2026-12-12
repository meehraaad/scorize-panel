import { ComingSoonPage } from '@/components/ComingSoonPage';
import { Navigate } from 'react-router';
import {
  consultationQuery,
  consultationsQuery,
  sessionSummariesQuery,
} from '@/features/consultations/api';
import { turkeyQuery } from '@/lib/applicant/turkey';
import { documentsQuery } from '@/features/documents/api';
import { writingOffersQuery } from '@/lib/applicant/writingOffers';
import { overviewQuery } from '@/features/home/api';
import { queryClient } from '@/lib/api/queryClient';
import { accessQuery, useHiddenNav } from '@/lib/applicant/access';
import { guestInterestsQuery } from '@/lib/applicant/documents';
import { SESSION_PARAM } from '@/lib/applicant/consultations';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { phoneStatusQuery } from '@/lib/applicant/phoneStatus';
import { firstCalendarQuery } from '@/lib/applicant/booking';
import { weekStart } from '@/lib/calendar';
import i18n from '@/lib/i18n';
import { calendarKind } from '@/lib/i18n/useCalendar';
import { activitiesQuery } from '@/lib/applicant/activities';
import { gatesQuery } from '@/lib/applicant/gates';
import { backgroundQuery, reviewDocumentsQuery, startQuery } from '@/lib/applicant/journey';
import { idParam, keepOnSearchChange, lazyPage } from '@/lib/router/lazyPage';
import { prefetchCashBoxes } from '@/features/contract/prefetch';
import { prefetchTickets } from '@/features/tickets/config';
import type { PanelDefinition } from '../types';
import { CampaignFormRedirect, CaseRedirect, SessionRedirect } from './SessionRedirect';
import { applicantTickets } from '@/lib/applicant/tickets';
import { finderOptionsQuery, lastCheckQuery } from '@/lib/applicant/pathways';

/** Every account has this panel. Design: canvas V6/V7 "پنل متقاضی". */
export const applicantPanel: PanelDefinition = {
  id: 'applicant',
  path: '',
  name: 'panels.applicant.name',
  description: 'panels.applicant.description',
  icon: 'user',
  tone: 'neutral',
  navLabel: 'panels.applicant.nav.label',
  // Without a contract the tickets tab is hidden; other sections show a locked preview (canvas V7).
  useHiddenNav,
  data: () => [accessQuery],
  // Four sections (2026-12-08): «مسیر» (the home: the next step, sessions, the pathway finder),
  // «پرونده» (documents and writing, applications and results, contract and payments, one switch
  // on top: CaseLayout), «آکادمی», and on phones «بیشتر» (tickets, account, settings).
  navigation: [
    {
      id: 'home',
      to: '',
      label: 'panels.applicant.nav.home',
      tab: 'panels.applicant.tabs.home',
      icon: 'route',
      also: ['pathways', 'consultations', 'background', 'turkey'],
    },
    {
      id: 'case',
      // CaseRedirect: the contract without one or while it waits, the documents once active.
      to: 'case',
      label: 'panels.applicant.nav.case',
      tab: 'panels.applicant.tabs.case',
      icon: 'folder',
      also: ['documents', 'applications', 'contract', 'payments'],
    },
    {
      id: 'services',
      to: 'services',
      label: 'panels.applicant.nav.services',
      tab: 'panels.applicant.tabs.services',
      icon: 'graduation',
    },
    // No short label: on phones it is in «بیشتر».
    {
      id: 'tickets',
      to: 'tickets',
      label: 'panels.applicant.nav.tickets',
      icon: 'chat',
    },
    // «مالی»: paid, left and the next instalment, and every payment. On phones in «بیشتر».
    ...(ON_SERVER.customerBilling
      ? [
          {
            id: 'billing',
            to: 'billing',
            label: 'panels.applicant.nav.billing',
            icon: 'card',
          } as const,
        ]
      : []),
    // Desktop: in the footer beside the language toggle; phones: in «بیشتر».
    {
      id: 'contact',
      to: 'contact',
      label: 'panels.applicant.nav.contact',
      icon: 'phone',
      footer: true,
    },
  ],
  routes: [
    {
      // Terms, missing details, supervisor surveys or a closed panel come before any page
      // (canvas V6 section 8).
      ...lazyPage(() => import('@/features/gates/GatesLayout'), ['gates'], {
        // The to-do box over every page asks for its list with the gates.
        data: () => [gatesQuery, ON_SERVER.activities && activitiesQuery],
      }),
      children: [
        {
          index: true,
          ...lazyPage(
            () => import('@/features/home/HomePage'),
            ['home', 'gates', 'journey', 'booking', 'consultations'],
            {
              // Without a contract the home is the journey toward one: the pathway finder's card,
              // the tablet form, the next session and what to start with
              // (free times, prices, their seller). A case with a contract (or one in review)
              // reads none of them. Every home but one in review lists the sessions and what the
              // consultant wrote after each (there is no consultations page).
              data: ({ request }) => {
                const state = queryClient.getQueryData(accessQuery.queryKey)?.state;
                // A session's details open over the home (`?session=41`).
                const opened = idParam(
                  new URL(request.url).searchParams.get(SESSION_PARAM) ?? undefined,
                );
                const guest = state !== 'active' && state !== 'pending';
                const sessions = state !== 'pending';
                return [
                  overviewQuery,
                  guest && backgroundQuery,
                  sessions && consultationsQuery,
                  sessions && sessionSummariesQuery(),
                  opened !== null && consultationQuery(opened),
                  guest && startQuery,
                  // The Turkey story's state: files sent for the free review yet.
                  guest && reviewDocumentsQuery,
                  // The pathway finder's banner (its options and the last finished result).
                  guest && ON_SERVER.pathwayFinder && finderOptionsQuery,
                  guest && ON_SERVER.pathwayFinder && lastCheckQuery,
                  // The consultation card's first free time per mode (the booking page's first read).
                  guest &&
                    ON_SERVER.bookingCalendar &&
                    firstCalendarQuery(weekStart(calendarKind(i18n.language))),
                ];
              },
              skeleton: 'dashboard',
            },
          ),
        },
        // «پرونده»'s three parts share one switch on top (CaseLayout); the writing forms, invoices
        // and the open payments list keep their own pages.
        {
          ...lazyPage(() => import('@/features/case/CaseLayout')),
          children: [
            {
              path: 'applications',
              ...lazyPage(
                () => import('@/features/applications/ApplicationsPage'),
                ['applications', 'home', 'documents'],
                {
                  // With a case: its applications and research interests. Without one, the page that
                  // sells the service.
                  data: async () => {
                    const { applicationsQuery } = await import('@/features/applications/api');
                    const state = queryClient.getQueryData(accessQuery.queryKey)?.state ?? 'guest';
                    const guest = state === 'guest';
                    return [
                      applicationsQuery,
                      // The case's research interests. Opened first (access not known yet), it loads
                      // them too, as the documents tab does: a guest gets a 404 and nothing is shown.
                      documentsQuery,
                      guest && guestInterestsQuery,
                      // The pathway finder's banner.
                      guest && ON_SERVER.pathwayFinder && finderOptionsQuery,
                      guest && ON_SERVER.pathwayFinder && lastCheckQuery,
                    ];
                  },
                  skeleton: 'list',
                },
              ),
            },
            {
              path: 'documents',
              ...lazyPage(
                () => import('@/features/documents/DocumentsPage'),
                ON_SERVER.turkey ? ['documents', 'turkey'] : ['documents'],
                {
                  // Without a contract the tab is the new user's: the documents (that start Turkey, once
                  // Django serves it) and the writing offered next to them. Opened first (access not
                  // known yet), it loads them too, as the home does.
                  data: () => {
                    const state = queryClient.getQueryData(accessQuery.queryKey)?.state ?? 'guest';
                    const guest = ON_SERVER.writingOffers && state === 'guest';
                    return [
                      documentsQuery,
                      guest && reviewDocumentsQuery,
                      guest && writingOffersQuery,
                      guest && ON_SERVER.turkey && turkeyQuery,
                    ];
                  },
                  skeleton: 'dashboard',
                },
              ),
            },
            // Design: canvas V6 sections 7 (contract) and 11 (payment details).
            {
              path: 'contract',
              ...lazyPage(
                () => import('@/features/contract/ContractPage'),
                ['contract', 'applications'],
                {
                  // Without a contract the tab sells the next step: the two contracts and the research
                  // interests they can save already. A case with a contract doesn't read them.
                  data: async () => {
                    const { contractQuery, offerAgreementQuery } =
                      await import('@/features/contract/api');
                    const state = queryClient.getQueryData(accessQuery.queryKey)?.state ?? 'guest';
                    const guest = state === 'guest';
                    return [
                      contractQuery,
                      guest && ON_SERVER.guestInterests && guestInterestsQuery,
                      guest && ON_SERVER.offerAgreement && offerAgreementQuery,
                    ];
                  },
                  skeleton: 'detail',
                },
              ),
            },
          ],
        },
        // The offer's contract to print or save as PDF (the offer screen's «دانلود PDF»).
        {
          path: 'contract/print',
          ...lazyPage(() => import('@/features/contract/OfferPrintPage'), ['contract', 'sales'], {
            data: async () => [(await import('@/features/contract/api')).offerDocumentQuery],
            skeleton: 'detail',
          }),
        },
        // Writing information forms. Design: canvas V6 sections 4 (SOP) and 5 (CV).
        {
          path: 'documents/sop',
          ...lazyPage(() => import('@/features/writing/SopFormPage'), ['writing', 'tickets'], {
            data: async () => [(await import('@/features/writing/api')).writingQuery('sop')],
            skeleton: 'form',
          }),
        },
        {
          path: 'documents/cv',
          ...lazyPage(() => import('@/features/writing/CvFormPage'), ['writing', 'tickets'], {
            data: async () => [(await import('@/features/writing/api')).writingQuery('cv')],
            skeleton: 'form',
          }),
        },
        // Design: canvas V8 "فرم‌های نگارش دیگر" (AppRecForm, AppProfForm).
        {
          path: 'documents/recommendation',
          ...lazyPage(
            () => import('@/features/writing/RecommendationFormPage'),
            ['writing', 'tickets'],
            {
              data: async () => [
                (await import('@/features/writing/api')).writingQuery('recommendation'),
              ],
              skeleton: 'form',
            },
          ),
        },
        {
          path: 'documents/pl',
          ...lazyPage(() => import('@/features/writing/PlFormPage'), ['writing', 'tickets'], {
            data: async () => [(await import('@/features/writing/api')).writingQuery('pl')],
            skeleton: 'form',
          }),
        },
        // PS and DS: the SOP form with their own questions (canvas V8 note), Django's
        // PersonalStatement and DiversityStatement.
        {
          path: 'documents/ps',
          ...lazyPage(() => import('@/features/writing/PsFormPage'), ['writing', 'tickets'], {
            data: async () => [(await import('@/features/writing/api')).writingQuery('ps')],
            skeleton: 'form',
          }),
        },
        {
          path: 'documents/ds',
          ...lazyPage(() => import('@/features/writing/DsFormPage'), ['writing', 'tickets'], {
            data: async () => [(await import('@/features/writing/api')).writingQuery('ds')],
            skeleton: 'form',
          }),
        },
        // Any other writing order: no form in the panel.
        {
          path: 'documents/:writing',
          element: <ComingSoonPage title="panels.applicant.nav.documents" />,
        },
        {
          path: 'contact',
          ...lazyPage(() => import('@/features/contact/ContactPage'), ['contact'], {
            data: () => [ON_SERVER.applicantPhoneStatus && phoneStatusQuery],
            skeleton: 'detail',
          }),
        },
        // Supervisor and writing tickets. Design: canvas V6 "تیکت‌ها" / "تیکت نگارش" (AppTickets).
        {
          path: 'tickets/*',
          // The thread comes from the list: its messages start as soon as the list arrives.
          loader: ({ params }) => {
            prefetchTickets(applicantTickets, params['*'] ?? '');
            return null;
          },
          ...lazyPage(() => import('./TicketsPage'), ['tickets'], { skeleton: 'chat' }),
        },
        {
          // An invoice from buying to what comes next: an instalment, a services purchase, a booked
          // session, a campaign, a seller's invoice. Design: canvas "Scorize Payment States".
          path: 'payments/:id',
          ...lazyPage(() => import('@/features/contract/PaymentPage'), ['contract'], {
            data: async ({ params }) => {
              const { paymentQuery } = await import('@/features/contract/api');
              const id = idParam(params.id);
              if (id !== null) prefetchCashBoxes(id);
              // A paid one lists the to-dos it left (the to-do box's list).
              return [id !== null && paymentQuery(id), ON_SERVER.activities && activitiesQuery];
            },
            skeleton: 'detail',
          }),
        },
        // «مالی» (in «بیشتر»): what is paid and left, the next instalment, every payment.
        ...(ON_SERVER.customerBilling
          ? [
              {
                path: 'billing',
                ...lazyPage(
                  () => import('@/features/contract/BillingPage'),
                  ['billing', 'contract'],
                  {
                    data: async () => {
                      const [{ billingQuery }, { contractQuery }] = await Promise.all([
                        import('@/features/contract/billing'),
                        import('@/features/contract/api'),
                      ]);
                      return [billingQuery, contractQuery];
                    },
                    skeleton: 'dashboard',
                  },
                ),
              },
            ]
          : []),
        // The open payments (canvas A3).
        {
          path: 'payments',
          ...lazyPage(() => import('@/features/contract/OpenPaymentsPage'), ['contract'], {
            data: async () => [(await import('@/features/contract/api')).openPaymentsQuery],
            skeleton: 'list',
          }),
        },
        // A campaign registered in the panel (canvas E1, E2); its form is the background form.
        {
          path: 'campaigns/:slug',
          ...lazyPage(() => import('@/features/contract/CampaignPage'), ['contract'], {
            data: async ({ params }) => {
              const { campaignQuery } = await import('@/features/contract/api');
              return [campaignQuery(params.slug ?? '')];
            },
            skeleton: 'detail',
          }),
        },
        { path: 'campaigns/:slug/form', element: <CampaignFormRedirect /> },
        { path: 'case', element: <CaseRedirect /> },
        // Design: canvas V6 section 9. Open with or without a contract.
        {
          path: 'services',
          ...lazyPage(() => import('@/features/services/ServicesPage'), ['services'], {
            data: async ({ request }) => {
              const { servicesQuery, academyQuery } = await import('@/features/services/api');
              return [
                new URL(request.url).searchParams.get('tab') === 'mine' && consultationsQuery,
                servicesQuery,
                academyQuery,
                writingOffersQuery,
                // The consultations shelf (a plain read on the page).
                ON_SERVER.bookingCalendar &&
                  firstCalendarQuery(weekStart(calendarKind(i18n.language))),
              ];
            },
            skeleton: 'dashboard',
          }),
          shouldRevalidate: (args) =>
            (args.nextUrl.searchParams.get('tab') === 'mine' &&
              args.currentUrl.searchParams.get('tab') !== 'mine') ||
            keepOnSearchChange(args),
        },
        // A bought package, an event. Design: canvas V6 section 13 (reached from services).
        {
          path: 'services/packages/:id',
          ...lazyPage(() => import('@/features/services/PackagePage'), ['services'], {
            data: async ({ params }) => {
              const { packageQuery, academyQuery } = await import('@/features/services/api');
              const id = idParam(params.id);
              // The store's list gives the course its cover.
              return [id !== null && packageQuery(id), academyQuery];
            },
            skeleton: 'detail',
          }),
        },
        // «اپلای و منتورشیپ دکترا»: the PhD mentorship landing the academy's self-apply opens
        // (design: the PhD mentorship canvas, third version).
        {
          path: 'services/self-apply',
          ...lazyPage(() => import('@/features/services/selfApply/SelfApplyPage'), ['services'], {
            data: async () => {
              const { selfApplyQuery } = await import('@/features/services/selfApply/api');
              return [selfApplyQuery];
            },
            skeleton: 'detail',
          }),
        },
        // One product of the store (design: artifact "Scorize product detail").
        {
          path: 'services/products/:id',
          ...lazyPage(() => import('@/features/services/ProductPage'), ['services'], {
            data: async ({ params }) => {
              const { productQuery } = await import('@/features/services/api');
              const id = idParam(params.id);
              return [id !== null && productQuery(id)];
            },
            skeleton: 'detail',
          }),
        },
        {
          path: 'services/events/:id',
          ...lazyPage(() => import('@/features/services/EventPage'), ['services'], {
            data: async ({ params }) => {
              const { eventQuery } = await import('@/features/services/api');
              const id = idParam(params.id);
              return [id !== null && eventQuery(id)];
            },
            skeleton: 'detail',
          }),
        },
        // The consultations pages are gone: the home lists every session and opens one over
        // itself. Old links (SMS, bookmarks) land there.
        { path: 'consultations', element: <Navigate to="/" replace /> },
        // Booking one on a week calendar (design: "Consultation Booking Design" canvas).
        ...(ON_SERVER.bookingCalendar
          ? [
              {
                path: 'consultations/book',
                ...lazyPage(() => import('@/features/consultations/BookPage'), ['booking'], {
                  data: () => [firstCalendarQuery(weekStart(calendarKind(i18n.language)))],
                  skeleton: 'board',
                }),
              },
            ]
          : []),
        { path: 'consultations/:id', element: <SessionRedirect /> },
        // The free Turkey application (no nav item: the guest home links to it). Canvas V7 section 3.
        ON_SERVER.turkey
          ? {
              path: 'turkey',
              ...lazyPage(() => import('@/features/turkey/TurkeyPage'), ['turkey'], {
                data: () => [turkeyQuery],
                skeleton: 'form',
              }),
            }
          : { path: 'turkey', element: <ComingSoonPage title="panels.applicant.nav.home" /> },
        // The admission-chance quiz's old address: the pathway finder replaced it (study routes carry the chance).
        { path: 'estimate', element: <Navigate to="/pathways" replace /> },
        // The pathway finder: a few questions, then the routes to work or live abroad that fit.
        ...(ON_SERVER.pathwayFinder
          ? [
              {
                path: 'pathways',
                ...lazyPage(() => import('@/features/pathways/FinderPage'), ['pathways'], {
                  data: () => [finderOptionsQuery, lastCheckQuery],
                  skeleton: 'form',
                }),
              },
            ]
          : []),
        // The tablet form (no nav item: the new-user home and the session card link to it).
        ON_SERVER.background
          ? {
              path: 'background',
              ...lazyPage(() => import('@/features/background/BackgroundPage'), ['journey'], {
                data: () => [backgroundQuery],
                skeleton: 'form',
              }),
            }
          : { path: 'background', element: <ComingSoonPage title="panels.applicant.nav.home" /> },
      ],
    },
  ],
};
