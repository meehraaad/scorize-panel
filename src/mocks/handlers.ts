import { workflowHandlers, resetWorkflowMocks } from './workflow';
import { destinationHandlers, resetDestinationMocks } from './destinations';
import { calculatorHandlers, resetCalculatorMocks } from './calculators';
import { http, HttpResponse } from 'msw';
import { assessmentHandlers, resetAssessmentMocks } from './assessments';
import { voiceHandlers, resetVoiceMocks } from './voice';
import type { SessionUser } from '@/lib/auth/session';
import { accountHandlers, resetAccountMocks } from './account';
import { activityHandlers, resetActivityMocks } from './activities';
import { applicantHandlers, resetApplicantMocks } from './applicant';
import { billingHandlers } from './billing';
import { assistantHandlers, resetAssistantMocks } from './assistant';
import { contractsHandlers } from './contracts';
import { handoffHandlers, resetHandoffMocks } from './handoff';
import { mailHandlers, resetMailMocks } from './mail';
import { attendanceHandlers, resetAttendanceMocks } from './attendance';
import { financeHandlers, resetFinanceMocks } from './finance';
import { cashHandlers, openHandovers, resetCashMocks } from './financeCash';
import { flowHandlers, resetFlowMocks } from './financeFlow';
import { financeBoardHandlers, resetFinanceBoardMocks } from './financeBoard';
import { financeNextHandlers, resetFinanceNextMocks } from './financeNext';
import { resetSettingsMocks, settingsHandlers } from './financeSettings';
import { openExplanations, outgoingHandlers, resetOutgoingMocks } from './financeOutgoing';
import { hrHandlers, openFormStatus, resetHrMocks } from './hr';
import { marketingHandlers } from './marketing';
import { leadSourceHandlers, resetLeadSourceMocks } from './leadSources';
import { resetSelfApplyMocks, selfApplyHandlers } from './selfApply';
import { marketingBoardHandlers, resetMarketingBoardMocks } from './marketingBoard';
import { hrPayHandlers, resetHrPayMocks } from './hrPay';
import { messagesHandlers, resetMessagesMocks } from './messages';
import { pathwayHandlers, resetPathwayMocks } from './pathways';
import { accessHandlers, resetAccessMocks } from './access';
import { clientErrorHandlers } from './clientErrors';
import { telemetryHandlers } from './telemetry';
import { resetSalesMocks, salesHandlers } from './sales';
import { agreementHandlers, resetAgreementMocks } from './agreement';
import { salesCustomerHandlers } from './salesCustomer';
import { managerHandlers, resetManagerMocks } from './salesManager';
import { salesReportHandlers } from './salesReport';
import { resetSupervisorMocks, supervisorHandlers } from './supervisor';
import { resetTaskMocks, taskHandlers } from './tasks';
import { executiveHandlers, resetExecutiveMocks } from './executive';
import { storage } from './session';
import { phoneCallHandlers, resetPhoneMocks } from './phoneCalls';
import { resetSessionSummaries, sessionSummaryHandlers } from './sessionSummaries';
import { resetWriterMocks, writerHandlers } from './writer';
import { salesStaffHandlers } from './salesStaff';
import { resetTagMocks, tagHandlers } from './salesTags';
import { consultationTypeHandlers, resetConsultationTypeMocks } from './salesConsultationTypes';
import { taskReactionHandlers } from './taskReactions';
import { resetStaffMocks, staffHandlers } from './staff';
import { boardHandlers, resetBoardMocks } from './boards';

