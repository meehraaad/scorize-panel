import { Logo } from '@/components/ui/Logo';
import { Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { hasAnyPermission } from '@/lib/auth/roles';
import { loginHref, useSession } from '@/lib/auth/session';
import { usePageSkeleton } from '@/lib/router/lazyPage';
import { markPanelOpen } from '@/pwa/panelOpen';
import { useIdlePreload, useIntentPreload } from '@/lib/router/preload';
import { applicantPanel } from '@/panels/applicant';
import { panelsFor, rememberPanel } from '@/panels/registry';
import { navActive, panelHref, useNoHiddenNav, type PanelDefinition } from '@/panels/types';
import { AccountMenu } from './AccountMenu';
import { NavigationProgress } from './NavigationProgress';
import { NavBadge } from './NavBadge';
import { BottomTabs } from './BottomTabs';
import { PanelFooter } from './PanelFooter';
import { PanelSwitcher } from './PanelSwitcher';
import { TasksBell } from '../tasks/TasksBell';

// Inactive items are quiet text; the current page is a dark pill with a small accent dot.
const navLink = ({ isActive }: { isActive: boolean }) =>
  `group/nav relative inline-flex h-10 flex-none items-center gap-2 rounded-full px-2.5 text-[14px] font-medium tracking-[0.01em] whitespace-nowrap transition-colors duration-300 xl:px-4 ${
    isActive ? 'bg-hero text-on-hero dark:bg-tint' : 'text-text-2 hover:bg-canvas hover:text-text'
  }`;

/**
 * Shared frame of every panel: header with the panel switcher (several panels only), the panel's
 * own menu and the account menu, page area, a small footer (language, theme) and mobile bottom tabs.
 * Only the navigation differs between panels. The footer sits at the bottom of the screen when the page is
 * short and after the content when it scrolls (the frame is a column and the page area grows).
 */
export function PanelLayout({ panel }: { panel: PanelDefinition }) {
  const { t } = useTranslation();
  const user = useSession();
  const location = useLocation();
  const useHidden = panel.useHiddenNav ?? useNoHiddenNav;
  const hidden = useHidden();
  const HeaderAction = panel.headerAction;
  const skeleton = usePageSkeleton();
  const away = useAwayOnScroll();
  // The next page is usually loading before the click (docs/performance.md, "Preload on intent").
  useIntentPreload();
  useIdlePreload(panel.navigation.map((item) => panelHref(panel, item.to)));

  useEffect(() => {
    if (user) rememberPanel(user, panel);
  }, [user, panel]);

  // The phone's install offer waits for a panel page (never over login).
  useEffect(() => (user ? markPanelOpen() : undefined), [user]);

  // The session expired while the app was open (see queryClient): log in, then come back here.
  if (!user) {
    const here = import.meta.env.BASE_URL.slice(0, -1) + location.pathname + location.search;
    return <Navigate to={loginHref(here)} replace />;
  }

  // Sections the user's permissions allow (the manager's section only for managers), less the
  // panel's hidden ones (the applicant's tickets before a contract).
  const visible = {
    ...panel,
    navigation: panel.navigation.filter(
      (item) =>
        !hidden.has(item.id) && (!item.permission || hasAnyPermission(user, item.permission)),
    ),
  };
  // Desktop: «تماس با ما» and the like sit in the footer, not the top nav (`NavItem.footer`).
  const topNav = visible.navigation.filter((item) => !item.footer);
  const footerLinks = visible.navigation.filter((item) => item.footer);
  const panels = panelsFor(user);
  // Staff may open the applicant panel as a regular customer even when it isn't one of their
  // panels, so the switcher always lists it last: their way there from work, and back.
  // Compared by id, not identity: a hot reload in development can recreate panel objects.
  const has = (target: PanelDefinition) => panels.some((item) => item.id === target.id);
  const listed = has(applicantPanel) ? panels : [...panels, applicantPanel];
  const customerLink = !has(applicantPanel) && panel.id !== applicantPanel.id;

  return (
    // --panel-top / --panel-bottom: the header's height and the room kept for the bottom tabs, so a
    // page can fill the screen between them (PageFill: the tickets chat on phones). A page marked
    // data-page-ground="auth" (the PhD mentorship landing) puts the login page's ground under all of it.
    <div
      data-panel={panel.id}
      className="group/panel flex min-h-dvh flex-col pb-(--panel-bottom) [--panel-bottom:calc(92px+env(safe-area-inset-bottom))] [--panel-top:calc(64px+env(safe-area-inset-top))] has-[[data-contract-focus]]:pb-0 has-[[data-page-ground=auth]]:bg-auth has-[[data-workspace-fullscreen]]:pb-0 lg:[--panel-bottom:0px] lg:[--panel-top:92px] print:pb-0"
    >
      <NavigationProgress />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2"
      >
        {t('app.skipToContent')}
      </a>

      {/* Phones: the bar stays at the top, slides away while the page scrolls down and comes back
          as soon as it scrolls up, so its buttons are always one small scroll away. */}
      <header
        data-away={away || undefined}
        className="mx-auto flex h-(--panel-top) w-full max-w-page items-center px-4 group-has-[[data-offer-desk]]/panel:hidden group-has-[[data-page-workspace]]/panel:max-w-none group-has-[[data-workspace-fullscreen]]/panel:hidden max-lg:sticky max-lg:top-0 max-lg:z-30 max-lg:pt-[env(safe-area-inset-top)] max-lg:transition-transform max-lg:duration-300 max-lg:group-has-[[data-contract-focus]]/panel:hidden max-lg:data-away:-translate-y-full lg:px-8 print:hidden"
      >
        {/* One floating capsule holds the whole bar: brand, menu and account. */}
        {/* Phones, over the home's stories: no capsule, light marks on their gradient. */}
        <div className="flex h-12 w-full items-center justify-between gap-2 rounded-full bg-surface ps-4 pe-0.5 shadow-panel transition-[background-color,box-shadow] duration-500 group-has-[[data-stories-over]]/panel:max-lg:bg-transparent group-has-[[data-stories-over]]/panel:max-lg:shadow-none lg:h-16 lg:gap-3 lg:ps-6 lg:pe-2 xl:gap-4">
          <div className="flex min-w-0 items-center gap-3 xl:gap-4">
            <Link
              to={panelHref(panel)}
              aria-label={t('app.homeLink')}
              className="flex min-h-11 flex-none items-center"
            >
              <Logo className="text-[15px] transition-colors duration-500 group-has-[[data-stories-over]]/panel:max-lg:text-on-primary group-has-[[data-stories-over]]/panel:max-lg:*:text-on-primary/60 sm:text-xl" />
            </Link>
            {/* Several panels: which one this is, and the way to the others. Phones: in the account menu. */}
            <div className="hidden min-w-0 lg:block">
              <PanelSwitcher user={user} panel={panel} panels={listed} />
            </div>
          </div>

          <nav aria-label={t(panel.navLabel)} className="hidden items-center gap-0.5 lg:flex">
            {topNav.map((item) => (
              <NavLink
                key={item.id}
                to={panelHref(panel, item.to)}
                end={item.to === ''}
                className={({ isActive }) =>
                  navLink({ isActive: navActive(panel, item, location.pathname, isActive) })
                }
              >
                {({ isActive }) => (
                  <>
                    {navActive(panel, item, location.pathname, isActive) && (
                      <span
                        aria-hidden="true"
                        className="size-1.5 flex-none rounded-full bg-hero-accent"
                      />
                    )}
                    {t(item.label)}
                    {item.useBadge && <NavBadge use={item.useBadge} />}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex flex-none items-center lg:gap-1.5">
            <span aria-hidden="true" className="me-1 hidden h-6 w-px bg-hair xl:block" />
            {HeaderAction && <HeaderAction />}
            <TasksBell user={user} panel={panel.id} />
            <AccountMenu
              user={user}
              customerLink={customerLink}
              extra={panel.account}
              panel={panel}
              panels={listed}
            />
          </div>
        </div>
      </header>

      <main
        id="main"
        className="mx-auto w-full max-w-page flex-1 px-4 pb-10 has-[[data-page-workspace]]:max-w-none has-[[data-page-workspace]]:px-0 has-[[data-page-workspace]]:pb-0 has-[[data-stories]]:pb-0 lg:px-8 print:max-w-none print:p-0"
      >
        {/* A new page must show its loading state rather than retain the previous page
            during React Router's transition. Search-only changes keep the current form. */}
        <Suspense key={location.pathname} fallback={<PageSkeleton kind={skeleton} />}>
          <Outlet />
        </Suspense>
      </main>

      <PanelFooter panel={panel} links={footerLinks} />

      <BottomTabs panel={visible} />
    </div>
  );
}

/** True while the page is scrolling down past the header's height; false again on the way up. */
function useAwayOnScroll() {
  const [away, setAway] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const now = window.scrollY;
      if (Math.abs(now - last) < 8) return;
      setAway(now > last && now > 64);
      last = now;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
  return away;
}
