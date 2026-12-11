export const THEME_MODES = ['system', 'light', 'dark'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export type ResolvedTheme = Exclude<ThemeMode, 'system'>;

// Same key the pre-paint script in index.html reads.
export const THEME_STORAGE_KEY = 'scorize.theme';

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

export function readStoredMode(): ThemeMode {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return THEME_MODES.includes(value as ThemeMode) ? (value as ThemeMode) : 'system';
  } catch {
    return 'system';
  }
}

export function storeMode(mode: ThemeMode) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Private mode or blocked storage: the choice lasts for this page only.
  }
}

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode !== 'system') return mode;
  return darkQuery().matches ? 'dark' : 'light';
}

// Browser chrome / installed-PWA title bar colour; matches --canvas in tokens.css.
const THEME_COLOR: Record<ResolvedTheme, string> = { light: '#F6F4F7', dark: '#111113' };

export function syncBrowserThemeColor() {
  const root = document.documentElement;
  const theme = root.dataset.theme === 'dark' ? 'dark' : 'light';
  const color = root.style.getPropertyValue('--screen-chrome') || THEME_COLOR[theme];
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    if (meta.content !== color) meta.content = color;
    meta.removeAttribute('media');
  });
}

/**
 * Paints the browser's own bars (theme-color) and the page behind them with `color`, or back to
 * the theme's canvas with ''. Shares --story-chrome with the home's stories: one page at a time.
 */
export function setBrowserChrome(color: string) {
  const { style } = document.documentElement;
  if (color) style.setProperty('--story-chrome', color);
  else style.removeProperty('--story-chrome');
  syncBrowserThemeColor();
}

export function applyTheme(theme: ResolvedTheme) {
  document.documentElement.dataset.theme = theme;
  syncBrowserThemeColor();
}

export function subscribeToSystemTheme(onChange: () => void) {
  const query = darkQuery();
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