/**
 * Fake Django for the integration tests (src/test/server.ts); the app itself always talks to Django.
 * Mirrors the real behaviour of user_profile/authentication/views.py, including the session-held
 * login state and the response `code`s. When an endpoint ships or changes, mirror it here.
 *
 * Mock accounts (SMS code 123456, password password123):
 *   09120000000 / sara.ahmadi@scorize.local    applicant only
 *   09120000001 / maryam.kazemi@scorize.local  staff: supervisor + writer (panel switcher); her
 *                                               cases and tasks: src/mocks/supervisor.ts, her
 *                                               writing orders: src/mocks/writer.ts; assigns new
 *                                               cases (src/mocks/handoff.ts)
 *   09120000002 / nima.rostami@scorize.local   staff: sales only (no switcher)
 *   09120000003 / reza.kamrani@scorize.local   staff: sales manager (sales panel + manager section)
 *   09120000004 / bahar.nouri@scorize.local    founder (group Founders): the founders panel's
 *                                               assistant (src/mocks/assistant.ts)
 *   09120000005 / amir.abedi@scorize.local     superuser: every panel; the messages section's
 *                                               keys and access page (src/mocks/messages.ts); the attendance section
 *                                               (src/mocks/attendance.ts); the HR panel (src/mocks/hr.ts)
 *   09120000006 / elham.nouri@scorize.local    marketing team: the marketing panel (src/mocks/marketing.ts)
 *   09120000007 / fatemeh.sadeghi@scorize.local finance reviewer: the finance panel's receipts and
 *                                               received list (src/mocks/finance.ts)
 *   09120000008 / maryam.sadeghi@scorize.local seller holding two bank accounts, no finance key: two
 *                                               withdrawals wait for her answer (the popup,
 *                                               src/mocks/financeOutgoing.ts), and $2,000 handed
 *                                               to her waits for her to accept (src/mocks/financeCash.ts)
 */

export const MOCK_OTP = '123456';
const MOCK_PASSWORD = 'password123';

interface MockUser extends SessionUser {
  password: string;
}

const customer = {
  staff: null,
  is_superuser: false,
  permissions: [],
  group_permissions: [],
  applicant: null,
  is_country_supervisor: false,
};
/** Each login starts with no saved panel (whoami R6); `PATCH workspace/` changes it. */
const workspace = () => ({ last_workspace: null, workspace_mode: 'last' as const });

