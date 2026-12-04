import { http, HttpResponse } from 'msw';
import type { CashBox, CashData, Currency, Handover, HandoverOption } from '@/features/finance/api';
import { forbidden, notFound, storage } from './session';

/**
 * Fake «صندوق‌ها» (lang `api/finance/v1/cash.py`, `finance/handovers.py`, finance phase 2 part 7).
 * Amir (user 6, a superuser) holds the office's dollar and euro boxes and sees every box; Maryam
 * (user 611, a seller with no finance key) holds her own. Amir handed Maryam $2,000 this morning:
 * it waits for her to accept (her popup, whoami `staff.handovers`). Nothing moves until she does.
 */
const API = '/api/finance/v1';
const AMIR = 6;
const MARYAM = 611;
const STAFF: Record<number, number> = { [AMIR]: 10, [MARYAM]: 40 };
const PEOPLE: Record<number, string> = { 10: 'امیر عابدی', 40: 'مریم صادقی' };

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const person = (id: number) => ({ id, name: PEOPLE[id] ?? '' });

interface MockBox extends HandoverOption {
  balance: number;
  holderId: number;
  is_active: boolean;
}

const box = (
  id: number,
  title: string,
  currency: Currency,
  holderId: number,
  balance: number,
  kind: 'cash' | 'account' = 'cash',
): MockBox => ({
  id,
  name: title,
  title,
  bank: '',
  tail: '',
  kind,
  currency,
  holder: person(holderId),
  holderId,
  balance,
  is_active: true,
});

let boxes: MockBox[] = [];
let handovers: Handover[] = [];
let nextId = 80;

const side = (item: MockBox) => ({
  id: item.id,
  name: item.title,
  title: item.title,
  bank: item.bank,
  tail: item.tail,
  kind: item.kind,
  holder: item.holder,
});

function handover(
  id: number,
  from: MockBox,
  to: MockBox,
  amount: number,
  state: Handover['state'],
  at: string,
  extra: Partial<Handover> = {},
): Handover {
  return {
    id,
    state,
    amount,
    currency: from.currency,
    received: amount,
    to_currency: to.currency,
    from: side(from),
    to: side(to),
    rate: null,
    toman: null,
    note: '',
    created_by: person(from.holderId),
    created_at: at,
    accepted_by: state === 'accepted' ? person(to.holderId) : null,
    accepted_at: state === 'accepted' ? at : null,
    cancelled_by: null,
    cancelled_at: null,
    cancel_reason: '',
    may_accept: false,
    answer_as: 'receiver',
    may_cancel: false,
    ...extra,
  };
}

export function resetCashMocks() {
  const officeUsd = box(901, 'صندوق دفتر', 'usd', 10, 5_000);
  const officeEur = box(902, 'صندوق دفتر', 'eur', 10, 1_250);
  const maryamUsd = box(903, 'صندوق مریم', 'usd', 40, 3_400);
  const maryamEur = box(904, 'صندوق مریم', 'eur', 40, 2_000);
  const sparkasse = box(905, 'Sparkasse', 'eur', 10, 9_000, 'account');
  boxes = [officeUsd, officeEur, maryamUsd, maryamEur, sparkasse];
  handovers = [
    handover(71, officeUsd, maryamUsd, 2_000, 'waiting', hoursAgo(2), {
      rate: 82_400,
      toman: 164_800_000,
    }),
    handover(70, sparkasse, officeEur, 1_250, 'accepted', hoursAgo(24 * 4)),
    handover(69, maryamUsd, officeUsd, 500, 'cancelled', hoursAgo(24 * 8), {
      cancelled_by: person(10),
      cancelled_at: hoursAgo(24 * 8 - 1),
      cancel_reason: 'گیرنده گفت پول را نگرفته',
    }),
  ];
  nextId = 80;
}
resetCashMocks();

