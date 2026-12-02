import { lazy, Suspense, useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { queryClient } from '@/lib/api/queryClient';
import { CHECK_EVERY, mayReload, type Navigates } from '@/lib/router/newBuild';
import { installPlatform } from './install';

const InstallPrompt = installPlatform ? lazy(() => import('./InstallPrompt')) : null;

interface Router extends Navigates {
  state: { location: { key: string } };
}

/**
 * Service-worker registration, automatic updates and the install prompt.
 *
 * A new deploy loads without asking, the same way builds without a worker do (lib/router/newBuild):
 * the worker looks for a new build when the tab comes back to the front and every 10 minutes, and
 * once it is ready the page switches to it when the tab comes back to the front or at the next page
 * change, so nobody's typing is cut off. Never while something is being saved or uploaded.
 */
export default function AutoUpdate({ router }: { router: Router }) {
  const registration = useRef<ServiceWorkerRegistration | undefined>(undefined);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      registration.current = reg;
    },
  });

  // Look for a new build: a tab (or the home-screen app) can stay open for days.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      registration.current?.update().catch(() => undefined); // Offline or a hiccup: try later.
    };
    document.addEventListener('visibilitychange', check);
    const timer = window.setInterval(check, CHECK_EVERY);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.clearInterval(timer);
    };
  }, []);

  // A new build is waiting: switch to it at the first safe moment.
  useEffect(() => {
    if (!needRefresh) return;
    const apply = () => {
      if (queryClient.isMutating() > 0) return; // A save or upload is running: next time.
      if (mayReload()) void updateServiceWorker(true);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') apply();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible); // Back from the browser's page cache (iOS).
    let lastKey = router.state.location.key;
    const unsubscribe = router.subscribe(({ location }) => {
      if (location.key !== lastKey) apply();
      lastKey = location.key;
    });
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onVisible);
      unsubscribe();
    };
  }, [needRefresh, router, updateServiceWorker]);

  if (!InstallPrompt || !installPlatform) return null;
  return (
    <Suspense fallback={null}>
      <InstallPrompt platform={installPlatform} />
    </Suspense>
  );
}
