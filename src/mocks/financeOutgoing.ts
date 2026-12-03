import { http, HttpResponse } from 'msw';
import type {
  Currency,
  Expense,
  ExpenseAccount,
  ExpenseCategory,
  ExpenseChange,
  Explanation,
  MoneyAccount,
  OutgoingRow,
} from '@/features/finance/api';
import { payRecurring, payWriter } from './financeBoard';
import { forbidden, notFound, pageOf, storage } from './session';

/**
 * Fake money out (lang `api/finance/v1/outgoing.py`, `expenses.py`, finance phase 2 part 5). Maryam
 * Sadeghi (611, a seller, staff 40) holds the Mellat and Saman accounts with no finance key: she
 * sees only her own asks (the popup). Amir (6, a superuser) holds every expense key and answers for
 * anyone. Two withdrawals wait: 250,000 with nothing booked for it, and 1,800,000 that a manual
 * expense («خرید پذیرایی جلسه») fits. One withdrawal is explained; one office expense has no SMS.
 * Sina (612, a seller, staff 41) has only the own-expense key and holds the petty-cash account: like
 * Django, he sees and books on it alone (another account's expense is a 404 to him).
 */
const API = '/api/finance/v1';
const AMIR = 6;
const MARYAM = 611;
const SINA = 612;
const STAFF: Record<number, number> = { 6: 10, 3: 8, 8: 30, 611: 40, 612: 41 };
const MAX_AMOUNT = Number.MAX_SAFE_INTEGER;

const ACCOUNTS: Record<number, MoneyAccount> = {
  1: {
    id: 1,
    name: 'ملت، حساب اصلی',
    title: 'ملت، حساب اصلی',
    bank: 'ملت',
    tail: '4421',
    currency: 'toman',
  },
  2: {
    id: 2,
    name: 'سامان، فروش',
    title: 'سامان، فروش',
    bank: 'سامان',
    tail: '9012',
    currency: 'toman',
  },
  3: {
    id: 3,
    name: 'صندوق دلار دفتر',
    title: 'صندوق دلار دفتر',
    bank: '',
    tail: '',
    currency: 'usd',
  },
  4: {
    id: 4,
    name: 'تجارت، تنخواه',
    title: 'تجارت، تنخواه',
    bank: 'تجارت',
    tail: '7310',
    currency: 'toman',
  },
};
const HOLDERS: Record<number, { id: number; name: string }> = {
  1: { id: 40, name: 'مریم صادقی' },
  2: { id: 40, name: 'مریم صادقی' },
  4: { id: 41, name: 'سینا کاظمی' },
};

interface Withdrawal {
  id: number;
  account: number;
  amount: number;
  occurred_at: string;
  received_at: string;
}

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

let withdrawals: Withdrawal[] = [];
let expenses: Expense[] = [];
let changes: (ExpenseChange & { expense: number })[] = [];
let nextId = 2000;

const expense = (
  fields: Partial<Expense> & Pick<Expense, 'id' | 'amount' | 'category'>,
): Expense => {
  const account = ACCOUNTS[fields.account?.id ?? 1] as MoneyAccount;
  return {
    title: '',
    currency: account.currency,
    account,
    at: minutesAgo(600),
    note: '',
    by: { id: 10, name: 'امیر عابدی' },
    withdrawal: null,
    created_at: minutesAgo(600),
    file: null,
    ...fields,
  };
};

export function resetOutgoingMocks() {
  withdrawals = [
    {
      id: 501,
      account: 1,
      amount: 250_000,
      occurred_at: minutesAgo(40),
      received_at: minutesAgo(39),
    },
    {
      id: 502,
      account: 2,
      amount: 1_800_000,
      occurred_at: minutesAgo(1500),
      received_at: minutesAgo(1499),
    },
    {
      id: 503,
      account: 1,
      amount: 12_000_000,
      occurred_at: minutesAgo(3000),
      received_at: minutesAgo(2999),
    },
  ];
  expenses = [
    expense({
      id: 701,
      amount: 12_000_000,
      category: 'rent',
      title: 'اجارهٔ آذر دفتر',
      withdrawal: 503,
      file: '/media/receipt-files/rent-azar.pdf',
      at: minutesAgo(3000),
      created_at: minutesAgo(2900),
    }),
    expense({
      id: 702,
      amount: 1_800_000,
      category: 'office',
      title: 'خرید پذیرایی جلسه',
      account: ACCOUNTS[2] as MoneyAccount,
      by: { id: 9, name: 'رضا کامرانی' },
      at: minutesAgo(1600),
    }),
    expense({
      id: 703,
      amount: 420,
      category: 'office',
      title: 'کاغذ و کارتریج',
      account: ACCOUNTS[3] as MoneyAccount,
      file: '/media/receipt-files/cartridge.jpg',
      at: minutesAgo(5000),
    }),
  ];
  changes = [];
  nextId = 2000;
}
resetOutgoingMocks();

