import { useModal } from '@/components/ui/useModal';
import { lazy, Suspense, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router';
import { Icon } from '@/components/ui/Icon';
import { logout } from '@/lib/auth/logout';
import { navActive, panelHref, type PanelDefinition } from '@/panels/types';
import { NavBadge } from './NavBadge';
import { glassNavCapable } from '@/lib/glass/capable';
import { usePinToScreenBottom } from './usePinToScreenBottom';

// The selected tab's pill travels as a glass lens on capable devices (lib/glass/capable.ts); the
// lens draws only while it moves, never while the page scrolls. Elsewhere the pill just jumps.
const NavLens = lazy(() => import('./NavLens'));
const GLASS = glassNavCapable();

const MAX_TABS = 4; // + "More" = 5, the most a phone bar fits with readable labels

const tabClass =
  'relative flex flex-1 flex-col items-center justify-center gap-0.5 text-caption font-semibold';
// The selected tab's pill; hidden while the glass lens carries it to another tab.
const pill = 'absolute inset-0 rounded-full bg-tint [[data-glass-moving]_&]:opacity-0';
const sheetItemClass = 'flex min-h-12 items-center gap-3 rounded-2xl px-3 text-base font-medium';

interface Props {
  panel: PanelDefinition;
}

/** Mobile/tablet navigation (< lg). The "More" sheet is a native <dialog>: focus trap and Esc for free. */
export function BottomTabs({ panel }: Props) {
  const { t } = useTranslation();
  const [moreOpen, setMoreOpen] = useState(false);
  const sheet = useModal({ open: moreOpen, onClose: () => setMoreOpen(false) });
  const bar = useRef<HTMLElement>(null);
  usePinToScreenBottom(bar);
  const { pathname } = useLocation();
  const close = sheet.close;

  // Someone who opens only sections without a short label (a single key: attendance, phone hours)
  // gets those as tabs, not a lone «بیشتر».
  const tabbed = panel.navigation.filter((item) => item.tab);
  const tabs = (tabbed.length > 0 ? tabbed : panel.navigation).slice(0, MAX_TABS);
  const rest = panel.navigation.filter((item) => !tabs.includes(item));
  const moreActive =
    rest.some((item) => {
      const href = panelHref(panel, item.to);
      return pathname === href || (item.to !== '' && pathname.startsWith(`${href}/`));
    }) ||
    pathname === '/account' ||
    pathname === '/settings';

  return (
    <>
      {/* Pinned while the browser's own toolbar slides in and out on scroll (iOS Safari, Android
          Chrome): usePinToScreenBottom moves the bar down to the screen's edge when the browser
          leaves it short. */}
      <nav
        ref={bar}
        aria-label={t(panel.navLabel)}
        // A pill of frosted glass floating over the page, a little above the screen's bottom edge.
        className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+1.125rem)] z-30 mx-auto flex h-16 max-w-lg items-stretch rounded-full glass-bar px-1.5 group-has-[[data-workspace-fullscreen]]/panel:hidden lg:hidden print:hidden"
      >
        <div data-glass-host="" className="relative isolate flex flex-1 items-stretch">
          {GLASS && (
            <Suspense fallback={null}>
              <NavLens value={moreActive ? 'more' : pathname} />
            </Suspense>
          )}
          {tabs.map((item) => (
            <NavLink
              key={item.id}
              to={panelHref(panel, item.to)}
              end={item.to === ''}
              className={({ isActive }) =>
                `${tabClass} ${navActive(panel, item, pathname, isActive) ? 'text-primary-text' : 'text-text-2'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    data-glass-option=""
                    className="relative flex h-7 w-12 items-center justify-center rounded-full"
                  >
                    {navActive(panel, item, pathname, isActive) && (
                      <span data-glass-highlight="" className={pill} />
                    )}
                    <Icon name={item.icon} className="relative z-20" />
                    {item.useBadge && <NavBadge use={item.useBadge} corner />}
                  </span>
                  {t(item.tab ?? item.label)}
                </>
              )}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            className={`${tabClass} ${moreActive ? 'text-primary-text' : 'text-text-2'}`}
          >
            <span
              data-glass-option=""
              className="relative flex h-7 w-12 items-center justify-center rounded-full"
            >
              {moreActive && <span data-glass-highlight="" className={pill} />}
              <Icon name="more" className="relative z-20" />
            </span>
            {t('tabs.more')}
          </button>
        </div>
      </nav>

      <dialog
        aria-labelledby="more-title"
        {...sheet.props}
        className="m-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-card bg-surface p-0 text-text lg:hidden"
      >
        <div className="flex flex-col gap-2 p-5 pb-[calc(20px+env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between">
            <h2 id="more-title" className="m-0 font-display text-lg font-bold">
              {t('more.title')}
            </h2>
            <button
              type="button"
              onClick={close}
              aria-label={t('more.close')}
              className="inline-flex size-11 items-center justify-center rounded-full text-text-2"
            >
              <Icon name="close" />
            </button>
          </div>

          {rest.map((item) => (
            <NavLink
              key={item.id}
              to={panelHref(panel, item.to)}
              end={item.to === ''}
              onClick={close}
              className={({ isActive }) =>
                `${sheetItemClass} ${isActive ? 'bg-tint text-primary-text' : 'text-text'}`
              }
            >
              <Icon name={item.icon} />
              {t(item.label)}
            </NavLink>
          ))}

          <div className="flex flex-col gap-1 border-t border-hair pt-2">
            <NavLink
              to="/account"
              onClick={close}
              className={({ isActive }) =>
                `${sheetItemClass} ${isActive ? 'bg-tint text-primary-text' : 'text-text'}`
              }
            >
              <Icon name="user" />
              {t('account.profile')}
            </NavLink>
            <NavLink
              to="/settings"
              onClick={close}
              className={({ isActive }) =>
                `${sheetItemClass} ${isActive ? 'bg-tint text-primary-text' : 'text-text'}`
              }
            >
              <Icon name="settings" />
              {t('account.settings')}
            </NavLink>
            <button
              type="button"
              onClick={() => void logout()}
              className={`${sheetItemClass} text-danger`}
            >
              <Icon name="logout" />
              {t('account.logout')}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
