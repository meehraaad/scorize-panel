import { http, HttpResponse } from 'msw';
import type {
  Account,
  AccountChange,
  Decision,
  Deposit,
  Device,
  ReceiptRow,
  ReceivedRow,
  SmsPart,
  SmsTemplate,
  SmsToken,
  ValueKind,
} from '@/features/finance/api';
import { forbidden, notFound, pageOf, storage } from './session';

/**
 * Fake finance area (lang `api/finance/v1/`). Amir (6, a superuser, staff 16) holds every key and
 * the Mellat account; Fatemeh (8, staff 30) reviews receipts, reads the received list and holds the
 * Saman account. Both see every receipt; only the account's holder decides. The queue: Sara's
 * receipt with one matching deposit, Amir Rostami's with none, and Negar's with two same-amount
 * deposits whose receipt Fatemeh recorded herself (so she can't decide on it). A deposit no invoice
 * took waits in the deposits tab. Bodies follow Django's, including 409s with their `code`.
 */
const API = '/api/finance/v1';
const AMIR = 6;
const FATEMEH = 8;
const REVIEW = new Set([AMIR, FATEMEH]);
const REPORTS = new Set([AMIR, FATEMEH]);
const ALL = new Set([AMIR]);
const STAFF: Record<number, number> = { [AMIR]: 16, [FATEMEH]: 30 };

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const NAME_TAKEN = 'Another active account in this currency has this name.';
/** Django's `unique_active_wallet_title`: one active account per name in a currency. */
const nameTaken = (title: string, currency: string, except?: number) =>
  accounts.some(
    (other) =>
      other.id !== except &&
      other.is_active &&
      other.currency === currency &&
      other.title.trim().toLowerCase() === title.trim().toLowerCase(),
  );
const masked = ({ id, title, bank, tail }: Account) => ({ id, name: title, title, bank, tail });

const accountsSeed = (): Account[] => [
  {
    id: 1,
    name: 'ملت، حساب اصلی',
    title: 'ملت، حساب اصلی',
    bank: 'ملت',
    tail: '4421',
    kind: 'account',
    holder_name: 'شرکت اسکورایز',
    card_number: '6104337700004421',
    iban: 'IR120120000000000123456789',
    currency: 'toman',
    is_default: true,
    is_active: true,
    sellable: true,
    auto_settle: false,
    auto_settle_max: 0,
    manager: { id: 16, name: 'امیر عابدی' },
    description: '',
  },
  {
    id: 2,
    name: 'سامان، فروش',
    title: 'سامان، فروش',
    bank: 'سامان',
    tail: '9012',
    kind: 'account',
    holder_name: 'م. نیک‌بخت',
    card_number: '6219861000009012',
    iban: null,
    currency: 'toman',
    is_default: false,
    is_active: true,
    sellable: true,
    auto_settle: false,
    auto_settle_max: 0,
    manager: { id: 30, name: 'فاطمه صادقی' },
    description: '',
  },
  {
    id: 3,
    name: 'صندوق دلار دفتر',
    title: 'صندوق دلار دفتر',
    bank: '',
    tail: '',
    kind: 'cash',
    holder_name: 'ر. احمدی',
    card_number: null,
    iban: null,
    currency: 'usd',
    is_default: true,
    is_active: true,
    sellable: false,
    auto_settle: false,
    auto_settle_max: 0,
    manager: { id: 16, name: 'امیر عابدی' },
    description: '',
  },
];

const decision = (action: Decision['action'], by: string | null, minutes: number): Decision => ({
  action,
  by,
  at: minutesAgo(minutes),
  reason: '',
});

interface QueueRow extends Omit<ReceiptRow, 'match' | 'holder' | 'mine'> {
  /** The fitting deposits' ids; `row` adds their details as Django does. */
  match: Omit<ReceiptRow['match'], 'rows'>;
  /** Users who sold, sent the receipt or pay it: they may not decide. */
  parties: number[];
}

const receiptsSeed = (): QueueRow[] => [
  {
    id: 48217,
    items: ['consultation_reservation'],
    title: 'مشاورهٔ یک‌ساعتهٔ آلمان',
    seller: 'نیما رستمی',
    uploaded_by: { kind: 'customer', name: 'سارا محمدی' },
    status: 'receipt',
    customer: { id: 501, name: 'سارا محمدی' },
    amount: 1_200_000,
    account: { id: 1, name: 'ملت، حساب اصلی', title: 'ملت، حساب اصلی', bank: 'ملت', tail: '4421' },
    created_at: minutesAgo(180),
    uploaded_at: minutesAgo(40),
    receipt_url: '/media/receipts/48217.jpg',
    match: { state: 'one', deposits: [901] },
    history: [],
    can_decide: true,
    parties: [3, 501],
  },
  {
    id: 48209,
    items: ['product'],
    title: 'بستهٔ آمادگی آیلتس',
    seller: 'رضا کامرانی',
    uploaded_by: { kind: 'customer', name: 'امیر رستمی' },
    status: 'receipt',
    customer: { id: 502, name: 'امیر رستمی' },
    amount: 3_450_000,
    account: { id: 2, name: 'سامان، فروش', title: 'سامان، فروش', bank: 'سامان', tail: '9012' },
    created_at: minutesAgo(1200),
    uploaded_at: minutesAgo(300),
    receipt_url: '/media/receipts/48209.jpg',
    match: { state: 'none', deposits: [] },
    history: [decision('decline', 'امیر عابدی', 600)],
    can_decide: true,
    parties: [4, 502],
  },
  {
    id: 48220,
    items: ['event'],
    title: 'وبینار مهاجرت تحصیلی کانادا',
    seller: 'نیما رستمی',
    uploaded_by: { kind: 'staff', name: 'فاطمه صادقی' },
    status: 'receipt',
    customer: { id: 503, name: 'نگار صادقی' },
    amount: 690_000,
    account: { id: 1, name: 'ملت، حساب اصلی', title: 'ملت، حساب اصلی', bank: 'ملت', tail: '4421' },
    created_at: minutesAgo(100),
    uploaded_at: minutesAgo(80),
    receipt_url: '/media/receipts/48220.jpg',
    match: { state: 'several', deposits: [902, 903] },
    history: [],
    can_decide: true,
    parties: [3, FATEMEH, 503],
  },
];

