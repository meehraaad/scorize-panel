import { androidPrompt } from './captureInstallPrompt';

export { forgetAndroidPrompt, subscribeToAndroidPrompt } from './captureInstallPrompt';

export type InstallPlatform = 'android' | 'iphone-safari' | 'iphone-other';

export function isIphoneSafari(userAgent: string): boolean {
  // iOS browsers share WebKit and often include Safari/ in their user agent. Safari's Version/
  // token and final Safari/ product identify normal Safari tabs. Embedded browsers can spoof this.
  return (
    /\biPhone\b.*\bVersion\/[\d.]+.*\bMobile\/\S+.*\bSafari\/[\d.]+$/i.test(userAgent) &&
    !/\b(?:CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|Brave|GSA|Instagram|FBAN|FBAV)\b/i.test(userAgent)
  );
}

/** Which install offer this phone can get, or null (desktop, already installed, PWA off). */
export function detectInstallPlatform(
  userAgent: string,
  standalone: boolean,
): InstallPlatform | null {
  if (standalone) return null;
  if (/Android/i.test(userAgent)) return 'android';
  if (/\biPhone\b/i.test(userAgent))
    return isIphoneSafari(userAgent) ? 'iphone-safari' : 'iphone-other';
  return null;
}

function currentPlatform(): InstallPlatform | null {
  if (
    !import.meta.env.PROD ||
    import.meta.env.VITE_ENABLE_PWA !== 'true' ||
    !window.isSecureContext
  ) {
    return null;
  }
  const { userAgent, standalone } = navigator as Navigator & { standalone?: boolean };
  return detectInstallPlatform(
    userAgent,
    Boolean(standalone) || window.matchMedia('(display-mode: standalone)').matches,
  );
}

export const installPlatform = currentPlatform();

export function getAndroidPrompt() {
  return androidPrompt;
}

// «فعلاً نه» (or any close) hides the offer on this device for two weeks.
const snoozeKey = 'scorize.pwaInstallSnoozedUntil';
export const SNOOZE_DAYS = 14;

export function isInstallSnoozed(now = Date.now()): boolean {
  try {
    return Number(localStorage.getItem(snoozeKey) ?? 0) > now;
  } catch {
    return false; // Storage blocked: the offer may come back next visit, nothing worse.
  }
}

export function snoozeInstall(now = Date.now()) {
  try {
    localStorage.setItem(snoozeKey, String(now + SNOOZE_DAYS * 24 * 60 * 60_000));
  } catch {
    // It stays closed on this page.
  }
}

// A panel page is on screen (PanelLayout counts itself in and out): the user is logged in and past
// /start, /choose and the new-hire form. The offer waits for this, so it never covers login.
let panelsOpen = 0;
const panelListeners = new Set<() => void>();
const notifyPanels = () => panelListeners.forEach((notify) => notify());

/** Called by PanelLayout on mount; returns its unmount. */
export function markPanelOpen() {
  panelsOpen += 1;
  notifyPanels();
  return () => {
    panelsOpen -= 1;
    notifyPanels();
  };
}

export function subscribePanelOpen(notify: () => void) {
  panelListeners.add(notify);
  return () => {
    panelListeners.delete(notify);
  };
}

export function isPanelOpen() {
  return panelsOpen > 0;
}
