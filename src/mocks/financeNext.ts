import { http, HttpResponse } from 'msw';
import type {
  Asset,
  AssetPrice,
  CloseData,
  CloseItem,
  Partner,
  WriterRate,
} from '@/features/finance/nextApi';
import { forbidden, storage } from './session';

/**
 * The finance redesign's next phases (lang `NEXT-PLAN.md`): writers' rates, a pasted bank SMS,
 * holdings and the net worth, and a month's close. In-memory, reset with the session; Amir (a
 * superuser) holds every key, Fatemeh only reads the reports.
 */
const API = '/api/finance/v1';
const AMIR = 6;
const FATEMEH = 8;
const me = () => storage.get();
const owner = () => me() === AMIR;
const reader = () => me() === AMIR || me() === FATEMEH;
const conflict = (code: string) => HttpResponse.json({ detail: code, code }, { status: 409 });

let rates: WriterRate[] = [];
let assets: Asset[] = [];
let prices: AssetPrice[] = [];
let partners: Partner[] = [];
let shares: { partner: number; percent: string; starts: string }[] = [];
let items: CloseItem[] = [];
let closed = false;
let pasted: string[] = [];
let nextId = 9000;

export function resetFinanceNextMocks() {
  rates = [
    {
      id: 1,
      writer: null,
      kind: 'sop',
      amount: 4_000_000,
      starts: '2025-01-01',
      by: 'امیر',
      at: '2025-01-01T08:00:00Z',
    },
    {
      id: 2,
      writer: { id: 41, name: 'مینا نویسنده' },
      kind: 'sop',
      amount: 5_000_000,
      starts: '2025-06-01',
      by: 'امیر',
      at: '2025-06-01T08:00:00Z',
    },
    {
      id: 3,
      writer: null,
      kind: 'cv',
      amount: 1_500_000,
      starts: '2025-01-01',
      by: 'امیر',
      at: '2025-01-01T08:00:00Z',
    },
  ];
  assets = [
    {
      id: 1,
      kind: 'gold',
      title: 'سکهٔ امامی',
      holder: 'صندوق امانات ملت',
      currency: 'toman',
      amount: null,
      symbol: 'coin_emami',
      quantity: '20',
      depreciation: '0',
      starts: null,
      ends: null,
      person: null,
      instalment: null,
      note: '',
      is_active: true,
      value: 1_400_000_000,
      value_currency: 'toman',
      in_main: 13_333,
      missing_price: null,
      price_at: '2026-12-01T08:00:00Z',
      months: null,
    },
  ];
  prices = [
    {
      symbol: 'coin_emami',
      price: '70000000',
      currency: 'toman',
      at: '2026-12-01T08:00:00Z',
      by: 'مینا',
    },
  ];
  partners = [
    {
      id: 1,
      name: 'مهراد',
      role: 'founder',
      user: null,
      preference: [{ currency: 'usd', share: 100 }],
      is_active: true,
    },
    {
      id: 2,
      name: 'حسین',
      role: 'founder',
      user: null,
      preference: [{ currency: 'toman', share: 100 }],
      is_active: true,
    },
  ];
  shares = [
    { partner: 1, percent: '60', starts: '2025-03-21' },
    { partner: 2, percent: '40', starts: '2025-03-21' },
  ];
  items = [
    {
      kind: 'recurring',
      ref: 2,
      title: 'سرورها و اینترنت',
      amount: 600,
      currency: 'usd',
      paid: false,
      outcome: null,
      note: '',
      by: null,
    },
  ];
  closed = false;
  pasted = [];
  nextId = 9000;
}
resetFinanceNextMocks();

const worth = () => {
  const held = assets
    .filter((asset) => asset.is_active)
    .reduce((sum, asset) => sum + (asset.in_main ?? 0), 0);
  return {
    at: new Date().toISOString(),
    main_currency: 'usd' as const,
    assets: 31_500 + held,
    receivables: 12_600,
    payables: 21_200,
    net: 31_500 + held + 12_600 - 21_200,
    mix: [
      { key: 'accounts' as const, amount: 31_500 },
      ...(held ? [{ key: 'gold' as const, amount: held }] : []),
    ],
    missing_rates: [],
    missing_prices: [],
  };
};

