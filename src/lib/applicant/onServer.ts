/**
 * Applicant features whose Django endpoints haven't shipped yet (docs/backend-changes.md). The
 * panel doesn't offer them, rather than show a page or button that can only fail; set an entry to
 * true when its endpoint is live.
 */
export type ServerFeature =
  | 'ticketVoice'
  | 'callRequest'
  | 'turkey'
  | 'professorEmails'
  | 'webinarRegistration'
  | 'academyStore'
  | 'productPage'
  | 'gpaSave'
  | 'consultationInfo'
  | 'packages'
  | 'pathwayFinder'
  | 'pathwaysManagement'
  | 'reviewDocuments'
  | 'background'
  | 'start'
  | 'bookingCalendar'
  | 'writingOffers'
  | 'activities'
  | 'guestInterests'
  | 'foundersAssistant'
  | 'assistantOrganize'
  | 'customerTags'
  | 'leadSourceSettings'
  | 'mailServers'
  | 'messageCenter'
  | 'accessPage'
  | 'sellerReadyMessages'
  | 'livePhoneCalls'
  | 'mobileExtensions'
  | 'leadSearch'
  | 'customerSearch'
  | 'historySearch'
  | 'visitFollowUp'
  | 'eventTimes'
  | 'offerAgreement'
  | 'officeHours'
  | 'applicantPhoneStatus'
  | 'phoneTeams'
  | 'phoneExtensions'
  | 'phoneMenus'
  | 'phoneVoices'
  | 'phoneBreak'
  | 'teamBreaks'
  | 'attendance'
  | 'hr'
  | 'finance'
  | 'hrOnboarding'
  | 'hrAccountLookup'
  | 'marketing'
  | 'dayFollowUps'
  | 'clientServices'
  | 'contractsPage'
  | 'clientErrors'
  | 'siteHealth'
  | 'acquisition'
  | 'salesReport'
  | 'customerBilling'
  | 'salesSignCode'
  | 'instalmentShortcut'
  | 'selfApplyLanding';