const deposit = (fields: Partial<Deposit> & Pick<Deposit, 'id' | 'amount'>): Deposit => ({
  account: { id: 1, name: 'ملت، حساب اصلی', title: 'ملت، حساب اصلی', bank: 'ملت', tail: '4421' },
  raw_amount: fields.amount * 10,
  raw_unit: 'rial',
  card_tail: '4421',
  occurred_at: minutesAgo(50),
  received_at: minutesAgo(49),
  state: 'none',
  device: 'آیفون دفتر',
  template: 'ملت، واریز',
  payment: null,
  handled_by: null,
  handled_at: null,
  dismiss_reason: '',
  suggestions: [],
  // Set per caller by the list (`deposits/`), as Django does.
  mine: false,
  holder: null,
  ...fields,
});

const depositsSeed = (): Deposit[] => [
  deposit({ id: 904, amount: 5_000_000, occurred_at: null }),
  deposit({
    id: 901,
    amount: 1_200_000,
    state: 'one',
    suggestions: [
      {
        id: 48217,
        amount: 1_200_000,
        created_at: minutesAgo(180),
        status: 'pending_receipt',
        customer: { id: 501, name: 'سارا محمدی' },
      },
    ],
  }),
  deposit({ id: 902, amount: 690_000, state: 'several', occurred_at: minutesAgo(90) }),
  deposit({ id: 903, amount: 690_000, state: 'several', occurred_at: minutesAgo(60) }),
];

const receivedSeed = (): ReceivedRow[] => [
  {
    id: 48198,
    items: ['event'],
    customer: { id: 510, name: 'مریم توکلی' },
    amount: 690_000,
    currency: 'toman',
    received_at: minutesAgo(30),
    received_known: true,
    payment_date: minutesAgo(29),
    method: 'card',
    account: { id: 1, name: 'ملت، حساب اصلی', title: 'ملت، حساب اصلی', bank: 'ملت', tail: '4421' },
    proof: { kind: 'deposit', deposit: 899, occurred_at: minutesAgo(30) },
    receipt_url: null,
  },
  {
    id: 48211,
    items: ['writing'],
    customer: { id: 511, name: 'حسین کریمی' },
    amount: 4_800_000,
    currency: 'toman',
    received_at: minutesAgo(90),
    received_known: false,
    payment_date: minutesAgo(90),
    method: 'online',
    account: { id: 1, name: 'ملت، حساب اصلی', title: 'ملت، حساب اصلی', bank: 'ملت', tail: '4421' },
    proof: { kind: 'gateway', ref: '8321940' },
    receipt_url: null,
  },
  {
    id: 48100,
    items: ['instalment'],
    customer: { id: 512, name: 'پرونده‌ی ۲۱۴۳' },
    amount: 1_200,
    currency: 'usd',
    received_at: minutesAgo(200),
    received_known: false,
    payment_date: minutesAgo(200),
    method: 'card',
    account: { id: 3, name: 'صندوق دلار دفتر', title: 'صندوق دلار دفتر', bank: '', tail: '' },
    proof: { kind: 'receipt', by: 'امیر عابدی', at: minutesAgo(190) },
    receipt_url: '/media/receipts/48100.jpg',
  },
];

const template = (
  fields: Partial<SmsTemplate> & Pick<SmsTemplate, 'id' | 'name'>,
): SmsTemplate => ({
  family: `family-${String(fields.id)}`,
  version: 1,
  preset: '',
  account: null,
  unit: 'rial',
  parts: [],
  samples: [],
  status: 'draft',
  created_by: 'امیر عابدی',
  created_at: minutesAgo(5000),
  activated_by: null,
  activated_at: null,
  archived_by: null,
  archived_at: null,
  matched_count: 0,
  last_matched_at: null,
  ...fields,
});

const MELLAT_SAMPLE = 'بانک ملت\nواریز:12,000,000ریال\nحساب:*4421\nمانده:87,450,000\n0908-14:32';

