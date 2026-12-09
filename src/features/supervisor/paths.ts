import { ON_SERVER } from '@/lib/applicant/onServer';

/**
 * Router paths of the supervisor panel's pages. The panel lives at /supervisor
 * (src/panels/supervisor); features can't import panels, so the root is repeated here.
 */
export const SUPERVISOR_ROOT = '/supervisor';

export const supervisorPath = (to = '') => (to ? `${SUPERVISOR_ROOT}/${to}` : SUPERVISOR_ROOT);

/**
 * The executive management section of the executive panel (/executive/manager): the supervisor
 * manager's pages (`can_assign_supervisor`) and the mail servers (`manage_mailboxes`). It moved here
 * from the supervisor panel, which is to go; its old addresses redirect.
 */
export const MANAGER_ROOT = '/executive/manager';

/** Sub-tabs of the executive management section; 'new' is its first page. */
export type ManagerSection =
  'new' | 'report' | 'cases' | 'team' | 'move' | 'services' | 'scopes' | 'kinds' | 'mail';

export const managerPath = (section: ManagerSection = 'new') =>
  `${MANAGER_ROOT}${section === 'new' ? '' : `/${section}`}`;

/** Tabs of a case file; '' is the overview. */
export type CaseTab = '' | 'documents' | 'applications' | 'tickets' | 'activity';

export const casePath = (id: number, tab: CaseTab = '') =>
  `${SUPERVISOR_ROOT}/files/${String(id)}${tab ? `/${tab}` : ''}`;

/** One service's tab of a case file (SVC9): its owner, conversation, stages and tool. */
export const servicePath = (id: number, service: number) =>
  `${SUPERVISOR_ROOT}/files/${String(id)}/services/${String(service)}`;

/** The list of every case, optionally on one stage or with the email bot on or off. */
export const casesPath = (stage?: string, bot?: 'on' | 'off') => {
  const query = new URLSearchParams();
  if (stage) query.set('stage', stage);
  if (bot) query.set('bot', bot);
  const search = query.toString();
  return `${SUPERVISOR_ROOT}/files${search ? `?${search}` : ''}`;
};

/**
 * The manager's cases, optionally one supervisor's (`none`: the started cases with nobody): on
 * «قراردادها» (`?supervisor=`), which replaced «پرونده‌های تیم»; the old page while it is off.
 */
export const teamCasesPath = (supervisor?: number | 'none') =>
  `${managerPath(ON_SERVER.contractsPage ? 'new' : 'cases')}${supervisor === undefined ? '' : `?supervisor=${String(supervisor)}`}`;

/** «تیم» with one person's card in view (`?focus=`); `?person=` would open their move. */
export const teamPersonPath = (person: number) => `${managerPath('team')}?focus=${String(person)}`;

/** «قراردادها» on one lane (`unowned`: the started cases with a service nobody owns). */
export const contractsLanePath = (lane: 'new' | 'unowned' | 'active') =>
  `${managerPath()}?lane=${lane}`;

/**
 * A customer's work desk in the executive panel (`/executive/customers/<user>/desk`); features
 * can't import panels, so the address is repeated here. `from`: the page to go back to.
 */
export const customerDeskPath = (user: number, from?: string) =>
  `/executive/customers/${String(user)}/desk${from ? `?${new URLSearchParams({ from }).toString()}` : ''}`;
