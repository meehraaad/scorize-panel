import { api } from '@/lib/api/client';
import { queryClient } from '@/lib/api/queryClient';
import { getRoles, type Role } from '@/lib/auth/roles';
import { sessionQuery, type SessionUser } from '@/lib/auth/session';
import { applicantPanel } from './applicant';
import { executivePanel } from './executive';
import { financePanel } from './finance';
import { foundersPanel } from './founders';
import { hrPanel } from './hr';
import { marketingPanel } from './marketing';
import { salesPanel } from './sales';
import type { PanelDefinition } from './types';

/**
 * Every panel of the site. Adding a panel = a folder in src/panels/ + one line here.
 * Order is the default priority: staff land in their work panel, everyone else in the applicant one.
 */
export const PANELS: readonly PanelDefinition[] = [
  executivePanel,
  salesPanel,
  financePanel,
  marketingPanel,
  foundersPanel,
  hrPanel,
  applicantPanel,
];

/**
 * Which panel opens after login, for people with several (switcher → "open after login"):
 * the last one used, always a given one, or always ask (the chooser page). Stored on the user
 * (`whoami.last_workspace` + `workspace_mode`, backend-changes.md R6), so it follows them across devices.
 */
export type StartPreference = 'last' | 'ask' | Role;

type Workspace = Pick<SessionUser, 'last_workspace' | 'workspace_mode'>;

const saveWorkspace = (change: Partial<Workspace>) =>
  api('/profile/auth/v1/workspace/', { method: 'PATCH', body: change });

// The writer and supervisor panels were folded into the executive panel: their saved choice opens it.
const savedPanel = (user: SessionUser) =>
  user.last_workspace === 'writer' || user.last_workspace === 'supervisor'
    ? 'executive'
    : user.last_workspace;

const hasPanelRole = (roles: Role[], panel: PanelDefinition) =>
  roles.includes(panel.id) || (panel.id === 'executive' && roles.includes('writer'));

export function panelsFor(user: SessionUser): PanelDefinition[] {
  const roles = getRoles(user);
  return PANELS.filter((panel) => hasPanelRole(roles, panel));
}

/**
 * Every account may open the applicant panel, as a regular customer: staff reach it from a quiet
 * link even when it isn't one of their listed panels. Other panels need their role.
 */
export function canOpen(user: SessionUser, panel: PanelDefinition) {
  return panel.id === applicantPanel.id || hasPanelRole(getRoles(user), panel);
}

/**
 * The panel just opened becomes the "last used" one, unless the user pinned another.
 * An old Writer pin becomes an Executive pin when Executive opens. Only the
 * server is told: it matters at the next login, and changing the cached session would re-render
 * every page. A failed save keeps the previous panel, so it isn't reported.
 */
export function rememberPanel(user: SessionUser, panel: PanelDefinition) {
  const retiredWriterPin =
    user.workspace_mode === 'always' &&
    user.last_workspace === 'writer' &&
    panel.id === 'executive';
  if (!retiredWriterPin && (user.workspace_mode !== 'last' || user.last_workspace === panel.id))
    return;
  saveWorkspace({ last_workspace: panel.id }).catch(() => undefined);
}

/** The panel used last (if still allowed), else the highest-priority one the user can open. */
export function preferredPanel(user: SessionUser): PanelDefinition {
  const available = panelsFor(user);
  return available.find((panel) => panel.id === savedPanel(user)) ?? available[0] ?? applicantPanel;
}

export function startPreference(user: SessionUser): StartPreference {
  if (user.workspace_mode === 'ask') return 'ask';
  const pinned = PANELS.find((panel) => panel.id === savedPanel(user));
  return user.workspace_mode === 'always' && pinned ? pinned.id : 'last';
}

/** The user's own choice: saved, and the cached session follows so the switcher shows it. */
export async function setStartPreference(preference: StartPreference) {
  const change: Partial<Workspace> =
    preference === 'last' || preference === 'ask'
      ? { workspace_mode: preference }
      : { workspace_mode: 'always', last_workspace: preference };
  await saveWorkspace(change);
  queryClient.setQueryData(sessionQuery.queryKey, (user) => user && { ...user, ...change });
}

/**
 * Where to go after login. One panel: straight there. Several: the pinned panel, else the last
 * one used; the chooser when the user asked for it or has no last panel yet (first login).
 */
export function startTarget(user: SessionUser): PanelDefinition | 'choose' {
  const available = panelsFor(user);
  if (available.length <= 1) return available[0] ?? applicantPanel;
  if (startPreference(user) === 'ask') return 'choose';
  return available.find((panel) => panel.id === savedPanel(user)) ?? 'choose';
}
