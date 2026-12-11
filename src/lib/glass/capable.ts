/**
 * Whether this device draws the bottom tabs' liquid-glass lens (src/vendor/liquid-glass, WebGL2).
 * The lens only works while the selected tab changes, but it is still a WebGL context and ~30 KB
 * of script, so it stays off where it would cost the most or be unwanted: no WebGL2, reduced
 * motion or transparency, Data Saver, and low-end devices (under 4 GB of memory where the browser
 * says, under 4 cores). Everywhere else the flat highlight is the same look without the motion.
 * `localStorage['scorize.glassNav'] = 'on' | 'off'` overrides it, for testing on a device.
 */
export function glassNavCapable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const forced = localStorage.getItem('scorize.glassNav');
    if (forced === 'on') return true;
    if (forced === 'off') return false;
  } catch {
    // Storage blocked: decide from the device.
  }
  if (!('WebGL2RenderingContext' in window)) return false;
  if (
    matchMedia('(prefers-reduced-motion: reduce)').matches ||
    matchMedia('(prefers-reduced-transparency: reduce)').matches
  )
    return false;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  if (nav.connection?.saveData) return false;
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 4) return false;
  return (nav.hardwareConcurrency || 0) >= 4;
}

/** Whether `backdrop-filter: url(#…)` draws here: Chromium only (Safari and Firefox would show no glass). */
export function svgBackdropSupported(): boolean {
  return typeof navigator !== 'undefined' && 'userAgentData' in navigator;
}
