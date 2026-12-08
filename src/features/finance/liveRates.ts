import type { Currency } from './api';
import type { LiveRates } from './settingsApi';

// Kept out of `./settingsApi` (part of the panel's first load): only the lazy rates list, the
// settings page and the handover dialog read these.

/** Why Navasan's last call failed. */
export type LiveError = 'unauthorized' | 'limit' | 'unavailable' | 'bad_data' | 'far' | 'network';
export const LIVE_ERRORS: readonly LiveError[] = [
  'unauthorized',
  'limit',
  'unavailable',
  'bad_data',
  'far',
  'network',
];
export const liveError = (error: string | null): LiveError | null =>
  LIVE_ERRORS.find((known) => known === error) ?? null;

/**
 * A rate to start a form from: one `currency` in tomans and when, only while the rates are
 * current (status `ok`, this currency not old). Otherwise none: the user types their own.
 */
export function liveSuggestion(data: LiveRates | undefined, currency: Currency) {
  if (currency === 'toman' || data?.status !== 'ok') return null;
  const row = data.rates.find((rate) => rate.currency === currency);
  return row?.toman && row.at && !row.stale ? { toman: row.toman, at: row.at } : null;
}
