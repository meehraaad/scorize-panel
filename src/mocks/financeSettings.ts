import { http, HttpResponse } from 'msw';
import type { Currency } from '@/features/finance/api';
import type { FinanceSettings, LiveRates, Rate } from '@/features/finance/settingsApi';
import { forbidden, storage } from './session';

/**
 * Fake «تنظیمات مالی › ارز اصلی و نرخ‌ها» (lang `api/finance/v1/currency.py`). Rates are kept as in
 * Django: one of each currency in dollars. Amir (user 6) manages every account and changes them;
 * Fatemeh (user 8, reviewer and reports) reads them. The header's bubble (`rates/live/`) reads the
 * same rates in tomans; Amir refreshes it 3 times a day and sets the key's renewal reminder.
 */
const API = '/api/finance/v1';
const AMIR = 6;
const FATEMEH = 8;
const CURRENCIES: readonly Currency[] = ['usd', 'eur', 'cad', 'pound', 'toman'];

let main: Currency = 'usd';
/** Dollars for one unit, with when and how it was set. */
let rates: Partial<Record<Currency, { usd: number; at: string; by: string | null }>> = {};
let refreshesLeft = 3;
let remindOn: string | null = null;
/** The live state a test sets (`setLiveMock`): a failed call, old rates, no key. */
let liveState: Pick<LiveRates, 'status' | 'error' | 'error_at'> = {
  status: 'ok',
  error: null,
  error_at: null,
};

export function setLiveMock(state: Partial<typeof liveState> & { remindOn?: string | null }) {
  const { remindOn: day, ...rest } = state;
  liveState = { ...liveState, ...rest };
  if (day !== undefined) remindOn = day;
}

export function resetSettingsMocks() {
  main = 'usd';
  refreshesLeft = 3;
  remindOn = null;
  liveState = { status: 'ok', error: null, error_at: null };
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
    rate_key_remind_on: me() === AMIR ? remindOn : null,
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

const LIVE: readonly Exclude<Currency, 'toman'>[] = ['usd', 'eur', 'pound', 'cad'];
const CHANGE: Partial<Record<Currency, number>> = { usd: 300, eur: -200, cad: 100 };

function live(): LiveRates {
  const manager = me() === AMIR;
  const toman = rates.toman?.usd;
  const today = new Date().toISOString().slice(0, 10);
  return {
    source: 'navasan',
    ...liveState,
    rates: LIVE.map((currency) => {
      const own = rates[currency];
      return {
        currency,
        toman: own && toman ? Math.round(own.usd / toman) : null,
        change: CHANGE[currency] ?? null,
        at: own?.at ?? null,
        source: own ? (own.by ? 'manual' : 'auto') : null,
      };
    }),
    fetched_at: rates.usd?.at ?? null,
    can_refresh: manager && liveState.status !== 'not_configured',
    refreshes_left: manager ? refreshesLeft : null,
    key_reminder_on: manager ? remindOn : null,
    key_reminder_due: manager && remindOn !== null && remindOn <= today,
  };
}

export const settingsHandlers = [
  http.get(`${API}/rates/live/`, () =>
    me() === AMIR || me() === FATEMEH ? HttpResponse.json(live()) : forbidden(),
  ),
  http.post(`${API}/rates/live/refresh/`, () => {
    if (me() !== AMIR) return forbidden();
    if (refreshesLeft <= 0)
      return HttpResponse.json(
        { detail: 'refreshes used up', code: 'refresh_limit' },
        { status: 429 },
      );
    refreshesLeft -= 1;
    const at = new Date().toISOString();
    for (const currency of LIVE) {
      const own = rates[currency];
      if (own && !own.by) own.at = at;
    }
    liveState = { status: 'ok', error: null, error_at: null };
    return HttpResponse.json(live());
  }),
  http.get(`${API}/settings/`, () =>
    me() === AMIR || me() === FATEMEH ? HttpResponse.json(settings()) : forbidden(),
  ),
  http.patch(`${API}/settings/`, async ({ request }) => {
    if (me() !== AMIR) return forbidden();
    const body = (await request.json()) as {
      main_currency?: Currency;
      rate_key_remind_on?: string | null;
    };
    if (body.main_currency) main = body.main_currency;
    if (body.rate_key_remind_on !== undefined) remindOn = body.rate_key_remind_on;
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