const me = () => storage.get();
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const staffOf = (user: number | null) => (user === null ? null : (STAFF[user] ?? null));
/** Amir is a superuser: every expense key. Sina has the own-expense key (his account only). */
const managesAll = () => me() === AMIR;
const ownKey = () => me() === SINA;
const seesExpenses = () => managesAll() || ownKey();
/** An account this person books and sees on: any for Amir, the ones they hold for Sina. */
const mine = (accountId: number) =>
  managesAll() || (ownKey() && HOLDERS[accountId]?.id === staffOf(me()));
const conflict = (code: string, extra: object = {}) =>
  HttpResponse.json({ detail: 'Conflict.', code, ...extra }, { status: 409 });

const explainedIds = () => new Set(expenses.map((item) => item.withdrawal).filter(Boolean));
const open = () => withdrawals.filter((item) => !explainedIds().has(item.id));

function matchOf(item: Withdrawal) {
  const found = expenses.find(
    (candidate) =>
      candidate.withdrawal === null &&
      candidate.account.id === item.account &&
      candidate.amount === item.amount,
  );
  return found
    ? {
        id: found.id,
        title: found.title,
        category: found.category,
        amount: found.amount,
        at: found.at ?? found.created_at,
        by: found.by,
      }
    : null;
}

const ask = (item: Withdrawal): Explanation => {
  const account = ACCOUNTS[item.account] as MoneyAccount;
  return {
    id: item.id,
    amount: item.amount,
    currency: account.currency,
    account,
    occurred_at: item.occurred_at,
    received_at: item.received_at,
    holder: HOLDERS[item.account] ?? null,
    match: matchOf(item),
  };
};

/** whoami's `staff.explanations`: the withdrawals of the accounts this staff member holds. */
export function openExplanations(staffId: number) {
  return open().filter((item) => HOLDERS[item.account]?.id === staffId).length;
}

const mayExplain = (item: Withdrawal) =>
  managesAll() || HOLDERS[item.account]?.id === staffOf(me());

async function fieldsOf(request: Request): Promise<Record<string, unknown>> {
  const type = request.headers.get('Content-Type') ?? '';
  if (type.includes('application/json')) return (await request.json()) as Record<string, unknown>;
  const form = await request.formData();
  return Object.fromEntries(
    [...form.entries()].map(([key, value]) => [
      key,
      typeof value === 'string' && /^\d+$/.test(value) && key !== 'title' ? Number(value) : value,
    ]),
  );
}

const log = (
  item: Expense,
  action: ExpenseChange['action'],
  list: ExpenseChange['changes'] = [],
) => {
  changes.unshift({
    id: nextId++,
    expense: item.id,
    action,
    changes: list,
    by: { id: me() ?? 0, name: me() === MARYAM ? 'مریم صادقی' : 'امیر عابدی' },
    at: new Date().toISOString(),
  });
};

const withChange = (item: Expense) => ({ ...item, may_change: mine(item.account.id) });

/** Every withdrawal to explain and expense this person sees (null without an expense key). */
export function outgoingState(): OutgoingRow[] | null {
  if (!seesExpenses()) return null;
  return [
    ...open()
      .filter((item) => mine(item.account))
      .map((item) => {
        const account = ACCOUNTS[item.account] as MoneyAccount;
        return {
          key: `w${String(item.id)}`,
          state: 'open' as const,
          withdrawal: item.id,
          at: item.occurred_at,
          amount: item.amount,
          currency: account.currency,
          account,
          ask: ask(item),
          expense: null,
        };
      }),
    ...expenses
      .filter((item) => mine(item.account.id))
      .map((item) => ({
        key: `e${String(item.id)}`,
        state: item.withdrawal ? ('explained' as const) : ('manual' as const),
        withdrawal: item.withdrawal,
        at: item.at ?? item.created_at,
        amount: item.amount,
        currency: item.currency,
        account: item.account,
        ask: null,
        expense: withChange(item),
      })),
  ];
}

