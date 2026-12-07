import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { FINANCE_API, FINANCE_KEY, type Currency } from './api';
import { LIVE_RATES_KEY, SETTINGS_KEY, type FinanceSettings, type LiveRates } from './settingsApi';

/** The settings' writes: each answers the settings as they are now, put straight in the cache. */
function useSettingsWrite<V>(send: (value: V) => Promise<FinanceSettings>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: (data) => {
      client.setQueryData(SETTINGS_KEY, data);
      // Totals elsewhere are shown in the main currency; the bubble shows the key's reminder.
      void client.invalidateQueries({ queryKey: FINANCE_KEY });
    },
  });
}

export const useMainCurrency = () =>
  useSettingsWrite((main_currency: Currency) =>
    api<FinanceSettings>(`${FINANCE_API}/settings/`, { method: 'PATCH', body: { main_currency } }),
  );

/** «یادآوری تمدید کلید»: the day the bubble and a task remind managers to renew Navasan's key. */
export const useRateReminder = () =>
  useSettingsWrite((rate_key_remind_on: string | null) =>
    api<FinanceSettings>(`${FINANCE_API}/settings/`, {
      method: 'PATCH',
      body: { rate_key_remind_on },
    }),
  );

/**
 * «به‌روزرسانی»: one more call to Navasan now (3 a Tehran day for every manager together). The
 * answer is the bubble's new state; the stored rates moved, so every total (and the settings'
 * rates) is read again. A failed call still answers 200 (`status: failing`) and counts. A refusal
 * (another manager used the last one, the key went) reads the bubble again, never the refresh.
 */
export function useRefreshRates() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<LiveRates>(`${FINANCE_API}/rates/live/refresh/`, { method: 'POST' }),
    onSuccess: (data) => {
      client.setQueryData(LIVE_RATES_KEY, data);
      void client.invalidateQueries({
        queryKey: FINANCE_KEY,
        predicate: (query) => query.queryKey[1] !== 'rates',
      });
    },
    onError: () => void client.invalidateQueries({ queryKey: LIVE_RATES_KEY }),
  });
}
