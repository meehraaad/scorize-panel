import { http, HttpResponse } from 'msw';
import type { Currency } from '@/features/finance/api';
import type { FinanceSettings, Rate } from '@/features/finance/settingsApi';
import { forbidden, storage } from './session';

/**
 * Fake «تنظیمات مالی › ارز اصلی و نرخ‌ها» (lang `api/finance/v1/currency.py`). Rates are kept as in
 * Django: one of each currency in dollars. Amir (user 6) manages every account and changes them;
 * Fatemeh (user 8, reviewer and reports) reads them.
 */
const API = '/api/finance/v1';
const AMIR = 6;
const FATEMEH = 8;
const CURRENCIES: readonly Currency[] = ['usd', 'eur', 'cad', 'pound', 'toman'];

let main: Currency = 'usd';
/** Dollars for one unit, with when and how it was set. */
let rates: Partial<Record<Currency, { usd: number; at: string; by: string | null }>> = {};

export function resetSettingsMocks() {
  main = 'usd';
  const at = new Date(Date.now() - 3_600_000).toISOString();
  rates = {
    usd: { usd: 1, at, by: null },
    toman: { usd: 1 / 105_000, at, by: null },
    eur: { usd: 1.08, at, by: null },
    cad: { usd: 0.73, at, by: null },
  };
}
resetSettingsMocks();

const me = () => storage.get();

function settings(): FinanceSettings {
  const mainUsd = rates[main]?.usd ?? null;
  return {
    main_currency: main,
    can_edit: me() === AMIR,
    rates: CURRENCIES.filter((currency) => currency !== main).map((currency): Rate => {
      const own = rates[currency];
      const inMain = own && mainUsd ? own.usd / mainUsd : null;
      return {
        currency,
        in_main: inMain,
        per_main: inMain ? 1 / inMain : null,
        at: own?.at ?? null,
        source: own ? (own.by ? 'manual' : 'auto') : null,
        by: own?.by ?? null,
      };
    }),
  };
}

export const settingsHandlers = [
  http.get(`${API}/settings/`, () =>
    me() === AMIR || me() === FATEMEH ? HttpResponse.json(settings()) : forbidden(),
  ),
  http.patch(`${API}/settings/`, async ({ request }) => {
    if (me() !== AMIR) return forbidden();
    const body = (await request.json()) as { main_currency: Currency };
    main = body.main_currency;
    return HttpResponse.json(settings());
  }),
  http.post(`${API}/rates/`, async ({ request }) => {
    if (me() !== AMIR) return forbidden();
    const body = (await request.json()) as {
      currency: Currency;
      rate: number;
      direction: 'per_main' | 'in_main';
      confirm?: boolean;
    };
    const mainUsd = rates[main]?.usd;
    if (!mainUsd) return HttpResponse.json({ detail: 'no rate', code: 'no_rate' }, { status: 409 });
    const inMain = body.direction === 'in_main' ? body.rate : 1 / body.rate;
    const known = rates[body.currency];
    const ratio = known ? inMain / (known.usd / mainUsd) : 1;
    if (!body.confirm && (ratio > 2 || ratio < 0.5))
      return HttpResponse.json({ detail: 'far', code: 'far' }, { status: 409 });
    rates[body.currency] = {
      usd: inMain * mainUsd,
      at: new Date().toISOString(),
      by: 'امیر عابدی',
    };
    return HttpResponse.json(settings());
  }),
];