const templatesSeed = (): SmsTemplate[] => [
  template({
    id: 1,
    name: 'بانک سامان',
    status: 'active',
    parts: [
      { kind: 'fixed', text: 'بانک سامان\n' },
      { kind: 'direction', in: 'واریز', out: 'برداشت' },
      { kind: 'fixed', text: 'به' },
      { kind: 'card' },
      { kind: 'fixed', text: '\nمبلغ' },
      { kind: 'amount' },
      { kind: 'fixed', text: 'ریال' },
    ],
    samples: ['بانک سامان\nواریز به *9012\nمبلغ 6,900,000 ریال'],
    matched_count: 41,
    activated_by: 'امیر عابدی',
    activated_at: minutesAgo(4000),
  }),
  template({
    id: 2,
    name: 'بانک ملت',
    preset: 'mellat',
    parts: [
      { kind: 'fixed', text: 'بانک ملت\n' },
      { kind: 'direction', in: 'واریز', out: 'برداشت' },
      { kind: 'fixed', text: ':' },
      { kind: 'amount' },
      { kind: 'fixed', text: 'ریال\nحساب:' },
      { kind: 'card' },
      { kind: 'fixed', text: '\nمانده:' },
      { kind: 'ignore', shape: 'token' },
      { kind: 'fixed', text: '\n' },
      { kind: 'datetime', shape: 'md' },
    ],
    samples: [MELLAT_SAMPLE],
  }),
];

const UNREAD_TEXT = 'بانک آینده\nواریز پایا 12,000,000 ریال\nبه حساب ***4421\n1405/09/08 10:12';
const UNREAD_SMS = {
  id: 77,
  outcome: 'unread' as const,
  received_at: minutesAgo(40),
  device: 'آیفون دفتر',
  account: null,
  template: null,
  deposit: null,
  has_text: true,
  text_cleared_at: null,
};

let accounts = accountsSeed();
let receipts = receiptsSeed();
let deposits = depositsSeed();
let received = receivedSeed();
let templates = templatesSeed();
/** A few of lang's built-in banks (`sms_defaults.py`, one template each for money in and out) by name;
 * Mellat's is in the seed already. */
const PRESETS: Record<string, string> = {
  'بانک ملت': 'mellat',
  'بانک سامان': 'saman',
  'بانک پاسارگاد': 'pasargad',
};
const missingPresets = () =>
  Object.entries(PRESETS)
    .filter(([, preset]) => !templates.some((item) => item.preset === preset))
    .map(([name]) => name);
let devices: Device[] = [];
// «اتصال گوشی و پیامک» per account (lang `finance/sms_setup.py`): the pasted texts, the account's own
// active template and when it was activated; the phone and the rest are derived as the server does.
interface MockSetup {
  version: number;
  in: string | null;
  out: string | null;
  template: number | null;
  activatedAt: string | null;
  device: number | null;
}
let setups = new Map<number, MockSetup>();
let changes: (AccountChange & { wallet: number })[] = [];
let nextId = 1000;

export function resetFinanceMocks() {
  accounts = accountsSeed();
  receipts = receiptsSeed();
  deposits = depositsSeed();
  received = receivedSeed();
  templates = templatesSeed();
  devices = [
    {
      id: 1,
      name: 'آیفون دفتر',
      hint: 'x9Ka',
      wallets: [masked(accountsSeed()[0] as Account)],
      is_active: true,
      created_at: minutesAgo(9000),
      created_by: 'امیر عابدی',
      last_seen_at: minutesAgo(12),
      revoked_at: null,
      unread_count: 2,
      last_unread_at: minutesAgo(300),
    },
  ];
  changes = [];
  setups = new Map();
  nextId = 1000;
}
resetFinanceMocks();

const holds = (keys: Set<number>) => {
  const user = storage.get();
  return user !== null && keys.has(user);
};
const conflict = (code: string, extra: object = {}) =>
  HttpResponse.json({ detail: 'Conflict.', code, ...extra }, { status: 409 });
const forbiddenSelf = () =>
  HttpResponse.json({ detail: 'Someone else must decide.' }, { status: 403 });

const holderOf = (item: QueueRow) =>
  accounts.find((account) => account.id === item.account?.id)?.manager ?? null;
const holdsAccount = (accountId: number) => {
  const user = storage.get();
  return (
    user !== null &&
    accounts.find((account) => account.id === accountId)?.manager.id === STAFF[user]
  );
};
const holdsIt = (item: QueueRow) => {
  const user = storage.get();
  return user !== null && holderOf(item)?.id === STAFF[user];
};

const row = (item: QueueRow): ReceiptRow => {
  const { parties, ...rest } = item;
  const mine = holdsIt(item);
  const rows = deposits
    .filter((other) => item.match.deposits.includes(other.id))
    .map(({ id, amount, account, occurred_at, received_at, device }) => ({
      id,
      amount,
      account,
      occurred_at,
      received_at,
      device,
    }));
  return {
    ...rest,
    holder: holderOf(item)?.name ?? null,
    mine,
    match: { ...item.match, rows },
    can_decide: mine && !parties.includes(storage.get() ?? 0),
  };
};

const pay = (item: QueueRow, depositId: number | null) => {
  receipts = receipts.filter((other) => other.id !== item.id);
  if (depositId !== null) deposits = deposits.filter((other) => other.id !== depositId);
};

