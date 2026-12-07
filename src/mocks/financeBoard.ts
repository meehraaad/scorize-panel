import { http, HttpResponse } from 'msw';
import type { Currency, ExpenseCategory } from '@/features/finance/api';
import type {
  LedgerRow,
  MonthLine,
  ObligationsData,
  OverviewAccount,
  RecurringPayment,
  Transaction,
  TransactionTab,
} from '@/features/finance/boardApi';
import { accountState, receivedState, reviewState } from './finance';
import { cashState } from './financeCash';
import { outgoingState } from './financeOutgoing';
import { forbidden, notFound, pageOf, storage } from './session';

/**
 * The redesigned finance pages (lang `month.py`, `waiting.py`, `transactions.py`, `overview.py`,
 * `ledger.py`, `obligations.py`), made from the other finance mocks' own state, so a receipt
 * confirmed or a withdrawal explained there leaves these lists too. The main currency is the dollar,
 * at fixed rates.
 */
const API = '/api/finance/v1';
const AMIR = 6;
const FATEMEH = 8;
const REPORTS = new Set([AMIR, FATEMEH]);
const ALL_EXPENSES = new Set([AMIR]);
/** Dollars in one unit of each currency. */
const IN_USD: Record<Currency, number> = {
  usd: 1,
  eur: 1.08,
  cad: 0.73,
  pound: 1.27,
  toman: 1 / 105_000,
};
const usd = (amount: number, currency: Currency) => Math.round(amount * IN_USD[currency]);
const toman = (amount: number, currency: Currency) =>
  Math.round((amount * IN_USD[currency]) / IN_USD.toman);
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const daysFrom = (days: number) => {
  const day = new Date();
  day.setDate(day.getDate() + days);
  return day.toISOString().slice(0, 10);
};
const holds = (keys: Set<number>) => {
  const user = storage.get();
  return user !== null && keys.has(user);
};

let recurring: RecurringPayment[] = [];
let paid = new Set<number>();
let writersPaid = new Set<number>();
let reminded: number[] = [];
let nextId = 5000;

export function resetFinanceBoardMocks() {
  recurring = [
    {
      id: 1,
      title: 'اجارهٔ دفتر',
      category: 'rent',
      amount: 150_000_000,
      currency: 'toman',
      day: 5,
      wallet: 1,
      is_active: true,
    },
    {
      id: 2,
      title: 'سرورها و اینترنت',
      category: 'technical',
      amount: 600,
      currency: 'usd',
      day: 15,
      wallet: null,
      is_active: true,
    },
  ];
  paid = new Set([1]);
  writersPaid = new Set();
  reminded = [];
  nextId = 5000;
}
resetFinanceBoardMocks();

/** The month: `1405-09`, the Persian month of today in these mocks. */
const MONTH = '1405-09';

function transactions(): Transaction[] {
  const rows: Transaction[] = [];
  const review = reviewState();
  for (const item of review?.receipts ?? [])
    if (item.account)
      rows.push({
        key: `r${String(item.id)}`,
        kind: 'receipt',
        id: item.id,
        at: item.uploaded_at ?? item.created_at,
        direction: 'in',
        amount: item.amount,
        currency: 'toman',
        account: { ...item.account, currency: 'toman' },
        holder: item.holder,
        title: item.title,
        party: item.customer?.name ?? '',
        status: item.can_decide ? 'waiting_me' : 'waiting_other',
        has_file: item.receipt_url !== null,
        receipt: item,
        deposit: null,
        outgoing: null,
      });
  for (const item of review?.deposits ?? [])
    rows.push({
      key: `d${String(item.id)}`,
      kind: 'deposit',
      id: item.id,
      at: item.occurred_at ?? item.received_at,
      direction: 'in',
      amount: item.amount,
      currency: 'toman',
      account: { ...item.account, currency: 'toman' },
      holder: item.holder,
      title: '',
      party: '',
      status: item.mine ? 'waiting_me' : 'waiting_other',
      has_file: false,
      receipt: null,
      deposit: item,
      outgoing: null,
    });
  for (const item of receivedState() ?? [])
    rows.push({
      key: `p${String(item.id)}`,
      kind: 'payment',
      id: item.id,
      at: item.received_at,
      direction: 'in',
      amount: item.amount,
      currency: item.currency,
      account: { ...item.account, currency: item.currency },
      holder: null,
      title: item.items.join('، '),
      party: item.customer?.name ?? '',
      status: item.method === 'online' ? 'online' : 'confirmed',
      has_file: item.receipt_url !== null,
      receipt: null,
      deposit: null,
      outgoing: null,
    });
  for (const item of outgoingState() ?? []) {
    const withdrawal = item.state === 'open';
    rows.push({
      key: withdrawal ? `w${String(item.withdrawal)}` : `e${String(item.expense?.id)}`,
      kind: withdrawal ? 'withdrawal' : 'expense',
      id: withdrawal ? (item.withdrawal ?? 0) : (item.expense?.id ?? 0),
      at: item.at,
      direction: 'out',
      amount: item.amount,
      currency: item.currency,
      account: item.account,
      holder: item.ask?.holder?.name ?? null,
      title: item.expense?.title ?? '',
      party: '',
      status: withdrawal ? 'unexplained' : 'booked',
      has_file: Boolean(item.expense?.file),
      receipt: null,
      deposit: null,
      outgoing: item,
      suggestion: item.ask?.match?.title ?? null,
    });
  }
  return rows.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
}

