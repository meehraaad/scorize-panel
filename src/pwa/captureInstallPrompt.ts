/** Chromium's non-standard `BeforeInstallPromptEvent` (MDN): `prompt()` works once per event. */
export interface AndroidInstallEvent extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export let androidPrompt: AndroidInstallEvent | null = null;

const listeners = new Set<() => void>();

/** Chrome offered installation: keep its event for the install button. */
export function keepAndroidPrompt(event: AndroidInstallEvent | null) {
  androidPrompt = event;
  listeners.forEach((notify) => notify());
}

/** Re-renders whoever shows the install button when Chrome offers installation or it is used up. */
export function subscribeToAndroidPrompt(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

/** An install event can be shown once: after its prompt() it is spent. */
export function forgetAndroidPrompt() {
  keepAndroidPrompt(null);
}

// The browser can offer installation before login, and before the lazy PWA bundle loads: keep the
// event here, at the app's start, and show nothing until a panel page is open (InstallPrompt).
if (
  import.meta.env.PROD &&
  import.meta.env.VITE_ENABLE_PWA === 'true' &&
  /Android/i.test(navigator.userAgent)
) {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    keepAndroidPrompt(event as AndroidInstallEvent);
  });
  window.addEventListener('appinstalled', () => keepAndroidPrompt(null));
}