const me = () => storage.get();
const staff = () => STAFF[me() ?? 0] ?? null;
const managesAll = () => me() === AMIR;
const byId = (id: number) => boxes.find((item) => item.id === id);
const holderOf = (id: number) => byId(id)?.holderId ?? null;
const onTheWay = (id: number) =>
  handovers
    .filter((item) => item.state === 'waiting' && item.from.id === id)
    .reduce((sum, item) => sum + item.amount, 0);
const available = (item: MockBox) => Math.max(item.balance - onTheWay(item.id), 0);
const conflict = (code: string) =>
  HttpResponse.json({ detail: 'Conflict.', code }, { status: 409 });

/** Django's `answerer`: the receiver, or the giver when the receiver recorded it out of their box. */
const giverAnswers = (item: Handover) =>
  holderOf(item.to.id) === item.created_by.id && holderOf(item.from.id) !== item.created_by.id;
const answerer = (item: Handover) =>
  giverAnswers(item) ? holderOf(item.from.id) : holderOf(item.to.id);
const mayAccept = (item: Handover) => item.state === 'waiting' && answerer(item) === staff();
const mayCancel = (item: Handover) =>
  item.state === 'waiting' &&
  (managesAll() ||
    [item.created_by.id, holderOf(item.from.id), holderOf(item.to.id)].includes(staff()));
const visible = (item: Handover) =>
  managesAll() || [holderOf(item.from.id), holderOf(item.to.id)].includes(staff());
const row = (item: Handover): Handover => ({
  ...item,
  may_accept: mayAccept(item),
  answer_as: item.state === 'waiting' && giverAnswers(item) ? 'giver' : 'receiver',
  may_cancel: mayCancel(item),
});

/** Tests: Maryam records $300 taken out of Amir's office box into hers, so Amir confirms it. */
export function seedTakenFromOffice() {
  const office = boxes.find((item) => item.id === 901) as MockBox;
  const maryam = boxes.find((item) => item.id === 903) as MockBox;
  handovers.push(
    handover(nextId++, office, maryam, 300, 'waiting', hoursAgo(1), { created_by: person(40) }),
  );
}

/** whoami's `staff.handovers`: the cash handed to them that waits for them to accept. */
export function openHandovers(staffId: number) {
  return handovers.filter((item) => item.state === 'waiting' && answerer(item) === staffId).length;
}

/** Django's `accept`: the giver's side goes out, the receiver's comes in (in its own unit). */
function move(item: Handover, giver: MockBox, receiver: MockBox) {
  giver.balance -= item.amount;
  receiver.balance += item.received;
  Object.assign(item, {
    state: 'accepted',
    accepted_by: person(receiver.holderId),
    accepted_at: new Date().toISOString(),
  });
}

function cash(): CashData {
  const mine = boxes.filter(
    (item) => item.kind === 'cash' && (managesAll() || item.holderId === staff()),
  );
  const currencies = new Map<Currency, CashData['currencies'][number]>();
  const holders = new Map<number, CashData['holders'][number]>();
  for (const item of mine) {
    const total = currencies.get(item.currency) ?? {
      currency: item.currency,
      total: 0,
      on_the_way: 0,
      boxes: 0,
    };
    total.total += item.balance;
    total.on_the_way += onTheWay(item.id);
    total.boxes += 1;
    currencies.set(item.currency, total);
    const holder = holders.get(item.holderId) ?? { holder: item.holder, boxes: [] };
    const full: CashBox = {
      ...side(item),
      currency: item.currency,
      balance: item.balance,
      on_the_way: onTheWay(item.id),
      available: available(item),
      is_active: item.is_active,
    };
    holder.boxes.push(full);
    holders.set(item.holderId, holder);
  }
  const option = (item: MockBox): HandoverOption => ({ ...side(item), currency: item.currency });
  const order: Currency[] = ['eur', 'usd', 'cad', 'pound', 'toman'];
  return {
    currencies: order.flatMap((currency) => {
      const total = currencies.get(currency);
      return total ? [total] : [];
    }),
    holders: [...holders.values()],
    waiting: handovers.filter((item) => item.state === 'waiting' && visible(item)).map(row),
    give_from: boxes
      .filter((item) => managesAll() || item.holderId === staff())
      .map((item) => ({ ...option(item), available: available(item) })),
    give_to: boxes.map(option),
  };
}

