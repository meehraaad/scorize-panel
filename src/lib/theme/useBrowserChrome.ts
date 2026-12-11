import { useLayoutEffect } from 'react';
import { useTheme } from './ThemeProvider';
import { setBrowserChrome } from './theme';

/**
 * While mounted, the browser's top and bottom bars (and the page behind them) take the colour of
 * the CSS custom property `token` in the current theme, e.g. '--auth-edge' on the login page.
 */
export function useBrowserChrome(token: string) {
  const { theme } = useTheme();

  useLayoutEffect(() => {
    setBrowserChrome(getComputedStyle(document.documentElement).getPropertyValue(token).trim());
  }, [theme, token]);

  useLayoutEffect(() => () => setBrowserChrome(''), []);
}