const DEFAULTS: Record<ServerFeature, boolean> = {
  /**
   * The PhD mentorship landing at /services/self-apply (`GET /applicant/v1/self-apply/` and
   * `POST self-apply/questions/`, lang `feat/apply-phd-mentorship-landing`): the academy's
   * self-apply links and the home's self-apply banner open it. Deploy Django first (a new
   * `SaleLead.Cause`: `makemigrations user_profile` + `migrate`). Off: those links keep their old
   * targets.
   */
  selfApplyLanding: true,
  /** Voice messages in tickets: Django checks audio attachments (shamrad/lang `common/uploads.py`). */
  ticketVoice: true,
  /**
   * `POST /metrics/v1/errors/`: a crash in the panel's own code is logged on the server and its
   * error screen shows the support code (lang `claude/affectionate-pasteur-nq4ojb`,
   * docs/request-ids.md). Off: crashes show no code. Server errors show theirs either way.
   */
  clientErrors: true,
  siteHealth: true,
  acquisition: true,
  /**
   * «گزارش فروش» (lang docs/sales-report/PLAN.md): the manager's «گزارش» tab and the founders'
   * menu item, on `GET /sales/v1/manager/report/` and its `export/` (lang `feat/sales-report`).
   * Needs `makemigrations apply` + `migrate` (`Contract.terminated_at`); deploy Django first. Off:
   * no tab and no menu item.
   */
  salesReport: true,
  /**
   * The customer's «مالی» page in «بیشتر» (`finance/`, `finance/history/`, `finance/instalments/<id>/pay/`,
   * lang PR 494 `feat/applicant-finance-page`). Deploy Django first. Off: no menu item and no page.
   */
  customerBilling: true,
  /**
   * `GET /supervisor/v1/services/mine/`: the services a supervisor or visa expert owns (lang
   * `claude/ecstatic-edison-jzr50i`, docs/client-services.md phase 4), behind Django's
   * `SCORIZE_CLIENT_SERVICES`, and `scopes/` (phase 5). Off: no «خدمت‌های من» and «سرپرست‌ها» pages. The case page's services card and the
   * service conversations need no switch here: they show when Django sends them.
   */
  clientServices: true,
  /**
   * `GET /supervisor/v1/manager/contracts/`, `POST services/owners/` and `owners` on starting a
   * handoff (lang `claude/project-thread-5mu0c8`, docs/client-services.md «The contracts page»).
   * Off: the manager's first tab stays the new-cases page.
   */
  contractsPage: true,
  /**
   * `follow_up_on` (a day with no hour) on `POST /sales/v1/customers/<id>/contacts/` and
   * `leads/bulk/` (lang `claude/inspiring-dirac-6lpa16`). Off: the follow-up picker asks a time.
   * An older Django ignores the field and drops the follow-up, so deploy Django first.
   */
  dayFollowUps: true,
  /**
   * `GET /hr/v1/today|staff|moves|calendar|options/`: the HR panel's staff files, contracts, salary
   * history and joining and leaving checklists, key `can_manage_support_staff` (lang
   * `claude/project-thread-79hhr6`). Tasks: `?panel=hr`.
   */
  hr: true,
  /**
   * `api/finance/v1/`: the finance panel's receipt queue, bank deposits, received payments,
   * receiving accounts with the phones that forward bank SMS, and the bank-SMS templates
   * (lang `feat/finance-inputs`, finance phase 1). Deploy Django first and run its
   * `backfill_payment_method`, `mark_sellable_wallets` and `load_sms_templates` once. Off: no
   * finance panel.
   */
  finance: true,
  /**
   * OB1–OB8 `hr/v1/me/onboarding/…` and `hr/v1/staff/<id>/onboarding/…`: the new-hire form
   * (replaces the Porsline «ثبت اطلاعات فردی» link), HR's review of it and the invite to send, plus
   * `whoami.staff.onboarding` (lang `feature/hr-onboarding-form`). Needs
   * `makemigrations apply human_resource` + `migrate`; deploy Django first. Off: no form page, tab
   * or chips, and HR keeps sending the Porsline link.
   */
  hrOnboarding: true,
  /**
   * OB12 `GET /hr/v1/accounts/?phone=`: the new-staff dialog finds an existing account by its
   * mobile and fills the names and email (lang `feature/hr-onboarding-followups`, OB12–OB16).
   * Off: the dialog takes what HR types.
   */
  hrAccountLookup: true,
  /**
   * `GET /marketing/v1/today|calendar|attendance/` and tasks `?panel=marketing`: the marketing
   * panel, phase 1 (lang `claude/stoic-volta-ie4s9n`). Deploy Django first.
   */
  marketing: true,
  /**
   * `GET /attendance/v1/daily|summary|enrollments|…`: the office terminal's reports and the mapping
   * of its user numbers to staff, key `manage_attendance` (lang `attendance/`, branch `test`).
   */
  attendance: true,
  /**
   * `GET/PUT /sales/v1/calls/hours/`: the office line's hours on the sales manager's page, applied
   * to the PBX by the office worker (lang `claude/office-hours`).
   */
  officeHours: true,
  /** Applicant-safe status from the same PBX schedule. See docs/backend-changes.md. */
  applicantPhoneStatus: false,
  /** `GET/POST/PUT /sales/v1/calls/teams/`: the office line's teams (lang `claude/phone-teams`). */
  phoneTeams: true,
  /**
   * `GET /sales/v1/calls/extensions/`, `PUT extensions/<id>/desk/`, `POST extensions/<id>/mobile/`:
   * who has which desk phone and mobile extension, set by phone managers (lang `test`).
   */
  phoneExtensions: true,
  /** `GET/PUT /sales/v1/calls/menus/`: what each phone menu key does (lang `claude/phone-menus`). */
  phoneMenus: true,
  /** `GET /sales/v1/calls/voices/`, `POST voices/<id>/`: the menus' greetings (lang `claude/phone-voices`). */
  phoneVoices: true,
  /** `GET/PUT /sales/v1/calls/break/`: a seller's break from team calls (lang `claude/seller-break`). */
  phoneBreak: true,
  /** `GET /sales/v1/calls/breaks/`: who is on a break, on the manager's phone teams page (lang `test`). */
  teamBreaks: true,
  /**
   * S62 `GET /applicant/v1/offer/`: the contract offer waiting for the customer's agreement, on
   * the contract tab without a contract (lang `claude/project-thread-kr4w45`).
   */
  offerAgreement: true,
  /**
   * S56 `GET /sales/v1/leads/search/?q=`: the customer picker's light search (lang
   * `claude/project-thread-45w72o`). Off: the picker searches with the leads list as before.
   */
  leadSearch: true,
  /**
   * S79: a meeting at the office is the customer's follow-up there (lang
   * `claude/sharp-wozniak-kn8ht5`). The customer's tasks name their meeting (`visit`), and a
   * follow-up with a meeting ahead is moved only by the meeting (409 `visit`). On: the contact log
   * shows the meeting as the next step, and the follow-up window offers a call or a meeting.
   */
  visitFollowUp: true,
  /**
   * S80 `PATCH /sales/v1/visits/<id>/ {starts_at, minutes}`, `follow_up_minutes` on `leads/bulk/`
   * and `minutes` on the calendar's calls (lang `claude/admiring-fermat-gqxstn`): the calendar
   * changes a follow-up call's or an office meeting's start and end. Off: calls stay 15 minutes and
   * meetings an hour, moved only by dragging or the follow-up window.
   */
  eventTimes: true,
  /**
   * S63 `GET /sales/v1/customers/search/?q=` and `POST customers/<id>/take/`: the leads page's
   * search in every customer, like the old CRM's (lang `claude/pensive-dirac-ekeuff`).
   */
  customerSearch: true,
  /**
   * S78 `GET /sales/v1/customers/<id>/history/?q=`: search inside one customer's history (contact
   * notes and summaries, lead descriptions, sessions, visits, payments). Off until Django has it:
   * the search box isn't shown, since an old server would answer the whole history.
   */
  historySearch: true,
  /** Seller PBX snapshots from the signed office bridge at /sales/v1/calls/. */
  livePhoneCalls: true,
  /** A staff member's softphone login at /sales/v1/calls/mobile/ (every team); on once the office worker runs. */
  mobileExtensions: true,
  /** H29 `POST call-request/`. */
  callRequest: true,
  /** H30–H35 `turkey/…` with H75 (review per upload): the Turkey page and the documents tab's Turkey start. */
  turkey: false,
  /** H7 `GET professor-emails/`. */
  professorEmails: true,
  /** H37 `POST services/webinars/<id>/register/`. */
  webinarRegistration: true,
  /**
   * The academy's store: `GET /applicant/v1/academy/` (products, coming events, «خبرم کن»),
   * `academy/products/<id>/buy/` and `academy/notify/<topic>/` (lang PR 502, docs/academy.md;
   * needs `makemigrations product` + `migrate`). Off: the store shows consultations, writing and
   * the GPA calculator only.
   */
  academyStore: true,
  /**
   * A product's own page in the academy: `GET academy/products/<id>/` and its `comments/` (lang
   * docs/academy.md). Off: the store's «مشاهده» opens the product on the main site.
   */
  productPage: true,
  /** H38 `PUT services/gpa/`. */
  gpaSave: true,
  /** H41 `PUT consultations/<id>/info/`. */
  consultationInfo: true,
  /** H42, H43 `services/packages/<id>/` and its review. */
  packages: true,
  /**
   * `applicant/v1/pathways/` (+ `goal`, `summary`, `tip`, `duration`, `cost`): the simple pathway
   * finder, fewest questions to the first country (needs `makemigrations pathways` + `migrate`).
   */
  pathwayFinder: true,
  /** `staff/v1/pathways/`: migration pathways in sales and marketing management. */
  pathwaysManagement: true,
  /** H59 `review-documents/`: files sent for a free review (scorize-revolution `claude/project-thread-aylffr`). */
  reviewDocuments: true,
  /** H60 `background/`: the tablet form. */
  background: true,
  /**
   * H63, H64 `start/` and `consultations/book/`: free times, prices and the seller on the new-user
   * home (scorize-revolution `claude/project-thread-ri6qn8`). Off: the home offers what it did before.
   */
  start: true,
  /** H66 `consultations/calendar/`: every bookable type and its times, for the booking page. */
  bookingCalendar: true,
  /**
   * H67 `writing-offers/` and `writing/<kind>/start/`: the new user's documents tab, writing forms
   * before paying (scorize-revolution `claude/project-thread-7rn4r9`). Off: the tab stays a locked
   * preview without a contract.
   */
  writingOffers: true,
  /**
   * AC1–AC7 `activities/`: the to-do box on every page (supervisor asks, surveys, purchase tasks).
   * Supervisor surveys are asked in the box instead of as a gate.
   */
  activities: true,
  /**
   * H70, H71 `research-interests/profile/`: research interests before a case, with how many
   * professors work on them (scorize-revolution `feature/guest-research-interests`). Off: the
   * applications tab without a contract doesn't ask for them.
   */
  guestInterests: true,
  /**
   * AI1–AI5 `api/ai/v1/`: the founders' analysis assistant and its panel (scorize-revolution #34,
   * with migrations and the `celery_ai` worker). Off: nobody gets the founders panel. On since the
   * ArvanCloud AI gateway (ai.scorize.com) serves its models in production.
   */
  foundersAssistant: true,
  /**
   * AI7 `PATCH conversations/<id>/`: rename and pin the assistant's conversations
   * (scorize-revolution `claude/project-thread-9zyigw`, needs `makemigrations ai` + `migrate`
   * for `Conversation.pinned_at`). Off: the history list has no pin or rename buttons.
   */
  assistantOrganize: true,
  /**
   * S49 `sales/v1/tags/`, `customers/<id>/tags/`, `manager/tags/`: customer tags in the sales
   * panel (scorize-revolution `claude/project-thread-om4prp`, needs `makemigrations user_profile`
   * + `migrate`, deployed together with this panel). Off: pages don't preload the tag list or
   * offer the manager's tags page; the chips and filter still follow each answer's `supports.tags`.
   */
  customerTags: true,
  // The sales manager's «منبع‌های لید» (lang api/sales/v1/manager/sources/, SystemSourceName).
  leadSourceSettings: true,
  /**
   * MS1–MS8 `api/mail/v1/` and `cases/<id>/bot/settings/`: the managers' mail page (our mail
   * servers, applicant mailboxes, the email bot's rules) and each case's bot settings
   * (scorize-revolution #40, needs migrations, the `mail_admin_key` secret and `mail-admin` on each
   * mail server). Off: no mail page, and the case's bot bar has no settings. Deploy the panel with
   * it only after the backend.
   */
  mailServers: true,
  /**
   * `api/messages/v1/`: the messages section (automatic messages, ready messages for sellers and
   * tickets) and the ticket composer's ready replies (scorize-revolution `user_profile`
   * NotificationText / MessageChange, needs `makemigrations user_profile` + `migrate`). Off: no
   * messages tab in management and no ready replies in tickets. Deploy the panel with it only after
   * the backend.
   */
  messageCenter: true,
  /**
   * `api/access/v1/`: management > access (superusers): every key, groups of keys, who holds what
   * (`user_profile.AccessChange`, needs `makemigrations user_profile` + `migrate`). Off: no access
   * tab; keys are given in Django admin.
   */
  accessPage: true,
  /**
   * `sales/v1/ready-messages/`: a seller's own ready messages, made in settings and offered on
   * their customer pages (WhatsApp's picker, the contact log) before management's
   * (`MessageTemplate.owner`, needs `makemigrations user_profile` + `migrate`). Off: no settings card.
   */
  sellerReadyMessages: true,
  /**
   * `sales/v1/customers/<id>/agreement/sign/code/` and `…/sign/` (docs/backend-changes.md, contract
   * and instalments CI1): the seller texts the customer the signing code and types it in while they
   * sit together. Off: a seller who picks the code waits for the customer to sign in their panel.
   */
  salesSignCode: false,
  /**
   * `sales/v1/instalments/<id>/transfer/` and `wallets[].shortcut` (CI2): a card transfer of an
   * exact amount, matched from the bank's SMS for two days. Off: a card transfer is recorded with
   * the customer's receipt.
   */
  instalmentShortcut: false,
};

/**
 * Entries one build turns on, from `VITE_SERVER_FEATURES` (comma-separated names, e.g.
 * "clientServices"): use after the matching Django endpoint is live on the target environment.
 */
function buildFeatures(list: string | undefined): Partial<Record<ServerFeature, boolean>> {
  const names = (list ?? '').split(',').map((name) => name.trim());
  return Object.fromEntries(names.filter((name) => name in DEFAULTS).map((name) => [name, true]));
}

export const ON_SERVER: Readonly<Record<ServerFeature, boolean>> = {
  ...DEFAULTS,
  ...buildFeatures(import.meta.env.VITE_SERVER_FEATURES),
};
