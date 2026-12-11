import type { ParseKeys } from 'i18next';
import type { ComponentType } from 'react';
import type { RouteObject } from 'react-router';
import type { IconName } from '@/components/ui/Icon';
import type { Role } from '@/lib/auth/roles';
import type { PageQuery } from '@/lib/router/lazyPage';

/**
 * One list per panel drives its desktop top nav, mobile bottom tabs and "More" sheet,
 * so a section is added in one place. Labels are dictionary keys, never text.
 */
export interface NavItem {
  id: string;
  /** Relative to the panel root; '' is the panel's home. */
  to: string;
  label: ParseKeys;
  /** Short label for the mobile bottom bar (max 4 tabs); items without it go in the "More" sheet. */
  tab?: ParseKeys;
  icon: IconName;
  /**
   * Other pages (relative to the panel root, with their sub-pages) that keep this item lit: the
   * applicant's «پرونده» is its documents, applications and contract.
   */
  also?: readonly string[];
  /**
   * Shown only to users with this Django permission, or one of these (superusers have all), e.g.
   * the management area. The section's routes check it too.
   */
  permission?: string | readonly string[];
  /**
   * A count beside the item (finance's «تراکنش‌ها»: what waits for me), read by a hook of its own;
   * nothing is shown for 0 or before it is known.
   */
  useBadge?: () => number | undefined;
  /**
   * Desktop: a quiet link in the footer, beside the language toggle, instead of the top nav (the
   * applicant's «تماس با ما»). Phones keep it where it would be anyway (a tab or «بیشتر»).
   */
  footer?: boolean;
}

/** Colour of a panel's icon tile in the switcher and the chooser. */
export type PanelTone = 'primary' | 'info' | 'warn' | 'neutral';

export interface PanelDefinition {
  id: Role;
  /** URL segment under /panel/ ('' for the applicant panel at /panel/). */
  path: string;
  name: ParseKeys;
  /** One line on what the panel is for (switcher, chooser). */
  description: ParseKeys;
  icon: IconName;
  tone: PanelTone;
  navLabel: ParseKeys;
  navigation: readonly NavItem[];
  /** Child routes, relative to `path`. Pages must be lazy (see lazyPage). */
  routes: RouteObject[];
  /**
   * A hook: ids of nav items not shown to this user (their pages stay reachable by link). The
   * applicant panel hides the tickets tab until there is a contract.
   */
  useHiddenNav?: () => ReadonlySet<string>;
  /**
   * Queries the panel's frame reads on every page (e.g. the data behind `useHiddenNav`), started
   * with the page's own data. Pages declare theirs with `lazyPage(…, data)`.
   */
  data?: () => readonly PageQuery[];
  /**
   * A control in the header next to the notifications, on every page of the panel (the sales
   * panel's customer search). Keep it small: it is part of the panel's first load.
   */
  headerAction?: ComponentType;
  /**
   * Panel-specific state in the account menu: `useStatus` colours a ring on the avatar (`queue`
   * green, `rest` orange) and `Menu` is a block inside the dropdown (the sales panel's phone break).
   */
  account?: {
    useStatus?: () => 'queue' | 'rest' | null;
    Menu: ComponentType;
  };
}

const NONE_HIDDEN: ReadonlySet<string> = new Set();
/** For panels that show every nav item. */
export const useNoHiddenNav = () => NONE_HIDDEN;

/** Router path of a panel page, e.g. panelHref(executive, 'customers') → '/executive/customers'. */
export function panelHref(panel: Pick<PanelDefinition, 'path'>, to = '') {
  return `/${[panel.path, to].filter(Boolean).join('/')}`;
}

/** Whether a nav item is the current section: its own page (NavLink's answer) or one of `also`. */
export function navActive(
  panel: Pick<PanelDefinition, 'path'>,
  item: Pick<NavItem, 'also'>,
  pathname: string,
  isActive: boolean,
) {
  if (isActive) return true;
  return (item.also ?? []).some((to) => {
    const href = panelHref(panel, to);
    return pathname === href || pathname.startsWith(`${href}/`);
  });
}