const IN_KINDS = new Set(['payment', 'receipt', 'income', 'deposit']);
const waitingRow = (row: Transaction) =>
  row.status === 'waiting_me' || row.status === 'waiting_other' || row.status === 'unexplained';

function line(key: string, rows: { amount: number; currency: Currency }[]): MonthLine {
  const real = new Map<Currency, number>();
  for (const row of rows) real.set(row.currency, (real.get(row.currency) ?? 0) + row.amount);
  const amount = rows.reduce((sum, row) => sum + usd(row.amount, row.currency), 0);
  return {
    key: key as MonthLine['key'],
    amount,
    count: rows.length,
    real: [...real.entries()].map(([currency, value]) => ({ currency, amount: value })),
    before: Math.round(amount * 0.85),
  };
}

function overviewAccounts(): OverviewAccount[] {
  return (accountState() ?? [])
    .filter((account) => account.kind === 'account' && account.is_active)
    .map((account, index) => ({
      account: {
        id: account.id,
        name: account.name,
        title: account.title,
        bank: account.bank,
        tail: account.tail,
        currency: account.currency,
      },
      holder: account.manager,
      balance: 842_000_000 - index * 330_000_000,
      in_main: usd(842_000_000 - index * 330_000_000, account.currency),
      in_toman:
        account.currency === 'toman'
          ? null
          : toman(842_000_000 - index * 330_000_000, account.currency),
      in: 1_100_000_000 - index * 280_000_000,
      out: 320_000_000 + index * 90_000_000,
      check: index === 1 ? 'gap' : 'ok',
      difference: index === 1 ? 8_500_000 : null,
      gap: index === 1 ? 1 : null,
      last_sms_at: minutesAgo(index === 1 ? 2880 : 40),
      phones: 1,
      sellable: account.sellable,
      auto_settle: account.auto_settle,
      auto_settle_max: account.auto_settle_max,
      is_default: account.is_default,
      open_asks: 0,
      trend: trendTo(842_000_000 - index * 330_000_000, index),
    }));
}

/** A month of closing balances that ends on `balance` (13 days, as Django sends up to today). */
function trendTo(balance: number, seed: number): number[] {
  const steps = [0.62, 0.7, 0.66, 0.74, 0.81, 0.77, 0.86, 0.9, 0.84, 0.93, 0.97, 0.95, 1];
  return steps.map((step) => Math.round(balance * (seed % 2 ? 2 - step : step)));
}

