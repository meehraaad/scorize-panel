import { useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useCallback, useState, useSyncExternalStore } from 'react';
import { Outlet } from 'react-router';
import { DockTray } from '@/components/ui/DockTray';
import { sessionQuery, type SessionUser } from '@/lib/auth/session';
import { getRoles } from '@/lib/auth/roles';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { installPlatform } from '@/pwa/install';
import { explanationsFlag, handoversFlag } from '../prompts/sessionFlag';

const JobTray = lazy(() => import('@/components/ui/JobTray'));
const SalesWorkspace = lazy(() => import('@/features/sales/SalesWorkspace'));
const CaseChatDock = lazy(() => import('@/features/supervisor/chat/CaseChatDock'));
const ExplainPrompt = lazy(() => import('../explanations/ExplainPrompt'));
const HandoverPrompt = lazy(() => import('../handovers/HandoverPrompt'));
// Phones with the PWA on only: everyone else never loads it.
const InstallPrompt = installPlatform ? lazy(() => import('@/pwa/InstallPrompt')) : null;

/**
 * Outside page boundaries: staff drafts, sellers' live calls and supervisors' chat windows survive
 * navigation, including account and panel switches. Both load after the page, for their role only,
 * and put back this tab's drafts and windows. Minimized ones wait in the bottom tray (DockTray). An
 * account's holder with unexplained withdrawals gets the finance popup once a session, and someone
 * handed cash is asked once a session whether they got it. On a phone, the offer to add the panel
 * to the home screen comes once a panel page is open (src/pwa/InstallPrompt). A report being built
 * or a file being written (lib/jobs) shows in the tray on every page, and is gone with the account
 * that asked.
 */
export function WorkspaceLayout() {
  const client = useQueryClient();
  // This frame only observes cached identity. A disabled QueryObserver can cancel
  // the loader's in-flight request during StrictMode cleanup on a cold load.
  const subscribe = useCallback(
    (notify: () => void) => client.getQueryCache().subscribe(notify),
    [client],
  );
  const snapshot = useCallback(
    () => client.getQueryData<SessionUser | null>(sessionQuery.queryKey),
    [client],
  );
  const user = useSyncExternalStore(subscribe, snapshot, snapshot);
  const roles = user ? getRoles(user) : [];
  return (
    <DockTray>
      <Outlet />
      {user && (
        <Suspense fallback={null}>
          <JobTray key={user.id} owner={user.id} />
        </Suspense>
      )}
      {user && roles.includes('sales') && (
        <Suspense fallback={null}>
          <SalesWorkspace key={user.id} owner={user.id} />
        </Suspense>
      )}
      {user && ON_SERVER.finance && user.staff && (
        <FinancePrompts key={user.id} owner={user.id} staff={user.staff} />
      )}
      {user && (roles.includes('supervisor') || roles.includes('writer')) && (
        <Suspense fallback={null}>
          <CaseChatDock key={user.id} owner={user.id} />
        </Suspense>
      )}
      {user && InstallPrompt && installPlatform && (
        <Suspense fallback={null}>
          <InstallPrompt key={user.id} platform={installPlatform} />
        </Suspense>
      )}
    </DockTray>
  );
}

/**
 * The finance popups, once a session in any panel: first an account's holder is asked what the
 * bank's withdrawals were for, then someone handed cash whether they got it. One at a time.
 */
function FinancePrompts({
  owner,
  staff,
}: {
  owner: number;
  staff: NonNullable<SessionUser['staff']>;
}) {
  // Each one unmounts once closed: nothing keeps fetching for the rest of the session.
  const [explained, setExplained] = useState(() => explanationsFlag.seen(owner));
  const [handed, setHanded] = useState(() => handoversFlag.seen(owner));
  const doneExplaining = useCallback(() => setExplained(true), []);
  const doneHanding = useCallback(() => setHanded(true), []);
  if ((staff.explanations ?? 0) > 0 && !explained)
    return (
      <Suspense fallback={null}>
        <ExplainPrompt owner={owner} onClosed={doneExplaining} />
      </Suspense>
    );
  if ((staff.handovers ?? 0) > 0 && !handed)
    return (
      <Suspense fallback={null}>
        <HandoverPrompt owner={owner} onClosed={doneHanding} />
      </Suspense>
    );
  return null;
}
