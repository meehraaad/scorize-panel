import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import type { Currency } from './api';

/**
 * «تنظیمات مالی › ارز اصلی و نرخ‌ها» (lang `api/finance/v1/settings/`, `rates/`): the currency totals
 * are shown in, and each other currency's latest rate against it (Navasan's, or finance's own). Kept
 * apart from `./api` so the panel's first load carries only these queries.
 */
// `FINANCE_KEY` and `FINANCE_API` spelled out: importing `./api` here splits it into a chunk of its own.
export const SETTINGS_KEY = ['finance', 'settings'] as const;

export interface Rate {
  currency: Currency;
  /** One of `currency` in main-currency units (an euro is 1.08 dollars); null without a rate. */
  in_main: number | null;
  /** `currency` units in one main-currency unit (105,000 tomans a dollar). */
  per_main: number | null;
  at: string | null;
  source: 'auto' | 'manual' | null;
  by: string | null;
}

export interface FinanceSettings {
  main_currency: Currency;
  /** Only a manager of every account changes the main currency or enters a rate. */
  can_edit: boolean;
  rates: Rate[];
  /** The day to be reminded to renew Navasan's free key (`YYYY-MM-DD`); null for everyone else. */
  rate_key_remind_on?: string | null;
}

export const settingsQuery = queryOptions({
  queryKey: SETTINGS_KEY,
  queryFn: () => api<FinanceSettings>('/finance/v1/settings/'),
});

// The header's rates bubble (lang `rates/live/`, docs/finance/live-rates.md).
export const LIVE_RATES_KEY = ['finance', 'rates', 'live'] as const;

export interface LiveRate {
  currency: Exclude<Currency, 'toman'>;
  /** One unit in tomans now; null without a rate. */
  toman: number | null;
  /** Tomans up or down since yesterday, from Navasan's last good call; null when unknown. */
  change: number | null;
  at: string | null;
  source: 'auto' | 'manual' | null;
}

export interface LiveRates {
  source: 'navasan' | 'tgju';
  /** `not_configured`: Navasan has no key here; `failing`: the last call failed; `stale`: no automatic rate in 36 h. */
  status: 'ok' | 'stale' | 'failing' | 'not_configured';
  rates: LiveRate[];
  fetched_at: string | null;
  /** Why the last call failed (`unauthorized`, `limit`, `unavailable`, `bad_data`, `far`, `network`). */
  error: string | null;
  error_at: string | null;
  /** Managers of every account (and superusers) only; false or null for everyone else. */
  can_refresh: boolean;
  refreshes_left: number | null;
  key_reminder_on: string | null;
  key_reminder_due: boolean;
}

/** Django caches it for an hour, so the panel does too: one read per hour per tab, not per page. */
export const liveRatesQuery = queryOptions({
  queryKey: LIVE_RATES_KEY,
  queryFn: ({ signal }) => api<LiveRates>('/finance/v1/rates/live/', { signal }),
  staleTime: 60 * 60_000,
  gcTime: 2 * 60 * 60_000,
  refetchOnWindowFocus: false,
});

/** Tomans in one `currency` now (1 for the toman); null without a rate. */
export const liveToman = (data: LiveRates | undefined, currency: Currency) =>
  currency === 'toman'
    ? 1
    : (data?.rates.find((rate) => rate.currency === currency)?.toman ?? null);
