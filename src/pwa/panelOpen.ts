// Kept apart from install.ts so the main bundle carries only this counter: the install offer's own
// code (phone detection, the sheet) loads lazily, in PWA builds only (src/pwa/InstallGate.tsx).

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
