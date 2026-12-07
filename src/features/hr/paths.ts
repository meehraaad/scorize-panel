/**
 * Router paths of the HR panel's pages. The panel lives at /hr (src/panels/hr); features can't
 * import panels, so the root is repeated here.
 */
export const HR_ROOT = '/hr';

export const hrPath = (to = '') => (to ? `${HR_ROOT}/${to}` : HR_ROOT);

export const personPath = (id: number) => `${HR_ROOT}/staff/${String(id)}`;

/** A group's score plan (`all`, `position:<id>`, `team:<name>`, `person:<id>`): its editor. */
export const planPath = (key: string) => `${HR_ROOT}/staff/rules/${encodeURIComponent(key)}`;

/** The staff page's «قاعده‌های حقوق و KPI» view, on one group. */
export const rulesPath = (key?: string) =>
  `${HR_ROOT}/staff?view=rules${key && key !== 'all' ? `&plan=${encodeURIComponent(key)}` : ''}`;

/** The new hire's own form, under «من» (outside the HR panel: every staff member may have one). */
export const ONBOARDING_PATH = '/me/onboarding';

/** A team's page (`apply.types.TeamType`'s name, lower case). */
export const teamPath = (team: string) => `${HR_ROOT}/staff/teams/${encodeURIComponent(team)}`;

/** The staff page on its teams view. */
export const teamsPath = `${HR_ROOT}/staff?view=teams`;

/** The staff page on its joinings-and-leavings view. */
export const movesPath = `${HR_ROOT}/staff?view=moves`;

/** The staff page with the month's pay columns (once «حقوق و پاداش»'s own page). */
export const payListPath = `${HR_ROOT}/staff?cols=pay`;

/** One person's pane on the staff page. */
export const staffPanePath = (id: number, tab?: 'glance' | 'month' | 'info') =>
  `${HR_ROOT}/staff?open=${String(id)}${tab ? `&tab=${tab}` : ''}`;