function closeData(month: string): CloseData {
  const base = {
    month,
    may_close: owner(),
    may_reopen: owner(),
    partners,
    reserve_percent: '20',
  };
  const figures = {
    currency: 'usd' as const,
    in: { contract: 30_000, writing: 4_000 },
    out: { rent: 1_500, salary: 12_500 },
    total_in: 34_000,
    total_out: 14_000,
    profit: 20_000,
    per_currency: {
      toman: { in: 2_000_000_000, out: 500_000_000 },
      usd: { in: 6_000, out: 1_000 },
    },
    missing_rates: [],
    net_worth: worth(),
  };
  if (closed)
    return {
      ...base,
      state: 'closed',
      snapshot: {
        ...figures,
        split: { reserve: 4_000, distributable: 16_000, partners: { 1: 9_600, 2: 6_400 } },
      },
      closed_at: new Date().toISOString(),
      closed_by: 'امیر عابدی',
      payouts: [
        {
          partner: 1,
          wallet: 3,
          wallet_name: 'صندوق دلار دفتر',
          amount: 9_600,
          currency: 'usd',
          in_main: 9_600,
        },
        {
          partner: 2,
          wallet: 1,
          wallet_name: 'ملت، حساب اصلی',
          amount: 672_000_000,
          currency: 'toman',
          in_main: 6_400,
        },
      ],
    };
  return {
    ...base,
    state: 'draft',
    figures,
    items,
    shares: { 1: '60', 2: '40' },
    split: { reserve: 4_000, distributable: 16_000, partners: { 1: 9_600, 2: 6_400 } },
    legs: [
      { partner: 1, currency: 'usd', in_main: 9_600 },
      { partner: 2, currency: 'toman', in_main: 6_400 },
    ],
  };
}

