import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import type { Currency } from './api';

/**
 * «تنظیمات مالی › ارز اصلی و نرخ‌ها» (lang `api/finance/v1/settings/`, `rates/`): the currency totals
 * are shown in, and each other currency's latest rate against it (tgju's, or finance's own). Kept
 * apart from `./api` so the panel's first load carries only this query.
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
}

export const settingsQuery = queryOptions({
  queryKey: SETTINGS_KEY,
  queryFn: () => api<FinanceSettings>('/finance/v1/settings/'),
});
