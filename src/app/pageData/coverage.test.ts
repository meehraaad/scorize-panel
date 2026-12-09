// First, so the router is built with run.ts's ON_SERVER overrides: the same routes the parts open.
import './run';
import { matchPath, type RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';
import { routes } from '../router';
import { PAGES, PARTS, partOf } from './pages';

/*
 * Guards for the page-data check (docs/performance.md, "The guard"): the parts together open every
 * page in pages.ts exactly once, every part file exists, and every page route has at least one page
 * there. A new route without an entry in PAGES fails here.
 */

// Outside the panels (skipped with what's under them): login, the customer's public invoice
// (pay/:token), /start, /choose and the component gallery.
const OUTSIDE = new Set(['login', 'pay/:token', 'start', 'choose', 'dev/components']);

/** Page routes (lazy leaves) as patterns like `/sales/customers/:id`. */
function pageRoutes(list: RouteObject[], parent = ''): string[] {
  return list.flatMap((route) => {
    if (OUTSIDE.has(route.path ?? '')) return [];
    const path = route.path?.startsWith('/')
      ? route.path
      : [parent, route.path].filter(Boolean).join('/').replace(/^\/*/, '/');
    const own = route.lazy && !route.children ? [route.index ? parent || '/' : path] : [];
    return [...own, ...pageRoutes(route.children ?? [], path)];
  });
}

/**
 * Page routes with no entry in PAGES, each with why. Only for a page that can't be opened as itself
 * or a waterfall still to fix: never to make a new page pass. A route here that gains an entry fails
 * the test until it is removed from here, so the list only shrinks.
 */
const UNCHECKED: Record<string, string> = {
  '/executive/customers/:id/desk':
    "redirects to its first service's tab (desk/:service is checked)",
  // Waterfalls found when this guard was added (2026-12-09): the page starts these after it renders.
  '/executive/board': 'waterfall: ["boards","executive","team"] is not in the route data',
  '/hr/board': 'waterfall: ["boards","hr","team"] is not in the route data',
  '/finance/close/:month': 'waterfall: ["finance","accounts"] and ["finance","settings"]',
};

const PART_FILES = Object.keys(import.meta.glob('./part*.test.ts'));

describe('the page-data check covers every page', () => {
  it('has one part file per part (part1.test.ts … partN.test.ts, N = PARTS)', () => {
    const expected = Array.from({ length: PARTS }, (_, i) => `./part${String(i + 1)}.test.ts`);
    expect(PART_FILES.sort()).toEqual(expected.sort());
  });

  it('opens every page in PAGES in exactly one part', () => {
    const opened = Array.from({ length: PARTS }, (_, i) => partOf(i + 1)).flat();
    expect(opened).toHaveLength(PAGES.length);
    expect(new Set(opened)).toEqual(new Set(PAGES));
  });

  it('has a page in PAGES for every page route', () => {
    const paths = PAGES.map(({ path }) => path.replace(/\?.*$/, ''));
    const covered = (pattern: string) =>
      paths.some((path) => matchPath({ path: pattern, end: true }, path) !== null);
    const patterns = [...new Set(pageRoutes(routes))];
    const missing = patterns.filter((pattern) => !covered(pattern) && !(pattern in UNCHECKED));
    expect(missing, 'add a page for each of these routes to PAGES in pages.ts').toEqual([]);
    const nowCovered = Object.keys(UNCHECKED).filter(covered);
    expect(nowCovered, 'these have a page in PAGES now: remove them from UNCHECKED').toEqual([]);
  });
});
