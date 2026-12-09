import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@/lib/api/queryClient';
import i18n from '@/lib/i18n';
import { withoutExecutivePanel } from '@/mocks/handlers';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { AMIR, NIMA, partOf, REZA } from './pages';

/*
 * The page-data rule (docs/performance.md): opening a page starts every request its first screen
 * needs together with its code, in the route's loader (`lazyPage(…, data)`). A request the page
 * itself starts after it renders is a waterfall. This opens every panel page against the fake Django
 * and fails on any first load that started after the route had loaded. (Refetches, e.g. after the
 * page marks something seen, are not waterfalls.) The pages are in pages.ts; each part file runs
 * describePageData for its share of them.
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

/** Opens part `part` (1…PARTS) of the pages in pages.ts. */
export function describePageData(part: number) {
  describe('page data loads with the page, not after it', () => {
    beforeEach(async () => {
      localStorage.clear();
      await i18n.changeLanguage('fa');
    });

    it.each(partOf(part))('$path', async ({ path, user, writerOnly, later = [] }) => {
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
      expect(
        waterfalls,
        'started by the page after it rendered: add them to its route data',
      ).toEqual([]);
    });
  });
}
