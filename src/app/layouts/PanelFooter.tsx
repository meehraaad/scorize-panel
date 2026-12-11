import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { Icon } from '@/components/ui/Icon';
import { panelHref, type NavItem, type PanelDefinition } from '@/panels/types';
import { LOCALES } from '@/lib/i18n/config';
import { useQuickPrefs } from './QuickPrefs';

// Tiny to the eye, still a 44px touch target: the ::after layer widens the hit area without
// taking room in the layout.
const toggleClass =
  "relative inline-flex items-center text-text-3 transition-colors hover:text-text-2 after:absolute after:-inset-x-2 after:-inset-y-3.5 after:content-['']";

/**
 * Quiet footer of every panel: copyright, the panel's footer links (the applicant's «تماس با ما»;
 * phones: in «بیشتر»), a language toggle and a light/dark toggle (phones: in the account menu; the settings
 * page keeps the full choice, including "match device"). PanelLayout keeps it at the bottom of the
 * screen on short pages and after the content on long ones. Hidden on phones while a PageFill page
 * (the tickets chat) fills the screen.
 */
export function PanelFooter({
  panel,
  links,
}: {
  panel: PanelDefinition;
  /** Nav items shown here on desktop instead of the top nav (`NavItem.footer`). */
  links: readonly NavItem[];
}) {
  const { t } = useTranslation();
  const { otherLocale, nextTheme, switchLocale, switchTheme } = useQuickPrefs();

  return (
    // Phones: not under a page that fills the screen, nor under the home's stories (their gradient
    // runs down to the screen's edge).
    // Desktop: lifted above the to-do pill in the corner (ActivityBox), which would cover its links.
    <footer className="group-has-[[data-page-workspace]]/panel:hidden max-lg:group-has-[[data-page-fill]]/panel:hidden max-lg:group-has-[[data-stories]]/panel:hidden lg:group-has-[[data-activity-pill]]/panel:pb-16">
      <div className="mx-auto flex w-full max-w-page items-center justify-between px-4 py-3 text-[11px] text-text-3 lg:px-8 lg:group-has-[[data-stories]]/panel:py-3.5">
        <span>{t('auth.copyright')}</span>

        {/* Phones: in the account menu instead (QuickPrefs). */}
        <div className="flex items-center gap-4 max-lg:hidden">
          {links.map((item) => (
            <NavLink
              key={item.id}
              to={panelHref(panel, item.to)}
              className={({ isActive }) => `${toggleClass} gap-1 ${isActive ? 'text-text-2' : ''}`}
            >
              <Icon name={item.icon} size={12} />
              {t(item.label)}
            </NavLink>
          ))}
          <button type="button" lang={otherLocale} onClick={switchLocale} className={toggleClass}>
            {LOCALES[otherLocale].nativeName}
          </button>
          <button
            type="button"
            aria-label={t(nextTheme === 'dark' ? 'theme.toDark' : 'theme.toLight')}
            title={t(nextTheme === 'dark' ? 'theme.toDark' : 'theme.toLight')}
            onClick={switchTheme}
            className={toggleClass}
          >
            <Icon name={nextTheme === 'dark' ? 'moon' : 'sun'} size={12} />
          </button>
        </div>
      </div>
    </footer>
  );
}