export const financeNextHandlers = [
  http.get(`${API}/writers/rates/`, () =>
    reader()
      ? HttpResponse.json({
          rates,
          writers: [
            { id: 41, name: 'مینا نویسنده' },
            { id: 42, name: 'نگار کاظمی' },
          ],
          kinds: ['sop', 'cv', 'recommendation', 'ps', 'ds', 'pl'].map((value) => ({
            value,
            label: value,
          })),
          may_change: owner(),
        })
      : forbidden(),
  ),
  http.post(`${API}/writers/rates/`, async ({ request }) => {
    if (!owner()) return forbidden();
    const body = (await request.json()) as {
      writer: number | null;
      kind: string;
      amount: number;
      starts: string;
    };
    if (
      rates.some(
        (rate) =>
          (rate.writer?.id ?? null) === body.writer &&
          rate.kind === body.kind &&
          rate.starts === body.starts,
      )
    )
      return conflict('rate_exists');
    const rate: WriterRate = {
      id: ++nextId,
      writer: body.writer
        ? { id: body.writer, name: body.writer === 41 ? 'مینا نویسنده' : 'نگار کاظمی' }
        : null,
      kind: body.kind,
      amount: body.amount,
      starts: body.starts,
      by: 'امیر',
      at: new Date().toISOString(),
    };
    rates = [rate, ...rates];
    return HttpResponse.json(rate, { status: 201 });
  }),
  http.delete<{ id: string }>(`${API}/writers/rates/:id/`, ({ params }) => {
    if (!owner()) return forbidden();
    rates = rates.filter((rate) => rate.id !== Number(params.id));
    return new HttpResponse(null, { status: 204 });
  }),

  http.post<{ id: string }>(`${API}/accounts/:id/sms/paste/`, async ({ request }) => {
    const body = (await request.json()) as { text: string; preview?: boolean };
    const amount = Number(/واریز:([\d,]+)/.exec(body.text)?.[1]?.replaceAll(',', '') ?? NaN) / 10;
    if (!amount) return HttpResponse.json({ text: ['unread'], code: 'unread' }, { status: 400 });
    if (body.preview)
      return HttpResponse.json({
        direction: 'in',
        amount,
        occurred_at: new Date().toISOString(),
        balance: null,
        duplicate: pasted.includes(body.text),
      });
    if (pasted.includes(body.text)) return conflict('duplicate');
    pasted.push(body.text);
    return HttpResponse.json(
      { result: 'none', id: ++nextId, amount, direction: 'in', gap_closed: true, gaps_open: 0 },
      { status: 201 },
    );
  }),

  http.get(`${API}/assets/`, () =>
    reader()
      ? HttpResponse.json({
          main_currency: 'usd',
          results: assets,
          missing_rates: [],
          may_change: owner(),
        })
      : forbidden(),
  ),
  http.post(`${API}/assets/`, async ({ request }) => {
    if (!owner()) return forbidden();
    const body = (await request.json()) as Partial<Asset> & { kind: Asset['kind']; title: string };
    const asset: Asset = {
      id: ++nextId,
      kind: body.kind,
      title: body.title,
      holder: body.holder ?? '',
      currency: body.currency ?? 'toman',
      amount: body.amount ?? null,
      symbol: body.symbol ?? '',
      quantity: body.quantity ?? null,
      depreciation: '0',
      starts: null,
      ends: null,
      person: null,
      instalment: null,
      note: '',
      is_active: true,
      value: body.amount ?? null,
      value_currency: body.currency ?? 'toman',
      in_main: body.amount ? Math.round(body.amount / 105_000) : null,
      missing_price: null,
      price_at: null,
      months: null,
    };
    assets = [...assets, asset];
    return HttpResponse.json(asset, { status: 201 });
  }),
  http.post<{ id: string }>(`${API}/assets/:id/sell/`, ({ params }) => {
    if (!owner()) return forbidden();
    const asset = assets.find((item) => item.id === Number(params.id));
    if (!asset?.is_active) return conflict('sold');
    asset.is_active = false;
    return HttpResponse.json({ income: ++nextId }, { status: 201 });
  }),
  http.get(`${API}/assets/prices/`, () => (reader() ? HttpResponse.json(prices) : forbidden())),
  http.post(`${API}/assets/prices/`, async ({ request }) => {
    if (!owner()) return forbidden();
    const body = (await request.json()) as AssetPrice;
    const price = { ...body, at: new Date().toISOString(), by: 'امیر' };
    prices = [price, ...prices.filter((item) => item.symbol !== body.symbol)];
    return HttpResponse.json(price, { status: 201 });
  }),
  http.get(`${API}/networth/`, () => (reader() ? HttpResponse.json(worth()) : forbidden())),

  http.get<{ month: string }>(`${API}/closes/:month/`, ({ params }) =>
    reader() ? HttpResponse.json(closeData(params.month)) : forbidden(),
  ),
  http.post(`${API}/closes/:month/items/`, async ({ request }) => {
    if (!owner()) return forbidden();
    const body = (await request.json()) as { kind: string; ref: number; outcome: 'paid' | 'moved' };
    items = items.map((item) =>
      item.kind === body.kind && item.ref === body.ref
        ? { ...item, outcome: body.outcome, by: 'امیر عابدی' }
        : item,
    );
    return HttpResponse.json(body);
  }),
  http.post(`${API}/closes/:month/close/`, () => {
    if (!owner()) return forbidden();
    if (closed) return conflict('closed');
    if (items.some((item) => item.outcome === null))
      return HttpResponse.json({ detail: 'open', code: 'open_items' }, { status: 400 });
    closed = true;
    return HttpResponse.json({ state: 'closed', payouts: 2 });
  }),
  http.post(`${API}/closes/:month/reopen/`, () => {
    if (!owner()) return forbidden();
    closed = false;
    return HttpResponse.json({ state: 'reopened', needs_check: true });
  }),

  http.get(`${API}/partners/`, () =>
    reader() ? HttpResponse.json({ partners, shares, may_change: owner() }) : forbidden(),
  ),
  http.post(`${API}/partners/`, async ({ request }) => {
    if (!owner()) return forbidden();
    const body = (await request.json()) as Omit<Partner, 'id' | 'user' | 'is_active'>;
    const partner: Partner = { ...body, id: ++nextId, user: null, is_active: true };
    partners = [...partners, partner];
    return HttpResponse.json(partner, { status: 201 });
  }),
  http.patch<{ id: string }>(`${API}/partners/:id/`, async ({ params, request }) => {
    if (!owner()) return forbidden();
    const body = (await request.json()) as Partial<Partner>;
    partners = partners.map((partner) =>
      partner.id === Number(params.id) ? { ...partner, ...body } : partner,
    );
    return HttpResponse.json(partners.find((partner) => partner.id === Number(params.id)));
  }),
  http.post(`${API}/partners/shares/`, async ({ request }) => {
    if (!owner()) return forbidden();
    const body = (await request.json()) as {
      starts: string;
      shares: { partner: number; percent: string }[];
    };
    if (body.shares.reduce((sum, share) => sum + Number(share.percent), 0) !== 100)
      return HttpResponse.json({ shares: ['The shares must add up to 100%.'] }, { status: 400 });
    shares = [...body.shares.map((share) => ({ ...share, starts: '2026-11-22' })), ...shares];
    return new HttpResponse(null, { status: 201 });
  }),
];
