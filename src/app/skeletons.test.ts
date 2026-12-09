import type { RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';
import { routes } from './router';

/** Paths of lazy pages that don't name a skeleton (theirs or a parent's), as `/a/b`. */
function unnamed(list: RouteObject[], parent = '', named = false): string[] {
  return list.flatMap((route) => {
    const path = route.index ? parent || '/' : [parent, route.path].filter(Boolean).join('/');
    const has =
      named ||
      Boolean(route.handle && typeof route.handle === 'object' && 'skeleton' in route.handle);
    const own = route.lazy && !route.children && !has ? [path || '/'] : [];
    return [...own, ...unnamed(route.children ?? [], path, has)];
  });
}

// Panel pages (everything inside PanelLayout) show their own shape while loading, never a spinner
// (docs/performance.md, "Loading states"). Login (with the public invoice beside it), /start,
// /choose, the finder alone (no panel menus) and the dev gallery are outside.
const OUTSIDE = new Set(['login', 'start', 'choose', 'finder', 'dev/components']);
const isOutside = (route: RouteObject): boolean =>
  OUTSIDE.has(route.path ?? '') || Boolean(route.children?.some(isOutside));

// Every route sits under one workspace layout, whose children include login: check its children,
// or the whole tree counts as outside and nothing is checked.
const topLevel = routes.flatMap((route) => route.children ?? [route]);

describe('loading states', () => {
  it('every panel page names its skeleton (lazyPage(…, { skeleton }))', () => {
    const inside = topLevel.filter((route) => !isOutside(route));
    // Not an empty check: the panels' pages are really in it.
    expect(inside.length).toBeGreaterThan(5);
    expect(unnamed(inside)).toEqual([]);
  });
});
