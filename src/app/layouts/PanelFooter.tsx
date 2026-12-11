import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { LOCALES } from '@/lib/i18n/config';
import { useQuickPrefs } from './QuickPrefs';

// Tiny to the eye, still a 44px touch target: the ::after layer widens the hit area without
// taking room in the layout.
const toggleClass =
  "relative inline-flex items-center text-text-3 transition-colors hover:text-text-2 after:absolute after:-inset-x-2 after:-inset-y-3.5 after:content-['']";

/**
 * Quiet footer of every panel: copyright, a language toggle and a light/dark toggle (phones: in the
 * account menu; the settings
 * page keeps the full choice, including "match device"). PanelLayout keeps it at the bottom of the
 * screen on short pages and after the content on long ones. Hidden on phones while a PageFill page
 * (the tickets chat) fills the screen.
 */
export function PanelFooter() {
  const { t } = useTranslation();
  const { otherLocale, nextTheme, switchLocale, switchTheme } = useQuickPrefs();

  return (
    // Phones: not under a page that fills the screen, nor under the home's stories (their gradient
    // runs down to the screen's edge).
    <footer className="group-has-[[data-page-workspace]]/panel:hidden max-lg:group-has-[[data-page-fill]]/panel:hidden max-lg:group-has-[[data-stories]]/panel:hidden">
      <div className="mx-auto flex w-full max-w-page items-center justify-between px-4 py-3 text-[11px] text-text-3 lg:px-8 lg:group-has-[[data-stories]]/panel:py-3.5">
        <span>{t('auth.copyright')}</span>

        {/* Phones: in the account menu instead (QuickPrefs). */}
        <div className="flex items-center gap-4 max-lg:hidden">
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