/** `cash/`'s answer for the signed-in user (null without the accounts key). */
export const cashState = (): CashData | null => (managesAll() ? cash() : null);

export const cashHandlers = [
  http.get(`${API}/cash/`, () => (managesAll() ? HttpResponse.json(cash()) : forbidden())),

  http.get(`${API}/handovers/`, ({ request }) => {
    if (!managesAll()) return forbidden();
    const params = new URL(request.url).searchParams;
    const page = Number(params.get('page') ?? 1);
    const rows = handovers.filter(visible);
    return HttpResponse.json({
      count: rows.length,
      page_size: 20,
      results: rows.slice((page - 1) * 20, page * 20).map(row),
    });
  }),

  http.get(`${API}/me/handovers/`, () => {
    const rows = handovers.filter(mayAccept).map(row);
    return HttpResponse.json({ count: rows.length, results: rows });
  }),

  http.post(`${API}/handovers/`, async ({ request }) => {
    const body = (await request.json()) as {
      from: number;
      to: number;
      amount: number;
      received?: number;
      rate?: number;
      note?: string;
    };
    const giver = byId(body.from);
    const receiver = byId(body.to);
    if (!giver || !(managesAll() || giver.holderId === staff())) return notFound();
    if (!receiver || receiver.id === giver.id)
      return HttpResponse.json({ to: ['These two can not hand over.'] }, { status: 400 });
    // Django's `check_pair`: between two currencies what arrived is needed; in one, refused.
    if ((body.received === undefined) !== (receiver.currency === giver.currency))
      return HttpResponse.json({ received: ['Say how much arrived.'] }, { status: 400 });
    if (body.amount > available(giver))
      return HttpResponse.json({ amount: ['More than this box can hand over.'] }, { status: 400 });
    const created = handover(
      nextId++,
      giver,
      receiver,
      body.amount,
      'waiting',
      new Date().toISOString(),
      {
        received: body.received ?? body.amount,
        rate: body.rate ?? null,
        toman:
          giver.currency === 'toman'
            ? body.amount
            : receiver.currency === 'toman'
              ? (body.received ?? body.amount)
              : body.rate
                ? body.rate * body.amount
                : null,
        note: body.note ?? '',
        created_by: person(staff() ?? 10),
      },
    );
    handovers.unshift(created);
    // Between two of one's own wallets: no one else to ask, it moves at once.
    if (answerer(created) === staff()) move(created, giver, receiver);
    return HttpResponse.json(row(created), { status: 201 });
  }),

  http.post(`${API}/handovers/:id/accept/`, ({ params }) => {
    const item = handovers.find((entry) => entry.id === Number(params.id));
    if (!item || !visible(item)) return notFound();
    if (item.state !== 'waiting') return conflict('not_waiting');
    if (!mayAccept(item)) return forbidden();
    const giver = byId(item.from.id);
    const receiver = byId(item.to.id);
    if (!giver || !receiver) return notFound();
    move(item, giver, receiver);
    return HttpResponse.json(row(item));
  }),

  http.post(`${API}/handovers/:id/cancel/`, async ({ params, request }) => {
    const item = handovers.find((entry) => entry.id === Number(params.id));
    if (!item || !visible(item)) return notFound();
    if (item.state !== 'waiting') return conflict('not_waiting');
    if (!mayCancel(item)) return forbidden();
    const body = (await request.json()) as { reason?: string };
    Object.assign(item, {
      state: 'cancelled',
      cancelled_by: person(staff() ?? 10),
      cancelled_at: new Date().toISOString(),
      cancel_reason: body.reason ?? '',
    });
    return HttpResponse.json(row(item));
  }),
];
