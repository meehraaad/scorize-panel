import { useState } from 'react';
import { useUser } from '@/lib/auth/session';

/**
 * The password «من» was opened with, kept in memory only (never stored), for one user and for 15
 * minutes: «نمایش فیش» on «این ماه», another tab and back, or another month send it again, so it
 * is asked once. Django checks it on every read (`api.core.password_gate`). Not React state: the
 * panel remounts «من» on every tab (its Suspense is keyed by the path).
 */
const KEEP_MS = 15 * 60_000;
let kept: { user: number; password: string; at: number } | null = null;

/** The kept password if it is this user's and still fresh; an expired one is forgotten. */
function current(user: number): string | null {
  if (kept && Date.now() - kept.at >= KEEP_MS) kept = null;
  return kept && kept.user === user ? kept.password : null;
}

export function useMeUnlock() {
  const user = useUser();
  // Only to render again when it changes: the value is read fresh on every render, so a page left
  // open past the 15 minutes asks again instead of sending an old password
  const [, setVersion] = useState(0);
  const setPassword = (next: string | null) => {
    kept = next === null ? null : { user: user.id, password: next, at: Date.now() };
    setVersion((version) => version + 1);
  };
  return { password: current(user.id), setPassword };
}

/** Forgets the kept password (tests; each starts locked). */
export function forgetMeUnlock() {
  kept = null;
}
