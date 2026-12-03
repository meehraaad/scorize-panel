import { http, HttpResponse } from 'msw';
import type { BalanceGap, FlowAccount, FlowCurrency, FlowData } from '@/features/finance/api';
import { forbidden, notFound, storage } from './session';

/**
 * Fake «گردش و مغایرت» (lang `api/finance/v1/flow.py`, `finance/reconcile.py`, finance phase 2
 * part 6). Fatemeh (8) holds the reports key and reads it; Amir (6, a superuser) also explains gaps.
 * Mellat 4421 (held by Maryam Sadeghi) has one open gap: 1,200,000 left between two balances with
 * no message. Saman 9012 agrees with its bank; Pasargad's SMS carry no balance; the dollar cash box
 * and the euro account have no bank SMS at all.
 */
const API = '/api/finance/v1';
const AMIR = 6;
const FATEMEH = 8;
const READERS = new Set([AMIR, FATEMEH]);

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

const holder = { id: 40, name: 'مریم صادقی' };

function openGap(): BalanceGap {
  return {
    id: 71,
    state: 'open',
    expected: 23_290_000,
    observed: 22_090_000,
    difference: -1_200_000,
    before: { id: 501, at: hoursAgo(5), balance: 18_740_000 },
    after: { id: 504, at: hoursAgo(3), balance: 22_090_000 },
    created_at: hoursAgo(3),
    resolved_at: null,
    note: '',
    by: null,
    explained_at: null,
    may_explain: false,
    steps: [
      { id: 502, at: hoursAgo(4.5), direction: 'in', amount: 4_800_000, balance: null },
      { id: 503, at: hoursAgo(4), direction: 'out', amount: 250_000, balance: null },
    ],
    more_steps: false,
  };
}

function base(): FlowAccount[] {
  const empty = { payments: 0, payments_count: 0, incomes: 0, total: 0 };
  const none = { expenses: 0, unexplained: 0, unexplained_count: 0, total: 0 };
  return [
    {
      account: {
        id: 1,
        name: 'ملت، حساب اصلی',
        title: 'ملت، حساب اصلی',
        bank: 'ملت',
        tail: '4421',
        currency: 'toman',
      },
      kind: 'account',
      active: true,
      holder,
      in: { payments: 62_600_000, payments_count: 14, incomes: 0, total: 62_600_000 },
      out: {
        expenses: 18_420_000,
        unexplained: 2_050_000,
        unexplained_count: 2,
        total: 20_470_000,
      },
      transfers: { in: 0, out: 5_000_000 },
      net: 37_130_000,
      check: 'gap',
      bank: { balance: 22_090_000, at: hoursAgo(3), ledger: 23_290_000, difference: -1_200_000 },
      ledger: 23_290_000,
      open_asks: 2,
      gaps: [openGap()],
    },
    {
      account: {
        id: 2,
        name: 'سامان، فروش',
        title: 'سامان، فروش',
        bank: 'سامان',
        tail: '9012',
        currency: 'toman',
      },
      kind: 'account',
      active: true,
      holder,
      in: { payments: 22_000_000, payments_count: 6, incomes: 0, total: 22_000_000 },
      out: { expenses: 8_000_000, unexplained: 0, unexplained_count: 0, total: 8_000_000 },
      transfers: { in: 5_000_000, out: 0 },
      net: 19_000_000,
      check: 'ok',
      bank: { balance: 41_500_000, at: hoursAgo(1), ledger: 41_500_000, difference: 0 },
      ledger: 41_500_000,
      open_asks: 0,
      gaps: [],
    },
    {
      account: {
        id: 4,
        name: 'پاسارگاد، دفتر',
        title: 'پاسارگاد، دفتر',
        bank: 'پاسارگاد',
        tail: '8810',
        currency: 'toman',
      },
      kind: 'account',
      active: true,
      holder: null,
      in: empty,
      out: none,
      transfers: { in: 0, out: 0 },
      net: 0,
      check: 'no_balance',
      bank: null,
      ledger: 3_000_000,
      open_asks: 0,
      gaps: [],
    },
    {
      account: {
        id: 3,
        name: 'صندوق دلار دفتر',
        title: 'صندوق دلار دفتر',
        bank: '',
        tail: '',
        currency: 'usd',
      },
      kind: 'cash',
      active: true,
      holder: null,
      in: { payments: 2_400, payments_count: 2, incomes: 0, total: 2_400 },
      out: { expenses: 300, unexplained: 0, unexplained_count: 0, total: 300 },
      transfers: { in: 0, out: 0 },
      net: 2_100,
      check: 'no_sms',
      bank: null,
      ledger: 5_100,
      open_asks: 0,
      gaps: [],
    },
  ];
}

let accounts = base();

export function resetFlowMocks() {
  accounts = base();
}

function totals(rows: FlowAccount[]): FlowCurrency[] {
  const found = new Map<string, FlowCurrency>();
  for (const row of rows) {
    const currency = row.account.currency;
    const total = found.get(currency) ?? {
      currency,
      in: 0,
      out: 0,
      unexplained: 0,
      moved: 0,
      net: 0,
      accounts: 0,
      open_gaps: 0,
      open_asks: 0,
      unchecked: 0,
    };
    total.in += row.in.total;
    total.out += row.out.total;
    total.unexplained += row.out.unexplained;
    total.moved += row.transfers.out;
    total.net += row.in.total - row.out.total;
    total.accounts += 1;
    total.open_gaps += row.gaps.filter((gap) => gap.state === 'open').length;
    total.open_asks += row.open_asks;
    total.unchecked += row.check === 'no_sms' || row.check === 'no_balance' ? 1 : 0;
    found.set(currency, total);
  }
  return [...found.values()];
}

const me = () => storage.get();
const today = () => new Date().toISOString().slice(0, 10);

export const flowHandlers = [
  http.get(`${API}/flow/`, ({ request }) => {
    if (!READERS.has(me() ?? 0)) return forbidden();
    const params = new URL(request.url).searchParams;
    const rows = accounts.map((row) => ({
      ...row,
      gaps: row.gaps.map((gap) => ({ ...gap, may_explain: gap.state === 'open' && me() === AMIR })),
    }));
    const body: FlowData = {
      from: params.get('from') ?? today(),
      to: params.get('to') ?? today(),
      currencies: totals(rows),
      accounts: rows,
    };
    return HttpResponse.json(body);
  }),

  http.post(`${API}/gaps/:id/explain/`, async ({ params, request }) => {
    if (!READERS.has(me() ?? 0)) return forbidden();
    const row = accounts.find((item) => item.gaps.some((gap) => gap.id === Number(params.id)));
    const gap = row?.gaps.find((item) => item.id === Number(params.id));
    if (!row || !gap || me() !== AMIR) return notFound();
    const body = (await request.json()) as { note?: unknown };
    const note = typeof body.note === 'string' ? body.note.trim() : '';
    if (note.length < 3)
      return HttpResponse.json(
        { note: ['Ensure this field has at least 3 characters.'] },
        { status: 400 },
      );
    if (gap.state !== 'open')
      return HttpResponse.json({ detail: 'Conflict.', code: 'not_open' }, { status: 409 });
    Object.assign(gap, {
      state: 'explained',
      note,
      by: { id: 10, name: 'امیر عابدی' },
      explained_at: new Date().toISOString(),
      steps: [],
    });
    if (!row.gaps.some((item) => item.state === 'open')) row.check = 'ok';
    return HttpResponse.json({ ...gap, may_explain: false });
  }),
];