const users: MockUser[] = [
  {
    id: 1,
    first_name: 'سارا',
    last_name: 'احمدی',
    email: 'sara.ahmadi@scorize.local',
    phone_number: '09120000000',
    password: MOCK_PASSWORD,
    ...customer,
    ...workspace(),
    applicant: {
      contract_status: 'active',
      accepted_the_terms: true,
      has_admission_features: true,
      has_visa_features: false,
      has_writing_features: true,
    },
  },
  {
    // Staff with two roles: executive team (supervisor panel) + SOP writer (writer panel).
    id: 2,
    first_name: 'مریم',
    last_name: 'کاظمی',
    email: 'maryam.kazemi@scorize.local',
    phone_number: '09120000001',
    password: MOCK_PASSWORD,
    executive_panel: true,
    staff: { id: 7, full_name: 'مریم کاظمی', team: 1, is_active: true },
    applicant: null,
    is_country_supervisor: false,
    ...workspace(),
    is_superuser: false,
    // Writes SOPs (and personal statements) and CVs: the writer panel.
    permissions: [
      { codename: 'can_write_sop' },
      { codename: 'can_write_ps' },
      { codename: 'can_write_cv' },
      // Hands new cases to supervisors (the supervisor panel's "New cases").
      { codename: 'can_assign_supervisor' },
      // Manages the applicants' mailboxes and the bot rules (the supervisor panel's mail page).
      { codename: 'manage_mailboxes' },
    ],
    group_permissions: [],
  },
  {
    // One work panel: goes straight to it, no switcher.
    id: 3,
    first_name: 'نیما',
    last_name: 'رستمی',
    email: 'nima.rostami@scorize.local',
    phone_number: '09120000002',
    password: MOCK_PASSWORD,
    staff: { id: 8, full_name: 'نیما رستمی', team: 0, is_active: true },
    applicant: null,
    is_country_supervisor: false,
    ...workspace(),
    is_superuser: false,
    permissions: [],
    group_permissions: [],
  },
  {
    // Sales manager: the sales panel with its manager section.
    id: 4,
    first_name: 'رضا',
    last_name: 'کامرانی',
    email: 'reza.kamrani@scorize.local',
    phone_number: '09120000003',
    password: MOCK_PASSWORD,
    staff: { id: 9, full_name: 'رضا کامرانی', team: 0, is_active: true },
    applicant: null,
    is_country_supervisor: false,
    ...workspace(),
    is_superuser: false,
    permissions: [{ codename: 'can_assign_to_seller' }],
    group_permissions: [],
  },
  {
    // A partner: the Founders group gives the analysis assistant (the founders panel).
    id: 5,
    first_name: 'بهار',
    last_name: 'نوری',
    email: 'bahar.nouri@scorize.local',
    phone_number: '09120000004',
    password: MOCK_PASSWORD,
    ...customer,
    ...workspace(),
    group_permissions: [
      { name: 'Founders', permissions: [{ codename: 'use_founders_assistant' }] },
    ],
  },
  {
    // A superuser: every panel, and the messages section with its access page.
    id: 6,
    first_name: 'امیر',
    last_name: 'عابدی',
    email: 'amir.abedi@scorize.local',
    phone_number: '09120000005',
    password: MOCK_PASSWORD,
    staff: { id: 10, full_name: 'امیر عابدی', team: 3, is_active: true },
    applicant: null,
    is_country_supervisor: false,
    ...workspace(),
    is_superuser: true,
    permissions: [],
    group_permissions: [],
  },
  {
    // The marketing team: the marketing panel only (src/mocks/marketing.ts).
    id: 7,
    first_name: 'الهام',
    last_name: 'نوری',
    email: 'elham.nouri@scorize.local',
    phone_number: '09120000006',
    password: MOCK_PASSWORD,
    staff: { id: 11, full_name: 'الهام نوری', team: 2, is_active: true },
    applicant: null,
    is_country_supervisor: false,
    ...workspace(),
    is_superuser: false,
    permissions: [],
    group_permissions: [],
  },
  {
    // Finance: reviews receipts and reads the received list, no account keys (src/mocks/finance.ts).
    id: 8,
    first_name: 'فاطمه',
    last_name: 'صادقی',
    email: 'fatemeh.sadeghi@scorize.local',
    phone_number: '09120000007',
    password: MOCK_PASSWORD,
    staff: { id: 30, full_name: 'فاطمه صادقی', team: 3, is_active: true },
    applicant: null,
    is_country_supervisor: false,
    ...workspace(),
    is_superuser: false,
    permissions: [
      { codename: 'can_review_payment_receipt' },
      { codename: 'can_generate_payment_reports' },
    ],
    group_permissions: [],
  },
  {
    // A new hire on the support team (src/mocks/hr.ts: Bahar Niko, staff 3, joining today): no
    // work panel yet; her personal details form is open (whoami `staff.onboarding`, OB5).
    id: 603,
    first_name: 'بهار',
    last_name: 'نیکو',
    email: null,
    phone_number: '09121000003',
    password: MOCK_PASSWORD,
    staff: { id: 3, full_name: 'بهار نیکو', team: 4, is_active: true },
    applicant: null,
    is_country_supervisor: false,
    ...workspace(),
    is_superuser: false,
    permissions: [],
    group_permissions: [],
  },
  {
    // A seller who holds the office's bank accounts and has no finance key: the withdrawals the
    // bank texted about wait for her answer (src/mocks/financeOutgoing.ts, the popup).
    id: 611,
    first_name: 'مریم',
    last_name: 'صادقی',
    email: 'maryam.sadeghi@scorize.local',
    phone_number: '09120000008',
    password: MOCK_PASSWORD,
    staff: { id: 40, full_name: 'مریم صادقی', team: 0, is_active: true },
    applicant: null,
    is_country_supervisor: false,
    ...workspace(),
    is_superuser: false,
    permissions: [],
    group_permissions: [],
  },
  {
    // A seller with the own-expense key who holds the petty-cash account: he books and sees
    // expenses only on it (src/mocks/financeOutgoing.ts).
    id: 612,
    first_name: 'سینا',
    last_name: 'کاظمی',
    email: 'sina.kazemi@scorize.local',
    phone_number: '09120000009',
    password: MOCK_PASSWORD,
    staff: { id: 41, full_name: 'سینا کاظمی', team: 0, is_active: true },
    applicant: null,
    is_country_supervisor: false,
    ...workspace(),
    is_superuser: false,
    permissions: [{ codename: 'can_manage_expense' }],
    group_permissions: [],
  },
];