export const financeBoardHandlers = [
  http.get(`${API}/month/`, () => {
    if (!holds(REPORTS)) return forbidden();
    const rows = transactions().filter((row) => !waitingRow(row));
    const income = new Map<string, { amount: number; currency: Currency }[]>();
    const costs = new Map<string, { amount: number; currency: Currency }[]>();
    for (const row of rows) {
      const into = row.direction === 'in' ? income : costs;
      const key =
        row.direction === 'in' ? 'consultation' : (row.outgoing?.expense?.category ?? 'other');
      into.set(key, [...(into.get(key) ?? []), { amount: row.amount, currency: row.currency }]);
    }
    const incomeLines = [...income.entries()].map(([key, list]) => line(key, list));
    const costLines = [...costs.entries()].map(([key, list]) => line(key, list));
    const sum = (lines: MonthLine[]) => lines.reduce((total, item) => total + item.amount, 0);
    const totalIn = sum(incomeLines);
    const totalOut = sum(costLines);
    const currencies = new Map<Currency, { in: number; out: number }>();
    for (const row of rows) {
      const entry = currencies.get(row.currency) ?? { in: 0, out: 0 };
      entry[row.direction] += row.amount;
      currencies.set(row.currency, entry);
    }
    const open = transactions().filter((row) => row.kind === 'withdrawal');
    return HttpResponse.json({
      month: MONTH,
      first: daysFrom(-10),
      last: daysFrom(19),
      until: daysFrom(0),
      days: 11,
      month_days: 30,
      main_currency: 'usd',
      profit: {
        in: totalIn,
        out: totalOut,
        net: totalIn - totalOut,
        before: {
          in: Math.round(totalIn * 0.85),
          out: totalOut,
          net: Math.round(totalIn * 0.85) - totalOut,
        },
      },
      missing_rates: [],
      currencies: [...currencies.entries()].map(([currency, entry]) => ({
        currency,
        ...entry,
        net: entry.in - entry.out,
      })),
      income: incomeLines.sort((a, b) => b.amount - a.amount),
      costs: costLines.sort((a, b) => b.amount - a.amount),
      unexplained: {
        amount: open.reduce((total, row) => total + usd(row.amount, row.currency), 0),
        count: open.length,
        real: [],
      },
    });
  }),

  http.get(`${API}/me/waiting/`, () => {
    if (storage.get() === null) return forbidden();
    const rows = transactions();
    const counts = {
      receipts: rows.filter((row) => row.kind === 'receipt' && row.status === 'waiting_me').length,
      withdrawals: rows.filter((row) => row.kind === 'withdrawal').length,
      gaps: overviewAccounts().filter((row) => row.check === 'gap').length,
      handovers: (cashState()?.waiting ?? []).filter((item) => item.may_accept).length,
    };
    return HttpResponse.json({
      ...counts,
      total: counts.receipts + counts.withdrawals + counts.gaps + counts.handovers,
    });
  }),

  http.get(`${API}/transactions/`, ({ request }) => {
    const all = transactions();
    if (!reviewState() && !receivedState() && !outgoingState()) return forbidden();
    const params = new URL(request.url).searchParams;
    const tab = (params.get('tab') ?? 'all') as TransactionTab;
    const q = (params.get('q') ?? '').trim().toLowerCase();
    const account = Number(params.get('account')) || null;
    const fits = (row: Transaction) =>
      (!account || row.account.id === account) &&
      (!q || `${row.party} ${row.title} ${String(row.id)}`.toLowerCase().includes(q));
    const listed = all.filter(fits);
    const counts: Record<TransactionTab, number> = {
      all: listed.length,
      in: listed.filter((row) => IN_KINDS.has(row.kind)).length,
      out: listed.filter((row) => !IN_KINDS.has(row.kind)).length,
      waiting: listed.filter(waitingRow).length,
    };
    const shown =
      tab === 'all'
        ? listed
        : tab === 'waiting'
          ? listed.filter(waitingRow)
          : listed.filter((row) => IN_KINDS.has(row.kind) === (tab === 'in'));
    const accounts = [...new Map(all.map((row) => [row.account.id, row.account])).values()];
    const from = params.get('from');
    const to = params.get('to');
    const period =
      from && to
        ? { kind: 'range', from, to, month: null }
        : { kind: 'month', from: '2026-11-22', to: '2026-12-06', month: MONTH };
    // lang's `summary`: paid payments and incomes in, expenses and unexplained withdrawals out.
    const counted = (kinds: string[]) => listed.filter((row) => kinds.includes(row.kind));
    const side = (kinds: string[]) => {
      const rows = counted(kinds);
      return {
        amount: rows.reduce((sum, row) => sum + usd(row.amount, row.currency), 0),
        count: rows.length,
      };
    };
    const money = { in: side(['payment', 'income']), out: side(['expense', 'withdrawal']) };
    const units = [...new Set(listed.map((row) => row.currency))];
    const real = (currency: Currency, kinds: string[]) =>
      counted(kinds)
        .filter((row) => row.currency === currency)
        .reduce((sum, row) => sum + row.amount, 0);
    const receipts = counted(['receipt']).length;
    const deposits = counted(['deposit']).length;
    const summary = {
      main_currency: 'usd',
      ...money,
      net: money.in.amount - money.out.amount,
      currencies: units.map((currency) => {
        const income = real(currency, ['payment', 'income']);
        const spent = real(currency, ['expense', 'withdrawal']);
        return { currency, in: income, out: spent, net: income - spent };
      }),
      missing_rates: [],
      pending: { count: receipts + deposits, receipts, deposits },
    };
    return HttpResponse.json({
      ...pageOf(request, shown, 30),
      counts,
      month: MONTH,
      period,
      ...(tab !== 'waiting' && receivedState() ? { summary } : {}),
      accounts,
    });
  }),

  http.get(`${API}/overview/`, () => {
    const cash = cashState();
    if (!cash || !accountState()) return forbidden();
    const accounts = overviewAccounts();
    const currencies = cash.currencies.map((row) => ({
      ...row,
      in_main: usd(row.total, row.currency),
      in_toman: row.currency === 'toman' ? null : toman(row.total, row.currency),
    }));
    const total =
      accounts.reduce((sum, row) => sum + (row.in_main ?? 0), 0) +
      currencies.reduce((sum, row) => sum + row.in_main, 0);
    return HttpResponse.json({
      main_currency: 'usd',
      total,
      total_toman: toman(total, 'usd'),
      missing_rates: [],
      month: MONTH,
      accounts,
      cash: { ...cash, currencies },
    });
  }),

  http.get<{ id: string }>(`${API}/accounts/:id/ledger/`, ({ params, request }) => {
    const account = (accountState() ?? []).find((item) => String(item.id) === params.id);
    if (!account) return notFound();
    let balance = 842_000_000;
    const rows: LedgerRow[] = [
      {
        kind: 'expense',
        id: 1,
        at: minutesAgo(60),
        direction: 'out',
        amount: 12_000_000,
        title: 'اجارهٔ دفتر',
        source: 'sms',
        balance: 0,
      },
      {
        kind: 'payment',
        id: 2,
        at: minutesAgo(1500),
        direction: 'in',
        amount: 22_000_000,
        title: 'علی محمدی · قسط دوم',
        source: 'card',
        balance: 0,
      },
      {
        kind: 'payment',
        id: 3,
        at: minutesAgo(3000),
        direction: 'in',
        amount: 35_000_000,
        title: 'مریم صادقی · ویزای آلمان',
        source: 'auto',
        balance: 0,
      },
    ];
    for (const row of rows) {
      row.balance = balance;
      balance -= row.direction === 'in' ? row.amount : -row.amount;
    }
    return HttpResponse.json({
      ...pageOf(request, rows, 30),
      account: { ...account, currency: account.currency },
      balance: 842_000_000,
    });
  }),

  http.get(`${API}/obligations/`, () => {
    if (!holds(REPORTS)) return forbidden();
    const states: ObligationsData['recurring'] = recurring
      .filter((item) => item.is_active || paid.has(item.id))
      .map((item) => {
        const done = paid.has(item.id);
        const days = item.day - 11;
        return {
          ...item,
          due: daysFrom(days),
          state: done ? 'paid' : days < 0 ? 'late' : 'due',
          days: Math.abs(days),
          expense: done ? { id: 900 + item.id, amount: item.amount, at: minutesAgo(9000) } : null,
        };
      });
    const receivables: ObligationsData['receivables'] = [
      {
        id: 71,
        name: 'رضا کریمی',
        title: 'قسط ۱ از ۳',
        contract: 3,
        applicant: 3,
        due: daysFrom(-6),
        carried: false,
        amount: 2_000,
        currency: 'usd',
        state: 'late',
        days: 6,
      },
      {
        id: 72,
        name: 'علی محمدی',
        title: 'قسط ۲ از ۴',
        contract: 4,
        applicant: 4,
        due: daysFrom(-1),
        carried: false,
        amount: 22_000_000,
        currency: 'toman',
        state: 'received',
        days: 0,
      },
      {
        id: 73,
        name: 'سارا رحیمی',
        title: 'قسط ۳',
        contract: 5,
        applicant: 5,
        due: daysFrom(4),
        carried: false,
        amount: 1_500,
        currency: 'eur',
        state: 'due',
        days: 4,
      },
    ];
    const sumOf = (rows: { amount: number; currency: Currency }[]) =>
      rows.reduce((sum, row) => sum + usd(row.amount, row.currency), 0);
    const totals = {
      receivables: {
        received: sumOf(receivables.filter((row) => row.state === 'received')),
        late: sumOf(receivables.filter((row) => row.state === 'late')),
        coming: sumOf(receivables.filter((row) => row.state === 'due')),
      },
      payables: {
        paid: sumOf(states.filter((row) => row.state === 'paid')),
        left: sumOf(states.filter((row) => row.state !== 'paid')) + usd(860_000_000, 'toman'),
      },
    };
    const today = 31_500;
    const end = today + totals.receivables.late + totals.receivables.coming - totals.payables.left;
    return HttpResponse.json({
      month: MONTH,
      first: daysFrom(-10),
      last: daysFrom(19),
      current: true,
      main_currency: 'usd',
      receivables,
      payroll: {
        id: 1,
        state: 'draft',
        people: 18,
        base: 860_000_000,
        kpi: 95_000_000,
        addition: 140_000_000,
        net: 860_000_000,
      },
      recurring: states,
      writers: [
        {
          writer: { id: 41, name: 'مینا نویسنده' },
          orders: 6,
          amount: 110_000_000,
          kinds: [
            { kind: 'sop', orders: 4, amount: 90_000_000 },
            { kind: 'cv', orders: 2, amount: 20_000_000 },
          ],
          missing: [],
          currency: 'toman',
          state: writersPaid.has(41) ? 'paid' : 'due',
          days: writersPaid.has(41) ? 0 : 19,
          expense: writersPaid.has(41) ? { id: 9001, amount: 110_000_000, at: daysFrom(0) } : null,
        },
      ],
      totals,
      forecast: {
        today,
        coming: totals.receivables.late + totals.receivables.coming,
        going: totals.payables.left,
        end,
        if_late_stay: end - totals.receivables.late,
      },
      missing_rates: [],
    } satisfies ObligationsData);
  }),

  http.post<{ id: string }>(`${API}/obligations/receivables/:id/remind/`, ({ params }) => {
    if (!holds(REPORTS)) return forbidden();
    reminded.push(Number(params.id));
    return HttpResponse.json({ to: 'نیما رستمی', key: `remind-instalment-${params.id}` });
  }),

  http.get(`${API}/recurring/`, () => HttpResponse.json(recurring)),
  http.post(`${API}/recurring/`, async ({ request }) => {
    if (!holds(ALL_EXPENSES)) return forbidden();
    const body = (await request.json()) as Omit<RecurringPayment, 'id'>;
    if (body.day < 1 || body.day > 29)
      return HttpResponse.json(
        { day: ['Ensure this value is less than or equal to 29.'] },
        { status: 400 },
      );
    const item = { ...body, id: ++nextId };
    recurring = [...recurring, item];
    return HttpResponse.json(item, { status: 201 });
  }),
];

/** An expense booked against a recurring payment (`expenses/` with `recurring`): once a month. */
export function payRecurring(id: number): 'ok' | 'already_paid' | 'missing' {
  if (!recurring.some((item) => item.id === id)) return 'missing';
  if (paid.has(id)) return 'already_paid';
  paid.add(id);
  return 'ok';
}

/** A writer's month paid (`expenses/` with `writer`): once a month (`unique_writer_period`). */
export function payWriter(id: number): 'ok' | 'already_paid' {
  if (writersPaid.has(id)) return 'already_paid';
  writersPaid.add(id);
  return 'ok';
}

/** The instalments reminded about (tests read it). */
export const remindedInstalments = () => reminded;

export type { ExpenseCategory };