export const outgoingHandlers = [
  http.get(`${API}/me/explanations/`, () => {
    const staff = staffOf(me());
    if (staff === null) return forbidden();
    const mine = open().filter(
      (item) => HOLDERS[item.account]?.id === staff || (managesAll() && !HOLDERS[item.account]),
    );
    return HttpResponse.json({ count: mine.length, results: mine.map(ask) });
  }),

  http.post<{ id: string }>(`${API}/outgoing/:id/explain/`, async ({ params, request }) => {
    const item = withdrawals.find((candidate) => candidate.id === Number(params.id));
    if (!item || !mayExplain(item)) return notFound();
    if (explainedIds().has(item.id)) return conflict('explained');
    const body = await fieldsOf(request);
    if (typeof body.expense === 'number') {
      const booked = expenses.find((candidate) => candidate.id === body.expense);
      if (
        !booked ||
        booked.withdrawal ||
        booked.amount !== item.amount ||
        booked.account.id !== item.account
      )
        return conflict('not_a_match');
      booked.withdrawal = item.id;
      booked.at = item.occurred_at;
      log(booked, 'linked', [{ field: 'bank_message', old: null, new: item.id }]);
      return HttpResponse.json(booked, { status: 201 });
    }
    if (!body.category || !body.title)
      return HttpResponse.json({ category: ['Required.'], title: ['Required.'] }, { status: 400 });
    const made = expense({
      id: nextId++,
      amount: item.amount,
      category: body.category as ExpenseCategory,
      title: text(body.title),
      note: typeof body.note === 'string' ? body.note : '',
      account: ACCOUNTS[item.account] as MoneyAccount,
      withdrawal: item.id,
      at: item.occurred_at,
      created_at: new Date().toISOString(),
      by: { id: staffOf(me()) ?? 0, name: me() === MARYAM ? 'مریم صادقی' : 'امیر عابدی' },
      file: body.file instanceof File ? '/media/receipt-files/upload.png' : null,
    });
    expenses.push(made);
    log(made, 'created');
    return HttpResponse.json(made, { status: 201 });
  }),

  http.get(`${API}/outgoing/`, ({ request }) => {
    if (!seesExpenses()) return forbidden();
    const params = new URL(request.url).searchParams;
    const tab = params.get('tab') ?? 'all';
    const source = params.get('source');
    const account = Number(params.get('account')) || null;
    const currency = params.get('currency') as Currency | null;
    const fits = (accountId: number) =>
      mine(accountId) &&
      (!account || accountId === account) &&
      (!currency || (ACCOUNTS[accountId] as MoneyAccount).currency === currency);
    const sms = open().filter((item) => fits(item.account));
    const rows: OutgoingRow[] = [
      ...(source === 'manual' ? [] : sms).map((item) => {
        const account = ACCOUNTS[item.account] as MoneyAccount;
        return {
          key: `w${String(item.id)}`,
          state: 'open' as const,
          withdrawal: item.id,
          at: item.occurred_at,
          amount: item.amount,
          currency: account.currency,
          account,
          ask: ask(item),
          expense: null,
        };
      }),
      ...(tab === 'open'
        ? []
        : expenses
            .filter((item) => fits(item.account.id))
            .filter((item) =>
              source === 'manual' ? !item.withdrawal : source === 'sms' ? item.withdrawal : true,
            )
            .map((item) => ({
              key: `e${String(item.id)}`,
              state: item.withdrawal ? ('explained' as const) : ('manual' as const),
              withdrawal: item.withdrawal,
              at: item.at ?? item.created_at,
              amount: item.amount,
              currency: item.currency,
              account: item.account,
              ask: null,
              expense: withChange(item),
            }))),
    ].sort((a, b) => b.at.localeCompare(a.at));
    return HttpResponse.json({ ...pageOf(request, rows, 30), open_count: sms.length });
  }),

  // «فاکتورهای هزینه» on the review page.
  http.get(`${API}/expenses/`, ({ request }) => {
    if (!seesExpenses()) return forbidden();
    const params = new URL(request.url).searchParams;
    const account = Number(params.get('account')) || null;
    const held = (accountId: number) => HOLDERS[accountId]?.id === staffOf(me());
    const seen = expenses
      .filter((item) => mine(item.account.id) && (!account || item.account.id === account))
      .filter((item) => params.get('file') !== '1' || item.file !== null)
      .sort((a, b) => (b.at ?? b.created_at).localeCompare(a.at ?? a.created_at));
    const own = seen.filter((item) => held(item.account.id));
    const rows = (params.get('scope') === 'mine' ? own : seen).map(withChange);
    return HttpResponse.json({ ...pageOf(request, rows, 30), mine_count: own.length });
  }),

  http.get(`${API}/expenses/accounts/`, () => {
    if (!seesExpenses()) return forbidden();
    const results: ExpenseAccount[] = Object.values(ACCOUNTS)
      .filter((account) => mine(account.id))
      .map((account) => ({ ...account, bookable: true, active: true }));
    return HttpResponse.json({ results });
  }),

  http.post(`${API}/expenses/`, async ({ request }) => {
    if (!seesExpenses()) return forbidden();
    const body = await fieldsOf(request);
    const account = ACCOUNTS[Number(body.account)];
    const amount = Number(body.amount);
    if (!account || !mine(account.id))
      return HttpResponse.json({ account: ['Not yours.'] }, { status: 400 });
    if (!Number.isInteger(amount) || amount < 1 || amount > MAX_AMOUNT)
      return HttpResponse.json({ amount: ['Invalid.'] }, { status: 400 });
    // Paying a recurring payment for a month: once (Django's `unique_recurring_period`).
    if (body.recurring !== undefined) {
      const answer = payRecurring(Number(body.recurring));
      if (answer === 'already_paid') return conflict('already_paid');
      if (answer === 'missing')
        return HttpResponse.json({ recurring: ['No such recurring payment.'] }, { status: 400 });
    }
    if (body.writer !== undefined && payWriter(Number(body.writer)) === 'already_paid')
      return conflict('already_paid');
    const waiting = open().find((item) => item.account === account.id && item.amount === amount);
    if (body.withdrawal && waiting?.id === body.withdrawal) {
      const made = expense({
        id: nextId++,
        amount,
        category: body.category as ExpenseCategory,
        title: text(body.title),
        account,
        withdrawal: waiting.id,
        at: waiting.occurred_at,
        created_at: new Date().toISOString(),
      });
      expenses.push(made);
      log(made, 'created');
      return HttpResponse.json(made, { status: 201 });
    }
    if (waiting && body.separate !== true && body.separate !== 'true')
      return conflict('withdrawal_match', { withdrawal: ask(waiting) });
    const made = expense({
      id: nextId++,
      amount,
      category: body.category as ExpenseCategory,
      title: text(body.title),
      note: typeof body.note === 'string' ? body.note : '',
      account,
      at: text(body.at),
      created_at: new Date().toISOString(),
    });
    expenses.push(made);
    log(made, 'created');
    return HttpResponse.json(made, { status: 201 });
  }),

  http.get<{ id: string }>(`${API}/expenses/:id/changes/`, ({ params }) => {
    if (!seesExpenses()) return forbidden();
    const id = Number(params.id);
    const item = expenses.find((candidate) => candidate.id === id);
    if (item && !mine(item.account.id)) return notFound();
    return HttpResponse.json({ results: changes.filter((item) => item.expense === id) });
  }),

  http.patch<{ id: string }>(`${API}/expenses/:id/`, async ({ params, request }) => {
    if (!seesExpenses()) return forbidden();
    const item = expenses.find((candidate) => candidate.id === Number(params.id));
    if (!item || !mine(item.account.id)) return notFound();
    const body = await fieldsOf(request);
    if (item.withdrawal && ('amount' in body || 'account' in body || 'at' in body))
      return conflict('linked');
    const list: ExpenseChange['changes'] = [];
    for (const field of ['title', 'category', 'note'] as const)
      if (field in body && body[field] !== item[field]) {
        list.push({ field, old: item[field], new: body[field] });
        Object.assign(item, { [field]: body[field] });
      }
    if ('amount' in body && Number(body.amount) !== item.amount) {
      list.push({ field: 'amount', old: item.amount, new: Number(body.amount) });
      item.amount = Number(body.amount);
    }
    if (list.length) log(item, 'edited', list);
    return HttpResponse.json(withChange(item));
  }),

  http.delete<{ id: string }>(`${API}/expenses/:id/`, ({ params }) => {
    if (!seesExpenses()) return forbidden();
    const index = expenses.findIndex((candidate) => candidate.id === Number(params.id));
    const item = expenses[index];
    if (!item || !mine(item.account.id)) return notFound();
    expenses.splice(index, 1);
    return new HttpResponse(null, { status: 204 });
  }),
];