// Django's tokeniser and the value kinds a number could be (`sms_templates.tokenise`, `fits`).
const TOKEN =
  /([*#xX]*[0-9]+(?:(?:[,./:-][*#xX]*|[*#xX]+)[0-9]+)*[*#xX]*)|((?:(?![0-9_])[\p{L}\p{N}])+)|(\n)|( )|(.)/gsu;
const FITS: [ValueKind, RegExp][] = [
  ['amount', /^(?:\d{1,3}(?:,\d{3})+|\d{1,16})$/],
  ['card', /^[*#xX0-9.-]{0,29}\d$/],
  ['date', /^(?:\d{4}|\d{2})([/.-])\d{1,2}\1\d{1,2}$|^\d{1,2}[/.-]\d{1,2}$/],
  ['time', /^\d{1,2}:\d{2}(?::\d{2})?$/],
  ['datetime', /^\d{2,8}([/.-]\d{1,2}){0,2}[-,/_.]\d{1,2}:?\d{2}$/],
  ['balance', /^(?:\d{1,3}(?:,\d{3})+|\d{1,16})$/],
  ['reference', /^\d{4,12}$/],
];
const DIRECTION_KINDS = ['direction', 'keyword', 'keyword_in', 'keyword_out'];

/** A direction part's words (the older one-way kinds have one). */
function directionWords(part: SmsPart): { in: string; out: string } {
  if (part.kind === 'keyword' || part.kind === 'keyword_in')
    return { in: part.text ?? '', out: '' };
  if (part.kind === 'keyword_out') return { in: '', out: part.text ?? '' };
  return { in: part.in ?? '', out: part.out ?? '' };
}

function tokenise(text: string): SmsToken[] {
  return [...text.replace(/\r\n/g, '\n').matchAll(TOKEN)].flatMap((match): SmsToken[] => {
    if (match[4] !== undefined) return [];
    const value = match[0];
    const kind = match[1] ? 'num' : match[2] ? 'word' : match[3] ? 'nl' : 'punct';
    const digits = value.replace(/\D/g, '').length;
    const fits =
      kind === 'num'
        ? FITS.filter(
            ([name, pattern]) => pattern.test(value) && (name !== 'card' || digits >= 4),
          ).map(([name]) => name)
        : [];
    return [{ kind, text: value, fits }];
  });
}

/** A rough dry run: a sample "reads" when it has every fixed word of the parts and a number for the amount. */
function readSample(parts: SmsPart[], unit: 'rial' | 'toman', sample: string) {
  const words = parts.flatMap((part) =>
    part.kind === 'fixed' ? tokenise(part.text ?? '').map((t) => t.text) : [],
  );
  const tokens = tokenise(sample).map((token) => token.text);
  if (!words.every((word) => tokens.includes(word))) return null;
  const said = directionWords(
    parts.find((part) => DIRECTION_KINDS.includes(part.kind)) ?? {
      kind: 'fixed',
    },
  );
  const has = (word: string) =>
    Boolean(word) && tokenise(word).every((token) => tokens.includes(token.text));
  const direction = has(said.in) ? ('in' as const) : has(said.out) ? ('out' as const) : null;
  if (!direction) return null;
  const amount = tokenise(sample).find(
    (token) => token.fits.includes('amount') && token.text.includes(','),
  );
  const card = tokenise(sample).find((token) => token.text.startsWith('*'));
  if (!amount || !card) return null;
  const raw = Number(amount.text.replace(/,/g, ''));
  return {
    amount: unit === 'rial' ? raw / 10 : raw,
    raw_amount: raw,
    unit,
    card_tail: card.text.slice(-4),
    occurred_at: parts.some((part) => part.kind === 'datetime' || part.kind === 'time')
      ? minutesAgo(10)
      : null,
    direction,
    balance: parts.some((part) => part.kind === 'balance') ? 2_500_000 : null,
    reference: '',
  };
}

/** What the signed-in user's review queue holds (null without the review key): `transactions/`. */
export function reviewState(): { receipts: ReceiptRow[]; deposits: Deposit[] } | null {
  if (!holds(REVIEW)) return null;
  const user = storage.get() ?? 0;
  return {
    receipts: receipts.map(row),
    deposits: deposits.map((item) => {
      const manager = accounts.find((account) => account.id === item.account.id)?.manager;
      return { ...item, mine: manager?.id === STAFF[user], holder: manager?.name ?? null };
    }),
  };
}

/** The paid payments (null without the reports key). */
export const receivedState = (): ReceivedRow[] | null => (holds(REPORTS) ? received : null);

/** Every account (null without the accounts key). */
export const accountState = (): Account[] | null => (holds(ALL) ? accounts : null);

const brief = (item: SmsTemplate) => ({
  id: item.id,
  name: item.name,
  preset: item.preset,
  account: item.account,
  status: item.status,
  unit: item.unit,
});

/** Which direction a template reads a text in, or null: the mock's own reader. */
const readsIn = (item: SmsTemplate, text: string | null) =>
  text ? readSample(item.parts, item.unit, text) : null;

function setupOf(accountId: number): MockSetup {
  const found = setups.get(accountId) ?? {
    version: 1,
    in: null,
    out: null,
    template: null,
    activatedAt: null,
    device: null,
  };
  setups.set(accountId, found);
  return found;
}

function setupState(accountId: number) {
  const found = setupOf(accountId);
  const phone =
    devices.find(
      (device) => device.is_active && device.wallets.some((wallet) => wallet.id === accountId),
    ) ?? null;
  const usable = templates.filter(
    (item) => item.status !== 'archived' && (item.account === null || item.account === accountId),
  );
  const active = usable.filter((item) => item.status === 'active');
  const readBy = (direction: 'in' | 'out') => {
    const text = found[direction];
    const mine = active.filter((item) => item.account === accountId);
    for (const item of [...mine, ...active.filter((other) => other.account === null)]) {
      const reading = readsIn(item, text);
      if (reading?.direction === direction) return { template: brief(item), reading };
    }
    return null;
  };
  const candidates = usable
    .map((item) => {
      const readings = {
        in: readsIn(item, found.in),
        out: readsIn(item, found.out),
      };
      return {
        template: brief(item),
        fits: { in: readings.in?.direction === 'in', out: readings.out?.direction === 'out' },
        readings,
      };
    })
    .filter((item) => item.fits.in || item.fits.out);
  const own = templates.find((item) => item.account === accountId && item.status === 'active');
  return {
    account: accountId,
    version: found.version,
    phone: {
      connected: phone !== null,
      device: phone ? { id: phone.id, name: phone.name, last_seen_at: phone.last_seen_at } : null,
      reusable: devices
        .filter(
          (device) => device.is_active && !device.wallets.some((wallet) => wallet.id === accountId),
        )
        .map((device) => ({ id: device.id, name: device.name })),
    },
    samples: { in: found.in, out: found.out },
    read: { in: readBy('in'), out: readBy('out') },
    candidates,
    tied: false,
    template: own ? brief(own) : null,
    activated_at: found.activatedAt,
    live: null,
  };
}

export const financeHandlers = [
  http.get(`${API}/receipts/`, ({ request }) => {
    if (!holds(REVIEW)) return forbidden();
    const params = new URL(request.url).searchParams;
    const account = Number(params.get('account')) || null;
    const listed = receipts.filter((item) => !account || item.account?.id === account);
    const own = listed.filter(holdsIt);
    const user = storage.get() ?? 0;
    return HttpResponse.json({
      ...pageOf(request, (params.get('scope') === 'mine' ? own : listed).map(row), 30),
      mine_count: own.length,
      accounts: accounts
        .filter((item) => item.kind === 'account' && item.is_active)
        .map((item) => ({ ...masked(item), mine: item.manager.id === STAFF[user] }))
        .sort((a, b) => Number(b.mine) - Number(a.mine)),
    });
  }),
  http.post<{ id: string }>(`${API}/receipts/:id/confirm/`, async ({ params, request }) => {
    if (!holds(REVIEW)) return forbidden();
    const item = receipts.find((other) => String(other.id) === params.id);
    if (!item) return notFound();
    if (!holdsIt(item) || item.parties.includes(storage.get() ?? 0)) return forbiddenSelf();
    const body = (await request.json()) as { deposit?: number };
    if (body.deposit !== undefined && !item.match.deposits.includes(body.deposit))
      return conflict('deposit_mismatch');
    pay(item, body.deposit ?? null);
    return HttpResponse.json({ id: item.id, result: 'confirmed' });
  }),
  http.post<{ id: string }>(`${API}/receipts/:id/decline/`, async ({ params, request }) => {
    if (!holds(REVIEW)) return forbidden();
    const item = receipts.find((other) => String(other.id) === params.id);
    if (!item) return notFound();
    if (!holdsIt(item) || item.parties.includes(storage.get() ?? 0)) return forbiddenSelf();
    const body = (await request.json()) as { reason?: string };
    if (!body.reason?.trim())
      return HttpResponse.json({ reason: ['This field is required.'] }, { status: 400 });
    pay(item, null);
    return HttpResponse.json({ id: item.id, result: 'declined' });
  }),

  http.get(`${API}/deposits/`, ({ request }) => {
    if (!holds(REVIEW)) return forbidden();
    const user = storage.get() ?? 0;
    const rows = deposits.map((item) => {
      const manager = accounts.find((account) => account.id === item.account.id)?.manager;
      return { ...item, mine: manager?.id === STAFF[user], holder: manager?.name ?? null };
    });
    return HttpResponse.json(pageOf(request, rows, 30));
  }),
  http.post<{ id: string }>(`${API}/deposits/:id/link/`, async ({ params, request }) => {
    if (!holds(REVIEW)) return forbidden();
    const item = deposits.find((other) => String(other.id) === params.id);
    if (!item) return notFound();
    const body = (await request.json()) as { payment: number };
    const payment = receipts.find((other) => other.id === body.payment);
    if (!payment) return notFound();
    if (!holdsAccount(item.account.id) || payment.parties.includes(storage.get() ?? 0))
      return forbiddenSelf();
    pay(payment, item.id);
    return HttpResponse.json({ id: payment.id, result: 'confirmed' });
  }),
  http.post<{ id: string }>(`${API}/deposits/:id/dismiss/`, ({ params }) => {
    if (!holds(REVIEW)) return forbidden();
    const item = deposits.find((other) => String(other.id) === params.id);
    if (!item) return notFound();
    if (!holdsAccount(item.account.id)) return forbiddenSelf();
    deposits = deposits.filter((other) => other !== item);
    return HttpResponse.json({ ...item, state: 'dismissed', mine: true });
  }),

  http.get<{ id: string }>(`${API}/received/:id/`, ({ params }) => {
    if (!holds(REPORTS)) return forbidden();
    const item = received.find((other) => String(other.id) === params.id);
    if (!item) return notFound();
    return HttpResponse.json({
      ...item,
      seller: 'نیما رستمی',
      holder: 'امیر عابدی',
      note: '',
      lines: [
        {
          title: 'مشاورهٔ یک‌ساعتهٔ کانادا',
          type: item.items[0] ?? 'general',
          amount: item.amount,
          before_discount: item.amount + 110_000,
          discount_code: 'AUTUMN',
          credit: 0,
        },
      ],
      deposit:
        item.proof.kind === 'deposit'
          ? {
              id: item.proof.deposit ?? 0,
              occurred_at: item.proof.occurred_at ?? null,
              received_at: item.received_at ?? minutesAgo(30),
              device: 'آیفون دفتر',
            }
          : null,
      history: item.proof.kind === 'receipt' ? [decision('confirm', 'امیر عابدی', 190)] : [],
    });
  }),
  http.get(`${API}/received/`, ({ request }) => {
    if (!holds(REPORTS)) return forbidden();
    const params = new URL(request.url).searchParams;
    const rows = received.filter(
      (item) =>
        (!params.get('currency') || item.currency === params.get('currency')) &&
        (!params.get('method') || item.method === params.get('method')) &&
        (!params.get('account') || String(item.account.id) === params.get('account')),
    );
    const totals = [...new Set(rows.map((item) => item.currency))].map((currency) => {
      const mine = rows.filter((item) => item.currency === currency);
      return {
        currency,
        amount: mine.reduce((sum, item) => sum + item.amount, 0),
        count: mine.length,
      };
    });
    return HttpResponse.json({ ...pageOf(request, rows, 50), totals });
  }),

  http.get(`${API}/accounts/`, () =>
    holds(ALL) ? HttpResponse.json({ results: accounts, manages_all: true }) : forbidden(),
  ),
  http.post(`${API}/accounts/`, async ({ request }) => {
    if (!holds(ALL)) return forbidden();
    // `manager` is the holder's staff id on the way in, `{id, name}` on the way out (Django's account row).
    const { manager, ...body } = (await request.json()) as Partial<Omit<Account, 'manager'>> & {
      manager?: number;
    };
    if (body.card_number && !/^\d{16}$/.test(body.card_number.replace(/\D/g, '')))
      return HttpResponse.json(
        { card_number: ['Enter a valid 16-digit card number.'] },
        { status: 400 },
      );
    if (body.title && nameTaken(body.title, body.currency ?? 'toman'))
      return HttpResponse.json({ title: [NAME_TAKEN] }, { status: 400 });
    const card = body.card_number?.replace(/\D/g, '') ?? null;
    const account: Account = {
      ...(accountsSeed()[1] as Account),
      ...body,
      name: body.title ?? '',
      id: ++nextId,
      ...(manager ? { manager: { id: manager, name: body.holder_name ?? '' } } : {}),
      card_number: card,
      tail: card?.slice(-4) ?? '',
      bank: '',
      is_default: false,
      sellable: false,
    };
    accounts = [...accounts, account];
    return HttpResponse.json(account, { status: 201 });
  }),
  http.patch<{ id: string }>(`${API}/accounts/:id/`, async ({ params, request }) => {
    if (!holds(ALL)) return forbidden();
    const account = accounts.find((other) => String(other.id) === params.id);
    if (!account) return notFound();
    const body = (await request.json()) as Partial<Account>;
    if (body.title && nameTaken(body.title, account.currency, account.id))
      return HttpResponse.json({ title: [NAME_TAKEN] }, { status: 400 });
    for (const [field, value] of Object.entries(body))
      changes.unshift({
        id: ++nextId,
        wallet: account.id,
        field,
        old: JSON.stringify(account[field as keyof Account] ?? ''),
        new: JSON.stringify(value),
        at: new Date().toISOString(),
        by: 'امیر عابدی',
      });
    Object.assign(account, body, body.title ? { name: body.title } : {});
    return HttpResponse.json(account);
  }),
  http.post<{ id: string }>(`${API}/accounts/:id/deactivate/`, async ({ params, request }) => {
    if (!holds(ALL)) return forbidden();
    const account = accounts.find((other) => String(other.id) === params.id);
    if (!account) return notFound();
    if (account.is_default) return conflict('is_default');
    const body = (await request.json()) as { move_to?: number };
    const open = receipts.filter((item) => item.account?.id === account.id).length;
    if (open && body.move_to === undefined) return conflict('open_payments', { count: open });
    Object.assign(account, { is_active: false, sellable: false, auto_settle: false });
    return HttpResponse.json({ moved: open, move_to: body.move_to ?? null });
  }),
  http.get<{ id: string }>(`${API}/accounts/:id/changes/`, ({ params }) =>
    holds(ALL)
      ? HttpResponse.json(changes.filter((change) => String(change.wallet) === params.id))
      : forbidden(),
  ),

  http.get(`${API}/devices/`, () => (holds(ALL) ? HttpResponse.json(devices) : forbidden())),
  // The signed Shortcut isn't committed yet (lang `devices/shortcut/`: 404 `shortcut_missing`).
  http.all(`${API}/devices/shortcut/`, () =>
    holds(ALL)
      ? HttpResponse.json({ detail: 'not ready', code: 'shortcut_missing' }, { status: 404 })
      : forbidden(),
  ),
  http.get<{ id: string }>(`${API}/accounts/:id/sms/setup/`, ({ params }) => {
    if (!holds(ALL) || !accounts.some((item) => String(item.id) === params.id)) return forbidden();
    return HttpResponse.json(setupState(Number(params.id)));
  }),
  http.patch<{ id: string }>(`${API}/accounts/:id/sms/setup/`, async ({ params, request }) => {
    if (!holds(ALL)) return forbidden();
    const found = setupOf(Number(params.id));
    const body = (await request.json()) as { version?: number; in?: string; out?: string };
    if (body.version !== undefined && body.version !== found.version) return conflict('stale');
    // As lang's `sms_templates.normalise`: Persian and Arabic digits become ASCII.
    const plain = (text: string) =>
      text.replace(/[۰-۹٠-٩]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'.indexOf(digit) % 10));
    if (body.in !== undefined) found.in = plain(body.in) || null;
    if (body.out !== undefined) found.out = plain(body.out) || null;
    found.version += 1;
    return HttpResponse.json(setupState(Number(params.id)));
  }),
  http.post<{ id: string }>(`${API}/accounts/:id/sms/setup/phone/`, async ({ params, request }) => {
    if (!holds(ALL)) return forbidden();
    const { device } = (await request.json()) as { device: number };
    const found = devices.find((other) => other.id === device);
    const account = accounts.find((other) => String(other.id) === params.id);
    if (!found || !account) return notFound();
    found.wallets = [...found.wallets, masked(account)];
    return HttpResponse.json(setupState(Number(params.id)));
  }),
  http.post<{ id: string }>(
    `${API}/accounts/:id/sms/setup/tokenise/`,
    async ({ params, request }) => {
      if (!holds(ALL)) return forbidden();
      const { direction } = (await request.json()) as { direction: 'in' | 'out' };
      const text = setupOf(Number(params.id))[direction];
      if (!text) return HttpResponse.json({ code: 'no_samples' }, { status: 400 });
      return HttpResponse.json({ tokens: tokenise(text) });
    },
  ),
  http.post<{ id: string }>(`${API}/accounts/:id/sms/setup/check/`, async ({ params, request }) => {
    if (!holds(ALL)) return forbidden();
    const body = (await request.json()) as { parts: SmsPart[]; unit: 'rial' | 'toman' };
    const found = setupOf(Number(params.id));
    const readings = {
      in: readSample(body.parts, body.unit, found.in ?? ''),
      out: readSample(body.parts, body.unit, found.out ?? ''),
    };
    return HttpResponse.json({
      fits: { in: readings.in?.direction === 'in', out: readings.out?.direction === 'out' },
      readings,
    });
  }),
  http.post<{ id: string }>(
    `${API}/accounts/:id/sms/setup/activate/`,
    async ({ params, request }) => {
      if (!holds(ALL)) return forbidden();
      const accountId = Number(params.id);
      const found = setupOf(accountId);
      const body = (await request.json()) as {
        version?: number;
        template?: number;
        parts?: SmsPart[];
        unit?: 'rial' | 'toman';
        name?: string;
      };
      if (body.version !== undefined && body.version !== found.version) return conflict('stale');
      const source = templates.find((item) => item.id === body.template);
      if (body.template !== undefined && !source) return notFound();
      const parts = source?.parts ?? body.parts ?? [];
      const unit = source?.unit ?? body.unit ?? 'rial';
      if (
        readSample(parts, unit, found.in ?? '')?.direction !== 'in' ||
        readSample(parts, unit, found.out ?? '')?.direction !== 'out'
      )
        return HttpResponse.json({ code: 'sample_unread' }, { status: 400 });
      templates = templates.map((item) =>
        item.account === accountId && item.status === 'active'
          ? { ...item, status: 'archived' as const }
          : item,
      );
      templates = [
        ...templates,
        template({
          id: ++nextId,
          name: body.name || source?.name || 'SMS',
          account: accountId,
          status: 'active',
          parts,
          unit,
        }),
      ];
      found.activatedAt = new Date().toISOString();
      found.version += 1;
      return HttpResponse.json(setupState(accountId));
    },
  ),
  http.post(`${API}/devices/pairings/`, async ({ request }) => {
    if (!holds(ALL)) return forbidden();
    const body = (await request.json()) as { wallets?: number[]; device?: number };
    const device = devices.find((other) => other.id === body.device);
    if (body.device && !device) return notFound();
    if (device && !device.is_active) return conflict('revoked');
    return HttpResponse.json(
      {
        code: '48291736',
        expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
        device: device?.id ?? null,
        wallets: device
          ? device.wallets
          : accounts.filter((account) => body.wallets?.includes(account.id)).map(masked),
      },
      { status: 201 },
    );
  }),
  http.post(`${API}/devices/`, async ({ request }) => {
    if (!holds(ALL)) return forbidden();
    const body = (await request.json()) as { name: string; wallets: number[] };
    const device: Device = {
      id: ++nextId,
      name: body.name,
      hint: 'Zq7w',
      wallets: accounts.filter((account) => body.wallets.includes(account.id)).map(masked),
      is_active: true,
      created_at: new Date().toISOString(),
      created_by: 'امیر عابدی',
      last_seen_at: null,
      revoked_at: null,
      unread_count: 0,
      last_unread_at: null,
    };
    devices = [device, ...devices];
    return HttpResponse.json({ ...device, token: 'fin_dev_mock_token_Zq7w' }, { status: 201 });
  }),
  http.post<{ id: string }>(`${API}/devices/:id/revoke/`, ({ params }) => {
    if (!holds(ALL)) return forbidden();
    const device = devices.find((other) => String(other.id) === params.id);
    if (!device) return notFound();
    if (!device.is_active) return conflict('revoked');
    Object.assign(device, { is_active: false, revoked_at: new Date().toISOString() });
    return HttpResponse.json(device);
  }),

  // One unread message (a bank wording no template knows yet), its text only on its own address.
  http.get(`${API}/sms/`, () =>
    holds(ALL)
      ? HttpResponse.json({
          count: 1,
          page_size: 30,
          results: [UNREAD_SMS],
        })
      : forbidden(),
  ),
  http.get<{ id: string }>(`${API}/sms/:id/`, ({ params }) =>
    holds(ALL) && params.id === String(UNREAD_SMS.id)
      ? HttpResponse.json({ ...UNREAD_SMS, text: UNREAD_TEXT })
      : notFound(),
  ),
  http.get(`${API}/sms-templates/`, () =>
    holds(ALL) ? HttpResponse.json(templates) : forbidden(),
  ),
  http.get(`${API}/sms-templates/presets/`, () =>
    holds(ALL) ? HttpResponse.json({ missing: missingPresets() }) : forbidden(),
  ),
  http.post(`${API}/sms-templates/presets/`, () => {
    if (!holds(ALL)) return forbidden();
    const added = missingPresets();
    templates = [
      ...templates,
      ...added.map((name, index) =>
        template({ id: ++nextId, name, preset: PRESETS[name] ?? `bank-${String(index)}` }),
      ),
    ];
    return HttpResponse.json({ added, missing: [] });
  }),
  http.post(`${API}/sms-templates/tokenise/`, async ({ request }) => {
    if (!holds(ALL)) return forbidden();
    const { text } = (await request.json()) as { text: string };
    return HttpResponse.json({ tokens: tokenise(text) });
  }),
  http.post(`${API}/sms-templates/dry-run/`, async ({ request }) => {
    if (!holds(ALL)) return forbidden();
    const body = (await request.json()) as {
      parts: SmsPart[];
      unit: 'rial' | 'toman';
      samples: string[];
    };
    const count = (kind: string) => body.parts.filter((part) => part.kind === kind).length;
    const directions = DIRECTION_KINDS.reduce((sum, kind) => sum + count(kind), 0);
    if (count('amount') !== 1 || count('card') !== 1 || directions !== 1)
      return HttpResponse.json({
        error: 'Mark exactly one amount, one card and one money-in or money-out word.',
        results: [],
      });
    return HttpResponse.json({
      error: null,
      results: body.samples.map((sample) => {
        const reading = readSample(body.parts, body.unit, sample);
        const said = directionWords(
          body.parts.find((part) => DIRECTION_KINDS.includes(part.kind)) ?? { kind: 'fixed' },
        );
        // The same sample with its word swapped (Django swaps the token; the mock its text).
        const swapped =
          reading && said.in && said.out
            ? reading.direction === 'in'
              ? sample.replace(said.in, said.out)
              : sample.replace(said.out, said.in)
            : null;
        const other = swapped
          ? { reading: readSample(body.parts, body.unit, swapped), clashes: [], replaces: [] }
          : null;
        return { reading, clashes: [], replaces: [], other };
      }),
    });
  }),
  http.post(`${API}/sms-templates/`, async ({ request }) => {
    if (!holds(ALL)) return forbidden();
    const body = (await request.json()) as Pick<SmsTemplate, 'name' | 'unit' | 'parts' | 'samples'>;
    const made = template({ id: ++nextId, ...body });
    templates = [...templates, made];
    return HttpResponse.json(made, { status: 201 });
  }),
  http.patch<{ id: string }>(`${API}/sms-templates/:id/`, async ({ params, request }) => {
    if (!holds(ALL)) return forbidden();
    const found = templates.find((other) => String(other.id) === params.id);
    if (!found) return notFound();
    if (found.status === 'archived') return conflict('archived');
    const body = (await request.json()) as Partial<SmsTemplate>;
    if (found.status === 'active') {
      const next = template({
        ...found,
        ...body,
        id: ++nextId,
        version: found.version + 1,
        status: 'draft',
      });
      templates = [...templates, next];
      return HttpResponse.json(next, { status: 201 });
    }
    Object.assign(found, body);
    return HttpResponse.json(found);
  }),
  http.post<{ id: string }>(`${API}/sms-templates/:id/activate/`, ({ params }) => {
    if (!holds(ALL)) return forbidden();
    const found = templates.find((other) => String(other.id) === params.id);
    if (!found) return notFound();
    if (found.status !== 'draft') return conflict('not_draft');
    Object.assign(found, {
      status: 'active',
      activated_by: 'امیر عابدی',
      activated_at: new Date().toISOString(),
    });
    return HttpResponse.json(found);
  }),
  http.post<{ id: string }>(`${API}/sms-templates/:id/archive/`, ({ params }) => {
    if (!holds(ALL)) return forbidden();
    const found = templates.find((other) => String(other.id) === params.id);
    if (!found) return notFound();
    if (found.status === 'archived') return conflict('archived');
    Object.assign(found, {
      status: 'archived',
      archived_by: 'امیر عابدی',
      archived_at: new Date().toISOString(),
    });
    return HttpResponse.json(found);
  }),
];
