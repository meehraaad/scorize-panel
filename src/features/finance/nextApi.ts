import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { FINANCE_API, FINANCE_KEY, type Currency, type Named } from './api';
import { BOARD_KEY, type MonthValue } from './boardApi';

/**
 * The finance redesign's next phases (lang `docs/finance/redesign/NEXT-PLAN.md`): writers' rates,
 * a pasted bank SMS, assets and the net worth, and a month's close. Queries sit under
 * `FINANCE_KEY`, so a money write refreshes them with the rest.
 */
export const CLOSE_PERMISSION = 'can_close_month';

// Writers' rates (lang `obligations.WriterRatesView`).

export interface WriterRate {
  id: number;
  /** Null: the kind's default. */
  writer: Named | null;
  kind: string;
  amount: number;
  starts: string;
  by: string;
  at: string;
}

export interface WriterRatesData {
  rates: WriterRate[];
  writers: Named[];
  kinds: { value: string; label: string }[];
  may_change: boolean;
}

export const writerRatesQuery = queryOptions({
  queryKey: [...FINANCE_KEY, 'writer-rates'],
  queryFn: ({ signal }) => api<WriterRatesData>(`${FINANCE_API}/writers/rates/`, { signal }),
});

// A pasted bank SMS (lang `deposits.PasteView`).

export interface PastePreview {
  direction: 'in' | 'out';
  amount: number;
  occurred_at: string | null;
  balance: number | null;
  duplicate: boolean;
}

export interface Pasted {
  result: string;
  id: number;
  amount: number;
  direction: 'in' | 'out';
  gap_closed: boolean;
  gaps_open: number;
}

// Assets (lang `assets.py`).

export type AssetKind = 'deposit' | 'gold' | 'crypto' | 'foreign_account' | 'equipment' | 'loan';
export const ASSET_KINDS: readonly AssetKind[] = [
  'deposit',
  'gold',
  'crypto',
  'foreign_account',
  'equipment',
  'loan',
];

export interface Asset {
  id: number;
  kind: AssetKind;
  title: string;
  holder: string;
  currency: Currency;
  amount: number | null;
  symbol: string;
  quantity: string | null;
  depreciation: string;
  starts: string | null;
  ends: string | null;
  person: Named | null;
  instalment: number | null;
  note: string;
  is_active: boolean;
  /** In `value_currency`; null: its symbol has no price yet. */
  value: number | null;
  value_currency: Currency;
  in_main: number | null;
  missing_price: string | null;
  price_at: string | null;
  months: number | null;
}

export interface AssetsData {
  main_currency: Currency;
  results: Asset[];
  missing_rates: Currency[];
  may_change: boolean;
}

export const assetsQuery = queryOptions({
  queryKey: [...BOARD_KEY, 'assets'],
  queryFn: ({ signal }) => api<AssetsData>(`${FINANCE_API}/assets/`, { signal }),
});

export interface AssetPrice {
  symbol: string;
  price: string | null;
  currency?: Currency;
  at?: string;
  by?: string;
}

export const pricesQuery = queryOptions({
  queryKey: [...BOARD_KEY, 'asset-prices'],
  queryFn: ({ signal }) => api<AssetPrice[]>(`${FINANCE_API}/assets/prices/`, { signal }),
});

export interface NetWorth {
  at: string;
  main_currency: Currency;
  assets: number;
  receivables: number;
  payables: number;
  net: number;
  mix: { key: 'accounts' | AssetKind; amount: number }[];
  missing_rates: Currency[];
  missing_prices: string[];
}

export const netWorthQuery = queryOptions({
  queryKey: [...BOARD_KEY, 'networth'],
  queryFn: ({ signal }) => api<NetWorth>(`${FINANCE_API}/networth/`, { signal }),
});

// A month's close (lang `closing.py`).

export interface Partner {
  id: number;
  name: string;
  role: 'founder' | 'partner' | 'investor';
  user: number | null;
  preference: { currency: Currency; share: number }[];
  is_active: boolean;
}

export interface CloseItem {
  /** `receipts`: card transfers and deposits of the month waiting for a decision (decided in «تراکنش‌ها»). */
  kind: 'recurring' | 'writer' | 'payroll' | 'receipts' | 'carried';
  ref: number;
  title: string;
  amount: number;
  currency: Currency;
  paid: boolean;
  outcome: 'paid' | 'moved' | null;
  note: string;
  by: string | null;
}

export interface CloseLeg {
  partner: number;
  currency: Currency;
  in_main: number;
}

export interface CloseFigures {
  currency: Currency;
  in: Record<string, number>;
  out: Record<string, number>;
  total_in: number;
  total_out: number;
  profit: number;
  per_currency: Record<string, { in: number; out: number }>;
  missing_rates: Currency[];
  net_worth: NetWorth;
}

export interface CloseSplit {
  reserve: number;
  distributable: number;
  partners: Record<string, number>;
}

export interface CloseData {
  month: MonthValue;
  state: 'draft' | 'closed' | 'reopened';
  may_close: boolean;
  may_reopen: boolean;
  partners: Partner[];
  needs_check?: boolean;
  reopen_reason?: string;
  figures?: CloseFigures;
  items?: CloseItem[];
  reserve_percent: string;
  shares?: Record<string, string>;
  split?: CloseSplit;
  /** What an earlier close (before a reopen) already paid each partner, in the main currency. */
  paid?: Record<string, number>;
  legs?: CloseLeg[];
  wallets?: {
    id: number;
    title: string;
    currency: Currency;
    is_default: boolean;
    is_active: boolean;
  }[];
  snapshot?: CloseFigures & { split: CloseSplit };
  closed_at?: string;
  closed_by?: string | null;
  payouts?: {
    partner: number;
    wallet: number;
    wallet_name: string;
    amount: number;
    currency: Currency;
    in_main: number;
  }[];
}

export const closeQuery = (month: MonthValue) =>
  queryOptions({
    queryKey: [...BOARD_KEY, 'close', month],
    queryFn: ({ signal }) => api<CloseData>(`${FINANCE_API}/closes/${month}/`, { signal }),
  });

export interface PartnersData {
  partners: Partner[];
  shares: { partner: number; percent: string; starts: string }[];
  may_change: boolean;
}

export const partnersQuery = queryOptions({
  queryKey: [...FINANCE_KEY, 'partners'],
  queryFn: ({ signal }) => api<PartnersData>(`${FINANCE_API}/partners/`, { signal }),
});
