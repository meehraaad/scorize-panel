import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { FINANCE_API, FINANCE_KEY, type Currency } from './api';
import { SETTINGS_KEY, type FinanceSettings } from './settingsApi';

/** The settings' writes: each answers the settings as they are now, put straight in the cache. */
function useSettingsWrite<V>(send: (value: V) => Promise<FinanceSettings>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: (data) => {
      client.setQueryData(SETTINGS_KEY, data);
      // Totals elsewhere are shown in the main currency.
      void client.invalidateQueries({ queryKey: FINANCE_KEY });
    },
  });
}

export const useMainCurrency = () =>
  useSettingsWrite((main_currency: Currency) =>
    api<FinanceSettings>(`${FINANCE_API}/settings/`, { method: 'PATCH', body: { main_currency } }),
  );

export interface RateWrite {
  currency: Currency;
  rate: number;
  /** `per_main`: `rate` of `currency` is one main unit; `in_main`: one `currency` is `rate` main units. */
  direction: 'per_main' | 'in_main';
  /** Sent again after Django said the rate is far from the last one. */
  confirm?: boolean;
}

export const useNewRate = () =>
  useSettingsWrite((body: RateWrite) =>
    api<FinanceSettings>(`${FINANCE_API}/rates/`, { method: 'POST', body }),
  );
