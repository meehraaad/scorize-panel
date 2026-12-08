import type { LiveRates } from './settingsApi';

/** What the rates bubble's warning dot means, most pressing first; null when all is well. */
export function warningOf(data: LiveRates) {
  if (data.status === 'failing') return 'failing' as const;
  if (data.key_reminder_due) return 'renew' as const;
  if (data.status === 'stale') return 'stale' as const;
  return null;
}
