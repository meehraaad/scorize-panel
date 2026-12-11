import { useLayoutEffect } from 'react';
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { syncBrowserThemeColor, type ResolvedTheme } from './theme';

const ATTRIBUTE = 'data-mobile-chrome';
const SELECTOR = `[${ATTRIBUTE}]`;

function syncScreenChrome(desktop: boolean) {
  const root = document.documentElement;
  // Full-screen overlays render after the routed page, so their surface takes precedence.
  const source = desktop ? undefined : Array.from(document.querySelectorAll(SELECTOR)).at(-1);
  const token = source?.getAttribute(ATTRIBUTE);
  const color = token ? getComputedStyle(root).getPropertyValue(token).trim() : '';

  if (color) root.style.setProperty('--screen-chrome', color);
  else root.style.removeProperty('--screen-chrome');
  syncBrowserThemeColor();
}

function hasChromeSource(node: Node) {
  return node instanceof Element && (node.matches(SELECTOR) || node.querySelector(SELECTOR));
}

/** Read the mounted screen, including route changes, in-page tabs, and full-screen overlays. */
export function useScreenChrome(theme: ResolvedTheme) {
  const desktop = useMediaQuery(DESKTOP_QUERY);

  useLayoutEffect(() => {
    syncScreenChrome(desktop);
  }, [desktop, theme]);

  useLayoutEffect(() => {
    if (desktop) return;
    const observer = new MutationObserver((changes) => {
      if (
        changes.some(
          ({ type, addedNodes, removedNodes }) =>
            type === 'attributes' ||
            Array.from(addedNodes).some(hasChromeSource) ||
            Array.from(removedNodes).some(hasChromeSource),
        )
      ) {
        syncScreenChrome(false);
      }
    });
    observer.observe(document.body, {
      attributeFilter: [ATTRIBUTE],
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, [desktop]);

  useLayoutEffect(() => () => syncScreenChrome(true), []);
}
