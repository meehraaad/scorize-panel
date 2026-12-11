import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { DEFAULT_LOCALE, LOCALES, isLocale, type Locale } from '@/lib/i18n/config';
import { useTheme } from '@/lib/theme/ThemeProvider';

/** The other language and the other theme, one tap each (the settings page keeps the full choice). */
export function useQuickPrefs() {
  const { i18n } = useTranslation();
  const { theme, setMode } = useTheme();
  const locales = Object.keys(LOCALES) as Locale[];
  const current = isLocale(i18n.language) ? i18n.language : DEFAULT_LOCALE;
  const otherLocale = locales.find((locale) => locale !== current) ?? current;
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  return {
    otherLocale,
    nextTheme,
    switchLocale: () => void i18n.changeLanguage(otherLocale),
    switchTheme: () => {
      setMode(nextTheme);
    },
  } as const;
}

const buttonClass =
  'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-canvas px-3 text-sm font-medium text-text transition-colors hover:bg-track';

/** Phones: the footer's language and theme toggles, as two buttons in the account menu. */
export function QuickPrefs() {
  const { t } = useTranslation();
  const { otherLocale, nextTheme, switchLocale, switchTheme } = useQuickPrefs();
  return (
    <div className="flex gap-2 border-t border-hair px-1 pt-2 pb-1 lg:hidden">
      <button
        type="button"
        onClick={switchTheme}
        aria-label={t(nextTheme === 'dark' ? 'theme.toDark' : 'theme.toLight')}
        className={buttonClass}
      >
        <Icon name={nextTheme === 'dark' ? 'moon' : 'sun'} size={16} />
        {t(nextTheme === 'dark' ? 'theme.dark' : 'theme.light')}
      </button>
      <button type="button" lang={otherLocale} onClick={switchLocale} className={buttonClass}>
        {LOCALES[otherLocale].nativeName}
      </button>
    </div>
  );
}