// Server-side login state (Django keeps this in the session).
let flow: { email?: string; phone?: string; otpSentAt?: number; tries: number } | null = null;

const code = (value: number, status = 200, extra: object = {}) =>
  HttpResponse.json({ code: value, ...extra }, { status });

const publicUser = ({ password: _password, ...user }: MockUser): SessionUser => user;

/**
 * whoami's `staff.onboarding` (the user's own open new-hire form, from the HR mocks, OB5) and
 * `staff.explanations` (withdrawals of the accounts they hold waiting for an answer, finance) and
 * `staff.handovers` (cash handed to them waiting for them to accept, finance).
 */
const withForm = (user: SessionUser): SessionUser =>
  user.staff
    ? {
        ...user,
        staff: {
          ...user.staff,
          onboarding: openFormStatus(user.staff.id),
          explanations: openExplanations(user.staff.id),
          handovers: openHandovers(user.staff.id),
        },
      }
    : user;

const login = (user: MockUser) => {
  storage.set(user.id);
  flow = null;
  return code(17, 200, { id: user.id, credit: 0 });
};

const AUTH = '/profile/authentication';
// Each account's executive panel flag as seeded, put back after a test changes it.
const executivePanels = new Map(users.map((user) => [user.id, user.executive_panel]));

export const handlers = [
  ...boardHandlers,
  ...assessmentHandlers,
  ...workflowHandlers,
  ...destinationHandlers,
  ...calculatorHandlers,
  ...phoneCallHandlers,
  ...sessionSummaryHandlers,
  ...activityHandlers,
  http.get('/api/profile/auth/v1/whoami/', () => {
    const user = users.find((candidate) => candidate.id === storage.get());
    return user
      ? HttpResponse.json(withForm(publicUser(user)))
      : HttpResponse.json(
          { detail: 'Authentication credentials were not provided.' },
          { status: 403 },
        );
  }),

  // The panel's choice of what opens after login (R6).
  http.patch('/api/profile/auth/v1/workspace/', async ({ request }) => {
    const user = users.find((candidate) => candidate.id === storage.get());
    if (!user) return HttpResponse.json({ detail: 'Not logged in.' }, { status: 403 });
    const change = (await request.json()) as Pick<SessionUser, 'last_workspace' | 'workspace_mode'>;
    Object.assign(user, change);
    return HttpResponse.json({
      last_workspace: user.last_workspace,
      workspace_mode: user.workspace_mode,
    });
  }),

  // Only sets the CSRF cookie (A9).
  http.get(
    '/api/profile/auth/v1/csrf/',
    () =>
      new HttpResponse(null, {
        status: 204,
        headers: { 'Set-Cookie': 'csrftoken=mock-csrf; Path=/' },
      }),
  ),

  http.post('/api/profile/auth/v1/logout/', () => {
    storage.set(null);
    resetApplicantMocks();
    resetAccountMocks();
    resetSalesMocks();
    resetAgreementMocks();
    resetAgreementMocks();
    resetVoiceMocks();
    resetTagMocks();
    resetConsultationTypeMocks();
    resetTaskMocks();
    resetBoardMocks();
    resetManagerMocks();
    resetHandoffMocks();
    resetWriterMocks();
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(`${AUTH}/begin/`, async ({ request }) => {
    const body = (await request.json()) as { phone_number?: string; email?: string };
    if (!body.phone_number === !body.email) return code(5, 400, { errors: {} });
    flow = {
      tries: 0,
      ...(body.phone_number ? { phone: body.phone_number } : { email: body.email ?? '' }),
    };
    const user = users.find((candidate) =>
      body.phone_number
        ? candidate.phone_number === body.phone_number
        : candidate.email === body.email,
    );
    if (!user) return code(8, 404);
    return code(body.phone_number ? 9 : 10);
  }),

  http.post(`${AUTH}/send-otp/`, () => {
    if (!flow) return code(3, 400);
    if (!flow.phone) return code(4, 400, { required_method: 0 });
    if (flow.otpSentAt && Date.now() - flow.otpSentAt < 100_000) return code(12, 429);
    flow.otpSentAt = Date.now();
    flow.tries = 0;
    console.info(`[mock] SMS code for ${flow.phone}: ${MOCK_OTP}`);
    return code(13, 201);
  }),

  // The code by email (Django `send-email-otp/`): to the account of the phone number being logged into.
  http.post(`${AUTH}/send-email-otp/`, () => {
    if (!flow) return code(3, 400);
    const user = users.find((candidate) => candidate.phone_number === flow?.phone);
    if (!user) return code(8, 404);
    if (!user.email) return code(4, 400, { required_method: 1 });
    flow.otpSentAt = Date.now();
    flow.tries = 0;
    const [name = '', domain = ''] = user.email.split('@');
    return code(13, 201, { email: `${name.slice(0, 2)}•••@${domain}` });
  }),

  http.post(`${AUTH}/otp/`, async ({ request }) => {
    if (!flow) return code(3, 400);
    if (!flow.phone) return code(4, 400, { required_method: 0 });
    const { otp } = (await request.json()) as { otp?: string };
    if (++flow.tries > 5) return code(15, 429);
    if (!flow.otpSentAt) return code(14, 404);
    if (otp !== MOCK_OTP) return code(16, 403);
    const user = users.find((candidate) => candidate.phone_number === flow?.phone);
    return user ? login(user) : code(8, 404);
  }),

  http.post(`${AUTH}/password/`, async ({ request }) => {
    if (!flow) return code(3, 400);
    if (!flow.email) return code(4, 400, { required_method: 1 });
    const { password } = (await request.json()) as { password?: string };
    const user = users.find((candidate) => candidate.email === flow?.email);
    if (!user) return code(8, 404);
    return user.password === password ? login(user) : code(11, 403);
  }),

  http.post(`${AUTH}/pre-registration-check/`, async ({ request }) => {
    if (!flow) return code(3, 400);
    const body = (await request.json()) as { email: string; phone_number: string };
    const errors: Record<string, string[]> = {};
    if (users.some((user) => user.email === body.email)) errors.email = ['duplicate'];
    if (users.some((user) => user.phone_number === body.phone_number))
      errors.phone_number = ['duplicate'];
    if (Object.keys(errors).length) return code(5, 400, { errors });
    // Like Django: keep the identifier stored by begin/, fill in the other one.
    flow.email ??= body.email;
    flow.phone ??= body.phone_number;
    return code(2);
  }),

  http.post(`${AUTH}/registration/`, async ({ request }) => {
    if (!flow) return code(3, 400);
    if (!flow.phone || !flow.email) return code(4, 400);
    const body = (await request.json()) as { otp?: string; first_name: string; last_name: string };
    if (++flow.tries > 5) return code(15, 429);
    if (!flow.otpSentAt) return code(14, 404);
    if (body.otp !== MOCK_OTP) return code(16, 403);
    const user: MockUser = {
      id: users.length + 1,
      first_name: body.first_name,
      last_name: body.last_name,
      email: flow.email,
      phone_number: flow.phone,
      password: MOCK_PASSWORD,
      ...customer,
      ...workspace(),
    };
    users.push(user);
    return login(user);
  }),

  http.post(`${AUTH}/begin-password-reset/`, () => {
    if (!flow) return code(3, 400);
    if (!flow.email) return code(4, 400, { required_method: 1 });
    return code(18, 201);
  }),

  http.post(`${AUTH}/password-reset/`, async ({ request }) => {
    const body = (await request.json()) as {
      token?: string;
      password?: string;
      password_confirmation?: string;
    };
    if (body.token !== '00000000-0000-0000-0000-000000000000') return code(20, 404);
    if (!body.password || body.password !== body.password_confirmation || body.password.length < 8)
      return code(5, 400, { errors: { password: ['invalid'] } });
    return code(21);
  }),

  // Django's existing staff API first: the sales endpoints below are computed from its records.
  ...staffHandlers,
  // Reactions for every panel's tasks, before the sellers' generic task actions.
  ...taskReactionHandlers,
  ...tagHandlers,
  ...consultationTypeHandlers,
  ...salesStaffHandlers,
  ...voiceHandlers,
  ...applicantHandlers,
  ...billingHandlers,
  ...accountHandlers,
  ...salesHandlers,
  ...salesCustomerHandlers,
  ...agreementHandlers,
  ...managerHandlers,
  ...salesReportHandlers,
  ...taskHandlers,
  ...supervisorHandlers,
  ...handoffHandlers,
  ...contractsHandlers,
  ...writerHandlers,
  ...executiveHandlers,
  ...assistantHandlers,
  ...mailHandlers,
  ...messagesHandlers,
  ...pathwayHandlers,
  ...accessHandlers,
  ...clientErrorHandlers,
  ...telemetryHandlers,
  ...attendanceHandlers,
  ...hrHandlers,
  ...marketingHandlers,
  ...marketingBoardHandlers,
  ...leadSourceHandlers,
  ...selfApplyHandlers,
  ...hrPayHandlers,
  ...financeHandlers,
  ...outgoingHandlers,
  ...flowHandlers,
  ...cashHandlers,
  ...settingsHandlers,
  ...financeBoardHandlers,
  ...financeNextHandlers,
];

/** Test helper: forget the mock login session and server-side flow. */
export function resetMockSession() {
  resetFinanceMocks();
  resetOutgoingMocks();
  resetFlowMocks();
  resetCashMocks();
  resetSettingsMocks();
  resetFinanceBoardMocks();
  resetFinanceNextMocks();
  resetExecutiveMocks();
  resetAssessmentMocks();
  resetWorkflowMocks();
  resetCalculatorMocks();
  resetDestinationMocks();
  resetPhoneMocks();
  resetSessionSummaries();
  resetActivityMocks();
  storage.set(null);
  flow = null;
  for (const user of users) {
    Object.assign(user, workspace());
    const executive = executivePanels.get(user.id);
    if (executive === undefined) delete user.executive_panel;
    else user.executive_panel = executive;
  }
  resetApplicantMocks();
  resetAccountMocks();
  resetSalesMocks();
  resetAgreementMocks();
  resetVoiceMocks();
  resetTagMocks();
  resetConsultationTypeMocks();
  resetTaskMocks();
  resetBoardMocks();
  resetManagerMocks();
  resetSupervisorMocks();
  resetHandoffMocks();
  resetWriterMocks();
  resetStaffMocks();
  resetAssistantMocks();
  resetMailMocks();
  resetMessagesMocks();
  resetPathwayMocks();
  resetAccessMocks();
  resetAttendanceMocks();
  resetHrMocks();
  resetMarketingBoardMocks();
  resetLeadSourceMocks();
  resetSelfApplyMocks();
  resetHrPayMocks();
}

type Workspace = Pick<SessionUser, 'last_workspace' | 'workspace_mode'>;

/** Test helper: what a mock account saved as its panel after login (whoami R6). */
export function mockWorkspace(id: number): Workspace {
  const user = users.find((candidate) => candidate.id === id);
  return {
    last_workspace: user?.last_workspace ?? null,
    workspace_mode: user?.workspace_mode ?? 'last',
  };
}

/** Test helper: a mock account's saved panel choice, as if set on another device. */
export function setMockWorkspace(id: number, change: Partial<Workspace>) {
  const user = users.find((candidate) => candidate.id === id);
  if (user) Object.assign(user, change);
}

/**
 * Test helper: an account without the executive panel (whoami `executive_panel` false), so its case
 * files stay in the supervisor panel instead of opening the customer's page there.
 */
export function withoutExecutivePanel(id: number) {
  const user = users.find((candidate) => candidate.id === id);
  if (user) user.executive_panel = false;
}
