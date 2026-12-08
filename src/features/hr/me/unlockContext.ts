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

export function useMeUnlock() {
  const user = useUser();
  const [password, setState] = useState<string | null>(() =>
    kept && kept.user === user.id && Date.now() - kept.at < KEEP_MS ? kept.password : null,
  );
  const setPassword = (next: string | null) => {
    kept = next === null ? null : { user: user.id, password: next, at: Date.now() };
    setState(next);
  };
  return { password, setPassword };
}

/** Forgets the kept password (tests; each starts locked). */
export function forgetMeUnlock() {
  kept = null;
}
