import { http, HttpResponse } from 'msw';
import type {
  AssignData,
  CommissionRule,
  CommissionRuleInput,
  AssignSettings,
  BuilderClause,
  ClauseChange,
  ClauseEdit,
  ContractBuilder,
  ContractDocument,
  ContractDraft,
  ContractRegister,
  ContractStatus,
  RegisterContract,
  ContractTemplate,
  TextChangeKind,
  TextVersion,
  DraftTerm,
  FunnelData,
  HealthData,
  HealthTeam,
  TeamData,
  TeamRange,
} from '@/features/sales/api';
import type { ClauseKind } from '@/lib/contractText';
import type {
  LeadImportChange,
  LeadImportOptions,
  LeadImportPreview,
  LeadImportProblem,
} from '@/lib/leads/api';
import { uploadSource } from './leadSources';
import { forbidden, notFound, pageOf, storage } from './session';
import { failed, monthOf, saveStages, stagesOf, stateOrError, type SalesState } from './sales';
import { openHandoff } from './handoff';
import { finalText, valuesOf } from './contractText';
import {
  BUILTIN_VARIABLES,
  OFFER_TEMPLATES,
  STANDARD_CLAUSES,
  STANDARD_VARIABLES,
  TURKEY_CLAUSES,
} from './salesCustomer';

/**
 * Fake sales-manager API (docs/backend-changes.md S34–S40, T12; the board's stages S48). Only Reza (user 4, with
 * can_assign_to_seller) may use it, like Django's CanAssignToStaff.
 */

const MANAGERS = new Set([4]);

/** The customers' contracts (round 3): every status, a page of 20, two without a seller. */
const REGISTER_PAGE = 20;
const REGISTER_SELLERS = [
  { id: 21, name: 'سارا محمدی' },
  { id: 22, name: 'علی رضایی' },
];
const REGISTER_LABELS = {
  1: 'در حال بررسی',
  2: 'فعال',
  3: 'رد شده',
  4: 'فسخ شده',
  5: 'متوقف شده',
  6: 'پایان یافته',
  7: 'اتمام قرارداد',
} as const;
const REGISTER_NAMES = [
  'نگار احمدی',
  'امیر حسینی',
  'مهسا کریمی',
  'رضا موسوی',
  'سحر نوری',
  'کیان صادقی',
  'لیلا جعفری',
];
const REGISTER_ROWS: RegisterContract[] = Array.from({ length: 24 }, (_, index) => {
  const code = ((index % 7) + 1) as ContractStatus;
  const seller = index % 5 === 3 ? null : (REGISTER_SELLERS[index % 2] ?? null);
  return {
    id: 832 - index,
    title: index % 3 ? 'پذیرش · آلمان' : 'پذیرش + ویزا · کانادا',
    template: null,
    customer: {
      id: 300 + index,
      name: `${REGISTER_NAMES[index % REGISTER_NAMES.length] ?? ''}${index >= 7 ? ` ${String(index)}` : ''}`,
      phone: `0912 ••• ${String(4580 + index)}`,
    },
    status: { code, label: REGISTER_LABELS[code] },
    start_date: new Date(Date.UTC(2026, 10, 30 - index)).toISOString().slice(0, 10),
    offered_at: new Date(Date.UTC(2026, 10, 28 - index)).toISOString(),
    amount: index % 6 === 5 ? null : 280_000_000 - index * 5_000_000,
    amount_text: index % 6 === 5 ? '4,500 یورو' : null,
    seller,
  };
});

const BASE = '/api/sales/v1/manager';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

interface ManagerState {
  routingRules: NonNullable<AssignData['routing']>['rules'];
  settings: AssignSettings;
  queue: AssignData['queue']['results'];
  /** Leads given out, by seller. */
  assigned: Map<number, number>;
  decided: Set<number>;
  /** What the manager saw when returning an offer (Django's `SalesOffer.reviewed`), by lead. */
  reviewed: Map<number, { terms: Partial<Record<DraftTerm, string>>; clauses: ClauseEdit[] }>;
  reminded: Set<number>;
  /** Sellers hidden from the load cards. */
  hidden: Set<number>;
  oldest: HealthData['oldest'];
}

const NIMA = 8;
const MAHDI = 31;
const SARA = 32;
const OMID = 33;
const KAVEH = 34;
const SELLER_NAMES = new Map([
  [MAHDI, 'مهدی توکلی'],
  [NIMA, 'نیما رستمی'],
  [SARA, 'سارا جهانی'],
  [OMID, 'امید رنجبر'],
  [KAVEH, 'کاوه نادری'],
]);

const managerState = (): ManagerState => ({
  routingRules: [],
  settings: {
    on: true,
    mode: 'least_load',
    escalation: 'alert',
    day_start: null,
    day_end: null,
    escalate_after: 2880,
    skipped_sellers: [],
  },
  queue: [
    {
      lead: 901,
      customer: 130,
      name: 'آیدا شفیعی',
      degree: 2,
      countries: ['ایتالیا'],
      cause: 'خرید ناموفق «مشاوره‌ی اپلای ایتالیا»',
      score: 72,
      created_at: ago(26 * MINUTE),
      suggested: OMID,
    },
    {
      lead: 902,
      customer: 131,
      name: 'سینا قربانی',
      degree: 3,
      countries: ['کانادا'],
      cause: 'درخواست تماس از پنل · صفحه‌ی قرارداد',
      score: 79,
      created_at: ago(18 * MINUTE),
      suggested: MAHDI,
    },
    {
      lead: 903,
      customer: 132,
      name: 'نگین افشار',
      degree: 1,
      countries: ['ترکیه'],
      cause: 'مسیر اپلای رایگان ترکیه · مدارک آپلود شد',
      score: 58,
      created_at: ago(9 * MINUTE),
      suggested: OMID,
    },
    {
      lead: 904,
      customer: 133,
      name: 'رامین کیانی',
      degree: 2,
      countries: ['آلمان'],
      cause: 'تخمین شانس پذیرش',
      score: 44,
      created_at: ago(4 * MINUTE),
      suggested: MAHDI,
    },
  ],
  assigned: new Map(),
  decided: new Set(),
  reviewed: new Map(),
  reminded: new Set(),
  hidden: new Set(),
  oldest: [
    {
      task: 801,
      text: 'پیشنهاد اقساطی را برای داوود صالحی بفرست',
      person: 'داوود صالحی',
      context: 'لید',
      owner: { id: KAVEH, name: 'کاوه نادری' },
      days: 6,
    },
    {
      task: 802,
      text: 'تماس دوم با لید وبینار کانادا',
      person: 'آرش نیکو',
      context: 'لید',
      owner: { id: KAVEH, name: 'کاوه نادری' },
      days: 5,
    },
    {
      task: 803,
      text: 'متقاضی ۲ اپلای را تأیید نکرده؛ ددلاین نزدیک',
      person: 'سارا محمدی',
      context: 'پرونده ۱۲۴۰',
      owner: { id: 21, name: 'حسین رحیمی' },
      days: 3,
    },
  ],
});

let manager: ManagerState | null = null;
let builder: ContractBuilder | null = null;
/** The templates beside the standard contract (S68), by id: free apply to Turkey to start with. */
let others: Map<number, ContractBuilder> | null = null;
const STANDARD_TEMPLATE: ContractTemplate = {
  id: null,
  name: 'قرارداد استاندارد',
  description: '',
  is_active: true,
};

/** Django's service kinds a manager can put in a contract (`client_services.offers.catalog`). */
const SERVICE_CATALOG: NonNullable<ContractBuilder['services']>['catalog'] = [
  { key: 'admission', name: 'پذیرش', team: 1 },
  { key: 'visa', name: 'ویزا', team: 9 },
  { key: 'search', name: 'سرچ', team: 7 },
  { key: 'correspondence', name: 'مکاتبه با استاد', team: 1 },
  { key: 'writing', name: 'نگارش', team: 6 },
];

/** Django's contract builder (S64): the standard clauses, the price list and the offer's rules. */
const builderState = (): ContractBuilder => ({
  template: STANDARD_TEMPLATE,
  templates: [],
  clauses: STANDARD_CLAUSES.map((clause) => ({
    ...clause,
    is_active: true,
    updated_at: ago(30 * 24 * HOUR),
  })),
  prices: [
    { feature: 'admission', price: 70_000_000, is_active: true },
    { feature: 'visa', price: 40_000_000, is_active: true },
    { feature: 'writing', price: 25_000_000, is_active: true },
  ],
  rules: {
    approval_above: 10,
    discounts: [0, 5, 10, 15],
    durations: [6, 12, 18],
    max_instalments: 4,
    min_prepayment: 30,
    max_applies: 30,
    min_applies: 1,
    currency: 'IRT',
    min_amount: null,
    max_amount: null,
    countries: [],
    degrees: [],
  },
  limits: {
    currencies: [
      { id: 'IRT', name: 'تومان' },
      { id: 'EUR', name: 'یورو' },
      { id: 'USD', name: 'دلار' },
      { id: 'CAD', name: 'دلار کانادا' },
      { id: 'GBP', name: 'پوند' },
    ],
    countries: [
      { id: 1, name: 'آلمان' },
      { id: 2, name: 'ترکیه' },
      { id: 3, name: 'هلند' },
    ],
    degrees: [
      { id: 1, name: 'کارشناسی' },
      { id: 2, name: 'کارشناسی ارشد' },
      { id: 3, name: 'دکترا' },
    ],
  },
  versions: [],
  variables: STANDARD_VARIABLES,
  builtins: BUILTIN_VARIABLES,
  // SVC7: none listed yet, so the kind is priced the old way.
  services: { price: null, rows: [], catalog: SERVICE_CATALOG },
});

/** Free apply to Turkey (S68): one fixed clause, admission at 0 toman, no instalments. */
const turkeyState = (): ContractBuilder => ({
  ...builderState(),
  template: {
    id: 1,
    name: OFFER_TEMPLATES[1]?.name ?? '',
    description: OFFER_TEMPLATES[1]?.description ?? '',
    is_active: true,
  },
  clauses: TURKEY_CLAUSES.map((clause) => ({
    ...clause,
    is_active: true,
    updated_at: ago(10 * 24 * HOUR),
  })),
  prices: [
    { feature: 'admission', price: 0, is_active: true },
    { feature: 'visa', price: null, is_active: false },
    { feature: 'writing', price: null, is_active: false },
  ],
  rules: { ...builderState().rules, discounts: [0], durations: [6, 12], max_instalments: 1 },
  variables: [],
});

/** One kind of contract's builder state (`?template=`), or null for one that doesn't exist. */
function kindState(template: number | null): ContractBuilder | null {
  if (template === null) return (builder ??= builderState());
  others ??= new Map([[1, turkeyState()]]);
  return others.get(template) ?? null;
}

const kindOf = (request: Request) => {
  const value = new URL(request.url).searchParams.get('template');
  return value === null || value === 'standard' ? null : Number(value);
};

/** Django's `ContractBuilderView`: the kind shown, and every kind with its count of clauses. */
function builderBody(state: ContractBuilder): ContractBuilder {
  kindState(null);
  kindState(1);
  const all = [builder, ...(others ?? new Map<number, ContractBuilder>()).values()].filter(
    (item): item is ContractBuilder => item !== null,
  );
  return {
    ...state,
    templates: all.map((item) => ({
      ...item.template,
      clauses: item.clauses.filter((clause) => clause.is_active).length,
    })),
  };
}

/** Django's `changes`: what a version changed from the one before. */
function textChanges(
  before: ContractBuilder['clauses'],
  after: ContractBuilder['clauses'],
): TextVersion['changes'] {
  const rows: TextVersion['changes'] = [];
  const row = (kind: TextChangeKind, clause: BuilderClause, was: string | null = null) => ({
    kind,
    clause_kind: clause.kind,
    title: clause.title,
    text: clause.text,
    before: was,
  });
  for (const clause of after) {
    const was = before.find((item) => item.id === clause.id);
    if (!was) rows.push(row('added', clause));
    else if (was.title !== clause.title || was.text !== clause.text || was.kind !== clause.kind)
      rows.push(row('changed', clause, was.text));
    else if (was.locked !== clause.locked)
      rows.push(row(clause.locked ? 'locked' : 'unlocked', clause));
  }
  for (const clause of before)
    if (!after.some((item) => item.id === clause.id)) rows.push(row('removed', clause));
  return rows;
}

/** Django's `label_of` (S69): an article by its title, a clause or note by its start. */
function labelOf(clause: { kind: ClauseKind; title: string; text: string }) {
  if (clause.kind === 'article') return `ماده «${clause.title}»`;
  const start = clause.text.split(/\s+/).slice(0, 6).join(' ');
  return `${clause.kind === 'note' ? 'تبصره' : 'بند'} «${start}…»`;
}

/** Keeps the text after a change as a new version (the first change also keeps the text before). */

function keepVersion(state: ContractBuilder, before: ContractBuilder['clauses'], note: string) {
  const active = state.clauses.filter((clause) => clause.is_active);
  const last = state.versions[0];
  if (!last)
    state.versions.unshift({
      number: 1,
      created_at: new Date().toISOString(),
      note: '',
      author: '',
      clauses: before.length,
      changes: [],
    });
  state.versions.unshift({
    number: (state.versions[0]?.number ?? 0) + 1,
    created_at: new Date().toISOString(),
    note,
    author: 'رضا کریمی',
    clauses: active.length,
    changes: textChanges(before, active),
  });
}

/** The commission rules (S60) in force this month, as api/sales/v1/commission.py lists them. */
const freshRules = (): CommissionRule[] => [
  {
    id: 1,
    seller: null,
    seller_name: null,
    basis: 'contracts',
    threshold: 4,
    until: 8,
    currency: 'IRT',
    reward: 'percent',
    percent: 2,
    amount: null,
    since: '2026-10-23',
  },
  {
    id: 2,
    seller: null,
    seller_name: null,
    basis: 'contracts',
    threshold: 8,
    until: null,
    currency: 'IRT',
    reward: 'percent',
    percent: 3,
    amount: null,
    since: '2026-10-23',
  },
  {
    id: 3,
    seller: null,
    seller_name: null,
    basis: 'sales',
    threshold: 700_000_000,
    until: null,
    currency: 'IRT',
    reward: 'percent',
    percent: 4,
    amount: null,
    since: '2026-10-23',
  },
  {
    id: 4,
    seller: null,
    seller_name: null,
    basis: 'contracts',
    threshold: 10,
    until: null,
    currency: 'IRT',
    reward: 'bonus',
    percent: null,
    amount: 5_000_000,
    since: '2026-10-23',
  },
];
let commissionRules = freshRules();
let nextRule = 10;

/** Django's `CurrencyUnit` as ISO codes, the toman first. */
const CURRENCIES = ['IRT', 'EUR', 'USD', 'CAD', 'GBP'];
/** Toman per unit: a fixed stand-in for `finance.ExchangeRate`. */
const TOMAN_PER: Record<string, number> = {
  IRT: 1,
  EUR: 110_000,
  USD: 100_000,
  CAD: 72_000,
  GBP: 128_000,
};
const toToman = (value: number, currency: string) => value * (TOMAN_PER[currency] ?? 1);

/** Where a rule's range ends; `Infinity` when it has no limit. */
const topOf = (rule: Pick<CommissionRule, 'until'>) => rule.until ?? Number.POSITIVE_INFINITY;

/**
 * A seller's commission in toman, as Django's `commission_of` (no fixed rate from a target here):
 * the month's sales are converted into each rule's currency, and a rule counts when the month is
 * inside its range (`threshold` ≤ month < `until`).
 */
function commissionOf(seller: number, won: number, sales: number): number | null {
  const mine = commissionRules.filter((rule) => rule.seller === null || rule.seller === seller);
  if (mine.length === 0) return null;
  const measure = (rule: CommissionRule) =>
    rule.basis === 'contracts' ? won : sales / (TOMAN_PER[rule.currency] ?? 1);
  const inside = mine.filter(
    (rule) => measure(rule) >= rule.threshold && measure(rule) < topOf(rule),
  );
  const best = (reward: CommissionRule['reward'], value: (rule: CommissionRule) => number) =>
    Math.max(0, ...inside.filter((rule) => rule.reward === reward).map(value));
  const tiersOf = (basis: CommissionRule['basis']) =>
    mine.filter((rule) => rule.reward === 'tiered' && rule.basis === basis);
  // The part of the sales inside each range, at its percent.
  const bySales = tiersOf('sales').reduce((sum, tier) => {
    const month = measure(tier);
    const part = Math.max(0, Math.min(month, topOf(tier)) - tier.threshold);
    return sum + toToman((part * (tier.percent ?? 0)) / 100, tier.currency);
  }, 0);
  // Contract by contract, on an average contract (Django's `tiered_by_contracts`).
  const points = tiersOf('contracts').reduce((sum, tier) => {
    const last = Math.min(won, topOf(tier) - 1);
    return sum + Math.max(0, last - Math.max(tier.threshold, 1) + 1) * (tier.percent ?? 0);
  }, 0);
  const byContracts = won ? ((sales / won) * points) / 100 : 0;
  const share = Math.max(
    (sales * best('percent', (rule) => rule.percent ?? 0)) / 100,
    bySales,
    byContracts,
  );
  return Math.round(
    share +
      best('bonus', (rule) => toToman(rule.amount ?? 0, rule.currency)) +
      best('per_contract', (rule) => toToman(rule.amount ?? 0, rule.currency)) * won,
  );
}

/** A range's bound in toman for sales; contracts stay a count. */
const inToman = (rule: CommissionRuleInput, value: number) =>
  rule.basis === 'sales' ? toToman(value, rule.currency) : value;

/** Django's RuleSerializer checks, with its error shapes. */
function ruleError(body: CommissionRuleInput, id?: number): Record<string, string[]> | null {
  const inPercent = body.reward === 'percent' || body.reward === 'tiered';
  if (inPercent && !(body.percent && body.percent > 0 && body.percent <= 100))
    return { percent: ['Give a percent above zero.'] };
  if (!inPercent && !(body.amount && body.amount > 0))
    return { amount: ['Give an amount above zero.'] };
  if (body.threshold < 0 || (body.basis === 'contracts' && body.threshold > 1000))
    return { threshold: ['At most 1000 contracts.'] };
  if (body.until !== null && body.until <= body.threshold)
    return { until: ['Must be more than the start.'] };
  if (!CURRENCIES.includes(body.currency)) return { currency: ['Choose a currency.'] };
  if (body.seller !== null && !SELLER_NAMES.has(body.seller))
    return { seller: ['Choose an active seller.'] };
  if (
    commissionRules.some(
      (rule) =>
        rule.id !== id &&
        rule.seller === body.seller &&
        rule.basis === body.basis &&
        rule.reward === body.reward &&
        // Sales ranges in toman, so rules in different currencies compare too.
        inToman(rule, rule.threshold) < inToman(body, topOf(body)) &&
        inToman(body, body.threshold) < inToman(rule, topOf(rule)),
    )
  )
    return { threshold: ['This range overlaps another rule.'] };
  return null;
}

function managerOrError(): { sales: SalesState; manager: ManagerState } | Response {
  const user = storage.get();
  if (!user || !MANAGERS.has(user)) return forbidden();
  const sales = stateOrError();
  if (failed(sales)) return sales;
  manager ??= managerState();
  return { sales, manager };
}

const sellers = (state: ManagerState): AssignData['sellers'] => {
  const extra = (id: number) =>
    [...state.assigned.values()].filter((seller) => seller === id).length;
  return [
    {
      id: NIMA,
      name: 'نیما رستمی',
      status: 'available',
      busy_until: null,
      open: 18 + extra(NIMA),
      uncalled: 6,
      response_minutes: 22,
      office_extension: 250,
      mobile_extension: 301,
      hidden: state.hidden.has(NIMA),
      auto: !state.settings.skipped_sellers.includes(NIMA),
    },
    {
      id: MAHDI,
      name: 'مهدی توکلی',
      status: 'available',
      busy_until: null,
      open: 11 + extra(MAHDI),
      uncalled: 1,
      response_minutes: 14,
      office_extension: 251,
      mobile_extension: null,
      hidden: state.hidden.has(MAHDI),
      auto: !state.settings.skipped_sellers.includes(MAHDI),
    },
    {
      id: SARA,
      name: 'سارا جهانی',
      status: 'busy',
      busy_until: new Date(Date.now() + 2 * HOUR).toISOString(),
      open: 15 + extra(SARA),
      uncalled: 3,
      response_minutes: 31,
      office_extension: 252,
      mobile_extension: 302,
      hidden: state.hidden.has(SARA),
      auto: !state.settings.skipped_sellers.includes(SARA),
    },
    {
      id: OMID,
      name: 'امید رنجبر',
      status: 'available',
      busy_until: null,
      open: 7 + extra(OMID),
      uncalled: 0,
      response_minutes: 12,
      office_extension: null,
      mobile_extension: null,
      hidden: state.hidden.has(OMID),
      auto: !state.settings.skipped_sellers.includes(OMID),
    },
    {
      id: KAVEH,
      name: 'کاوه نادری',
      status: 'away',
      busy_until: null,
      open: 9,
      uncalled: 2,
      response_minutes: 40,
      office_extension: 253,
      mobile_extension: null,
      hidden: state.hidden.has(KAVEH),
      auto: !state.settings.skipped_sellers.includes(KAVEH),
    },
  ];
};

/** Django's `terms_lines`: after a return, what each changed line said then. */
function termsWithPrevious(
  before: Partial<Record<DraftTerm, string>> | undefined,
  lines: { key: DraftTerm; value: string }[],
): ContractDraft['terms'] {
  return lines.map((line) => {
    const then = before?.[line.key];
    return { ...line, previous: then !== undefined && then !== line.value ? then : null };
  });
}

/** Django's `review_rows`: each edit with the standard text it changes. */
function clauseChanges(edits: ClauseEdit[], reviewed: ClauseEdit[] | undefined): ClauseChange[] {
  const same = (a: ClauseEdit, b: ClauseEdit) =>
    a.clause === b.clause &&
    a.title === b.title &&
    a.text === b.text &&
    a.removed === b.removed &&
    (a.after ?? null) === (b.after ?? null);
  // Each clause's article, in the contract's order (Django's `articles_of`).
  let current = '';
  const articles = new Map(
    STANDARD_CLAUSES.map((clause) => {
      if (clause.kind === 'article') current = clause.title;
      return [clause.id, current];
    }),
  );
  return edits.map((edit) => {
    const base = STANDARD_CLAUSES.find((clause) => clause.id === edit.clause);
    const anchor = edit.clause ?? edit.after;
    return {
      kind: edit.clause === null ? 'added' : edit.removed ? 'removed' : 'changed',
      clause_kind: base?.kind ?? edit.kind,
      article:
        edit.kind === 'article' && edit.clause === null
          ? edit.title
          : anchor === null
            ? current
            : (articles.get(anchor) ?? ''),
      title: edit.title,
      text: edit.text,
      base_title: base?.title ?? null,
      base_text: base?.text ?? null,
      since_review: reviewed !== undefined && !reviewed.some((before) => same(before, edit)),
    };
  });
}

/** Django's `figures_of`, held to the builder's rules. */
function figuresOf(
  amount: number,
  discount: number,
  schedule?: number[],
): ContractDraft['figures'] {
  const rules = (kindState(null) ?? builderState()).rules;
  const rows = schedule?.length
    ? schedule
    : // Like the terms the list shows: 40% at signing, then two halves.
      [0.4, 0.3, 0.3].map((share) => Math.round(amount * share));
  const first = rows[0] ?? 0;
  return {
    list_price: Math.round((amount * 100) / (100 - discount)),
    amount,
    discount,
    approval_above: rules.approval_above,
    prepayment: first,
    prepayment_percent: amount ? Math.floor((first * 100) / amount) : 100,
    min_prepayment: rules.min_prepayment,
    instalments: rows.length,
    max_instalments: rules.max_instalments,
  };
}

function draftsOf(sales: SalesState, state: ManagerState): ContractDraft[] {
  const fromLeads = sales.customers
    .filter((item) => item.lead.stage === 'draft' && !state.decided.has(item.lead.id))
    .map((item): ContractDraft => {
      const offer = sales.offers.get(item.id);
      const discount = offer?.discount ?? 15;
      const template = offer?.template ?? null;
      const kind = OFFER_TEMPLATES.find((entry) => entry.id === template) ?? STANDARD_TEMPLATE;
      return {
        id: item.lead.id,
        template: { id: template, name: kind.name },
        customer: item.id,
        name: item.name,
        created_at: item.lead.stage_since,
        summary: `${item.lead.summary} · ${String(Math.round((item.lead.amount ?? 0) / 1_000_000))} میلیون تومان`,
        seller: 'نیما رستمی',
        discount,
        meta: `${item.countries.join('، ')} · فروشنده: نیما رستمی`,
        terms: termsWithPrevious(state.reviewed.get(item.lead.id)?.terms, [
          ...(template === null ? [] : [{ key: 'template' as const, value: kind.name }]),
          { key: 'services', value: offer ? offer.features.join('، ') : 'پذیرش و ویزا' },
          { key: 'degree', value: 'ارشد' },
          { key: 'countries', value: (offer?.countries ?? item.countries).join('، ') },
          { key: 'applies', value: String(offer?.applies ?? 8) },
          { key: 'period', value: `${String(offer?.months ?? 12)} ماه` },
          {
            key: 'amount',
            value: `${String(Math.round((item.lead.amount ?? 0) / 1_000_000))} میلیون تومان`,
          },
          { key: 'instalments', value: `${String(offer?.schedule.length ?? 3)} قسط` },
          { key: 'language', value: offer?.language_score || 'IELTS 6' },
        ]),
        checks: [
          discount > 10
            ? { ok: false, text: `تخفیف ${String(discount)}٪ از سقف ۱۰٪ فروشنده بیشتر است` }
            : { ok: true, text: 'تخفیف در سقف فروشنده است' },
          { ok: true, text: 'مبلغ با جدول قیمت خدمات هم‌خوانی دارد' },
          { ok: true, text: 'مشتری پرداخت ناموفق یا بدهی باز ندارد' },
        ],
        note:
          offer?.manager_note || 'ددلاین‌ها از بهمن شروع می‌شود؛ تخفیف برای بستن همین هفته است.',
        clauses: clauseChanges(offer?.clauses ?? [], state.reviewed.get(item.lead.id)?.clauses),
        standard_clauses: (template === null ? STANDARD_CLAUSES : TURKEY_CLAUSES).length,
        resubmitted: state.reviewed.has(item.lead.id),
        figures: figuresOf(
          item.lead.amount ?? 0,
          discount,
          offer?.schedule.map((row) => row.amount),
        ),
        parties: [
          { party: 'seller', name: 'نیما رستمی', agreed_at: item.lead.stage_since },
          { party: 'consultant', name: 'کاوه احمدی', agreed_at: item.lead.stage_since },
          { party: 'manager', name: '', agreed_at: null },
          { party: 'customer', name: item.name, agreed_at: null },
        ],
      };
    });
  return fromLeads;
}

const teamOf = (range: TeamRange): TeamData => {
  const scale = range === 'quarter' ? 3 : 1;
  const now = new Date();
  const from = new Date(
    now.getFullYear(),
    now.getMonth() - (range === 'last' ? 1 : range === 'quarter' ? 2 : 0),
    1,
  );
  return {
    from: from.toISOString(),
    won: 26 * scale,
    target: 45 * scale,
    days_left: range === 'month' ? 8 : 0,
    sales: 2_400_000_000 * scale,
    sales_change: 0.18,
    conversion: 0.12,
    conversion_before: 0.09,
    first_call_minutes: 24,
    sellers: [
      {
        id: MAHDI,
        name: 'مهدی توکلی',
        won: 9,
        target: 10,
        sales: 820_000_000,
        conversion: 0.16,
        first_call_minutes: 14,
        overdue: 0,
        commission: null,
      },
      {
        id: NIMA,
        name: 'نیما رستمی',
        won: 7,
        target: 12,
        sales: 640_000_000,
        conversion: 0.15,
        first_call_minutes: 22,
        overdue: 3,
        commission: null,
      },
      {
        id: OMID,
        name: 'امید رنجبر',
        won: 5,
        target: 8,
        sales: 410_000_000,
        conversion: 0.13,
        first_call_minutes: 12,
        overdue: 1,
        commission: null,
      },
      {
        id: SARA,
        name: 'سارا جهانی',
        won: 3,
        target: 8,
        sales: 310_000_000,
        conversion: 0.08,
        first_call_minutes: 31,
        overdue: 4,
        commission: null,
      },
      {
        id: KAVEH,
        name: 'کاوه نادری',
        won: 2,
        target: 7,
        sales: 220_000_000,
        conversion: 0.06,
        first_call_minutes: 40,
        overdue: 6,
        commission: null,
      },
    ],
    alerts: [
      { kind: 'unattended', seller: 'کاوه نادری', count: 2 },
      { kind: 'draft', customer: 'نازنین کریمی', discount: 15 },
      { kind: 'no_offer', count: 6 },
    ],
    sources: [
      { source: 'consultation', leads: 41, won: 11, sales: 1_100_000_000 },
      { source: 'call_request', leads: 28, won: 6, sales: 520_000_000 },
      { source: 'referral', leads: 9, won: 3, sales: 290_000_000 },
      { source: 'campaign', leads: 96, won: 4, sales: 310_000_000 },
      { source: 'failed_purchase', leads: 64, won: 2, sales: 160_000_000 },
      { source: 'chance_estimate', leads: 38, won: 0, sales: 0 },
    ],
  };
};

const healthOf = (state: ManagerState, team: HealthTeam): HealthData => {
  const people: HealthData['people'] = [
    {
      id: KAVEH,
      name: 'کاوه نادری',
      role: 'sales',
      on_time: 0.52,
      overdue: 9,
      orphans: 3,
      snoozed: 4,
      oldest_days: 6,
    },
    {
      id: SARA,
      name: 'سارا جهانی',
      role: 'sales',
      on_time: 0.64,
      overdue: 5,
      orphans: 2,
      snoozed: 2,
      oldest_days: 3,
    },
    {
      id: 21,
      name: 'حسین رحیمی',
      role: 'supervisor',
      on_time: 0.71,
      overdue: 4,
      orphans: 2,
      snoozed: 1,
      oldest_days: 3,
    },
    {
      id: NIMA,
      name: 'نیما رستمی',
      role: 'sales',
      on_time: 0.86,
      overdue: 3,
      orphans: 2,
      snoozed: 2,
      oldest_days: 2,
    },
    {
      id: 7,
      name: 'مریم کاظمی',
      role: 'supervisor',
      on_time: 0.89,
      overdue: 2,
      orphans: 1,
      snoozed: 1,
      oldest_days: 1,
    },
    {
      id: OMID,
      name: 'امید رنجبر',
      role: 'sales',
      on_time: 0.95,
      overdue: 0,
      orphans: 1,
      snoozed: 0,
      oldest_days: null,
    },
  ];
  return {
    on_time: { value: 0.78, target: 0.9, weeks: [0.6, 0.66, 0.71, 0.78] },
    overdue: { value: 23, over_two_days: 9, weeks: [34, 30, 27, 23] },
    orphans: { value: 11, customers: 7, files: 4, weeks: [28, 22, 17, 11] },
    automatic: { value: 0.41, weeks: [0.2, 0.28, 0.35, 0.41] },
    people: people.filter(
      (person) =>
        team === 'all' ||
        (team === 'sales' ? person.role === 'sales' : person.role === 'supervisor'),
    ),
    oldest: state.oldest,
    colleagues: people.map((person) => ({
      id: person.id,
      name: person.name,
      role: person.role === 'sales' ? 'فروش' : 'سوپروایزر',
    })),
  };
};

/** Django's `QUEUE_PAGE` (api/sales/v1/manager.py). */
const QUEUE_PAGE = 20;

/** Django's `imports.COLUMNS` (api/sales/v1/imports.py), a few of each. */
const IMPORT_COLUMNS: Record<string, readonly string[]> = {
  phone: ['phone_number', 'phone', 'mobile', 'شماره', 'موبایل'],
  first: ['first_name', 'name', 'نام'],
  last: ['last_name', 'نام_خانوادگی'],
};
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
/** `09xxxxxxxxx` from what people type, like Django's `phone_of`. */
function phoneOf(value: string) {
  let digits = value.replace(/[۰-۹]/g, (c) => String(PERSIAN_DIGITS.indexOf(c))).replace(/\D/g, '');
  if (digits.startsWith('0098')) digits = digits.slice(4);
  else if (digits.startsWith('98') && digits.length === 12) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith('9')) digits = `0${digits}`;
  return /^09\d{9}$/.test(digits) ? digits : null;
}
interface ImportWork {
  line: number;
  phone: string;
  name: string;
  /** Kept out unless the manager closes its open lead (`replace`), like Django's. */
  openLead: boolean;
}
const leadImports = new Map<string, ImportWork[]>();

/**
 * A preview's rows, once (the token is used up), for the marketing panel's upload
 * (src/mocks/leadSources.ts): numbers it adds become known customers.
 */
export function takeLeadImport(token: string): ImportWork[] | null {
  const work = leadImports.get(token);
  if (!work) return null;
  leadImports.delete(token);
  const added = work.filter((item) => !item.openLead);
  for (const item of added) KNOWN_PHONES.set(item.phone, true);
  return added;
}
/** Contracts the manager moved to another seller in this run (S59). */
const movedLeads = new Set<number>();
/** Numbers the fake Django already knows, and whether each has an open lead. */
const knownPhones = (): Map<string, boolean> =>
  new Map([
    ['09120000001', false],
    ['09120000002', true],
  ]);
let KNOWN_PHONES = knownPhones();

export function previewLeadImport(name: string, size: number, text: string): LeadImportPreview {
  const [head = '', ...lines] = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const header = head.split(',').map((cell) => cell.trim().toLowerCase().replace(/\s+/g, '_'));
  const at = (key: string) => header.findIndex((cell) => IMPORT_COLUMNS[key]?.includes(cell));
  const [phoneAt, firstAt, lastAt] = [at('phone'), at('first'), at('last')];
  const seen = new Set<string>();
  const rows: LeadImportPreview['rows'] = [];
  const work: ImportWork[] = [];
  lines.forEach((line, index) => {
    const cells = line.split(',').map((cell) => cell.trim());
    if (!cells.some(Boolean)) return;
    const typed = cells[phoneAt] ?? '';
    const phone = phoneOf(typed);
    const person = [cells[firstAt], cells[lastAt]].filter(Boolean).join(' ');
    const known = phone !== null && KNOWN_PHONES.has(phone);
    const problem: LeadImportProblem | null =
      phoneAt < 0
        ? 'missing_column'
        : phone === null
          ? 'bad_phone'
          : seen.has(phone)
            ? 'duplicate'
            : KNOWN_PHONES.get(phone)
              ? 'open_lead'
              : null;
    if (phone) seen.add(phone);
    const change: LeadImportChange = problem ? 'skip' : known ? 'existing' : 'new';
    rows.push({
      line: index + 2,
      phone: phone ?? typed,
      name: person,
      customer: known ? 500 + index : null,
      change,
      problem,
      open_leads:
        problem === 'open_lead'
          ? [
              {
                id: 700 + index,
                stage: 'new',
                seller: 'نادیا فراهانی',
                created: '2024-11-23T09:00:00Z',
                days: 740,
                called: false,
              },
            ]
          : [],
    });
    if ((!problem || problem === 'open_lead') && phone)
      work.push({ line: index + 2, phone, name: person, openLead: problem === 'open_lead' });
  });
  const count = (change: LeadImportChange) => rows.filter((row) => row.change === change).length;
  const token = `lead-import-${String(leadImports.size + 1)}`;
  leadImports.set(token, work);
  return {
    token,
    file: { name, size, rows: rows.length },
    counts: { new: count('new'), existing: count('existing'), skip: count('skip') },
    rows,
  };
}

export const managerHandlers = [
  http.get(`${BASE}/assign/`, ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const queue = data.manager.queue.filter((lead) => !data.manager.assigned.has(lead.lead));
    const body: AssignData = {
      settings: data.manager.settings,
      sellers: sellers(data.manager),
      queue: pageOf(request, queue, QUEUE_PAGE),
      oldest_at: queue.map((lead) => lead.created_at).sort()[0] ?? null,
      history: [],
      routing: {
        rules: data.manager.routingRules,
        lead: [{ value: 'document_upload', label: 'مدرک برای ارزیابی' }],
        consultation: [{ value: '1', label: 'مشاوره‌ی اپلای ایتالیا' }],
      },
    };
    return HttpResponse.json(body);
  }),

  http.put(`${BASE}/assign/settings/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    data.manager.settings = (await request.json()) as AssignSettings;
    return HttpResponse.json(data.manager.settings);
  }),

  http.put(`${BASE}/assign/rules/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const { kind, match, seller } = (await request.json()) as {
      kind: 'lead' | 'consultation';
      match: string;
      seller: number | null;
    };
    const rules = data.manager.routingRules.filter(
      (rule) => rule.kind !== kind || rule.match !== match,
    );
    if (seller !== null) rules.push({ kind, match, seller });
    data.manager.routingRules = rules;
    return new HttpResponse(null, { status: 204 });
  }),

  http.put(`${BASE}/assign/hidden/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const { sellers: ids } = (await request.json()) as { sellers: number[] };
    data.manager.hidden = new Set(ids);
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(`${BASE}/assign/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const { assignments } = (await request.json()) as {
      assignments: { lead: number; seller: number }[];
    };
    let assigned = 0;
    for (const item of assignments) {
      if (
        data.manager.queue.some((lead) => lead.lead === item.lead) &&
        !data.manager.assigned.has(item.lead)
      ) {
        data.manager.assigned.set(item.lead, item.seller);
        assigned++;
      }
    }
    return HttpResponse.json({ assigned });
  }),

  http.get(`${BASE}/leads/import/sample/`, () => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    return new HttpResponse(
      'phone_number,first_name,last_name,email,note\n09121234567,سارا,احمدی,sara@example.com,وبینار کانادا\n',
      {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': 'attachment; filename="leads-sample.csv"',
        },
      },
    );
  }),

  http.post(`${BASE}/leads/import/preview/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const file = (await request.formData()).get('file');
    if (!(file instanceof File)) return HttpResponse.json({ file: ['required'] }, { status: 400 });
    return HttpResponse.json(previewLeadImport(file.name, file.size, await file.text()));
  }),

  http.post(`${BASE}/leads/import/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const { token, seller, source, replace = [] } = (await request.json()) as LeadImportOptions;
    if (!uploadSource(source)) return HttpResponse.json({ source: ['invalid'] }, { status: 400 });
    const work = leadImports.get(token);
    if (!work) return HttpResponse.json({ token: ['expired'] }, { status: 400 });
    leadImports.delete(token);
    let created = 0;
    let customers = 0;
    let replaced = 0;
    for (const item of work) {
      if (item.openLead) {
        if (!replace.includes(item.line)) continue;
        replaced++;
      }
      const known = KNOWN_PHONES.has(item.phone);
      if (!known) customers++;
      KNOWN_PHONES.set(item.phone, true);
      created++;
      // Leads for nobody wait in the queue, like Django's.
      if (seller === null)
        data.manager.queue.push({
          lead: 950 + data.manager.queue.length,
          customer: 600 + data.manager.queue.length,
          name: item.name || item.phone,
          degree: null,
          countries: [],
          cause: 'فرم سایت یا وبینار',
          score: 18,
          created_at: new Date().toISOString(),
          suggested: null,
        });
    }
    return HttpResponse.json({ created, new_customers: customers, replaced });
  }),

  http.get(`${BASE}/contract/`, ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const state = kindState(kindOf(request));
    if (!state) return notFound();
    return HttpResponse.json(builderBody(state));
  }),

  http.post(`${BASE}/contract/templates/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const body = (await request.json()) as {
      name: string;
      description: string;
      copy: boolean;
      copy_from: number | null;
    };
    if (!body.name.trim()) return HttpResponse.json({ name: ['required'] }, { status: 400 });
    kindState(null);
    kindState(1);
    const all = others ?? new Map<number, ContractBuilder>();
    const id = Math.max(0, ...all.keys()) + 1;
    const source = body.copy ? kindState(body.copy_from) : null;
    if (body.copy && !source) return notFound();
    const fresh = builderState();
    all.set(id, {
      ...(source ?? {
        ...fresh,
        prices: fresh.prices.map((row) => ({ ...row, price: null, is_active: false })),
        variables: [],
      }),
      clauses: (source?.clauses ?? [])
        .filter((clause) => clause.is_active)
        .map((clause, index) => ({ ...clause, id: id * 1000 + index })),
      template: {
        id,
        name: body.name.trim(),
        description: body.description.trim(),
        is_active: true,
      },
      versions: [],
    });
    others = all;
    return HttpResponse.json({ id }, { status: 201 });
  }),

  http.patch(`${BASE}/contract/templates/:id/`, async ({ params, request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const state = kindState(Number(params.id));
    if (!state) return notFound();
    const body = (await request.json()) as Partial<ContractTemplate>;
    state.template = { ...state.template, ...body, id: state.template.id };
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(`${BASE}/contract/clauses/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const state = kindState(kindOf(request));
    if (!state) return notFound();
    const body = (await request.json()) as {
      kind?: ClauseKind;
      title?: string;
      text?: string;
      locked?: boolean;
    };
    // Django's `check_clause` (S69): an article needs a title, a clause or note a text.
    const kind = body.kind ?? 'article';
    const title = kind === 'article' ? (body.title ?? '').trim() : '';
    const text = (body.text ?? '').trim();
    if (kind === 'article' ? !title : !text)
      return HttpResponse.json(
        kind === 'article' ? { title: ['required'] } : { text: ['required'] },
        { status: 400 },
      );
    const before = state.clauses.filter((clause) => clause.is_active);
    const id = Math.max(0, ...state.clauses.map((clause) => clause.id)) + 1;
    state.clauses = [
      ...before,
      {
        id,
        kind,
        title,
        text,
        locked: body.locked ?? false,
        is_active: true,
        updated_at: new Date().toISOString(),
      },
      ...state.clauses.filter((clause) => !clause.is_active),
    ];
    keepVersion(state, before, `${labelOf({ kind, title, text })} اضافه شد`);
    return HttpResponse.json({ id }, { status: 201 });
  }),

  http.put(`${BASE}/contract/clauses/order/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const state = kindState(kindOf(request));
    if (!state) return notFound();
    const { ids } = (await request.json()) as { ids: number[] };
    const before = state.clauses.filter((clause) => clause.is_active);
    if (ids.length !== before.length || before.some((clause) => !ids.includes(clause.id)))
      return HttpResponse.json({ ids: ['invalid'] }, { status: 400 });
    state.clauses = [
      ...ids.flatMap((id) => before.filter((clause) => clause.id === id)),
      ...state.clauses.filter((clause) => !clause.is_active),
    ];
    keepVersion(state, before, 'ترتیب بندها عوض شد');
    return new HttpResponse(null, { status: 204 });
  }),

  http.patch(`${BASE}/contract/clauses/:id/`, async ({ params, request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    kindState(null);
    kindState(1);
    const state = [builder, ...(others ?? new Map<number, ContractBuilder>()).values()].find(
      (item) => item?.clauses.some((entry) => entry.id === Number(params.id)),
    );
    const clause = state?.clauses.find((item) => item.id === Number(params.id));
    if (!state || !clause) return notFound();
    const body = (await request.json()) as Partial<ContractBuilder['clauses'][number]>;
    const kind = body.kind ?? clause.kind;
    if (body.kind !== undefined || body.title !== undefined || body.text !== undefined) {
      const title = (body.title ?? clause.title).trim();
      const text = (body.text ?? clause.text).trim();
      if (kind === 'article' ? !title : !text)
        return HttpResponse.json({ title: ['required'] }, { status: 400 });
      body.title = kind === 'article' ? title : '';
    }
    const before = state.clauses.filter((item) => item.is_active).map((item) => ({ ...item }));
    Object.assign(clause, body, { updated_at: new Date().toISOString() });
    // Taken out: after the active ones; back: at the end of the contract.
    state.clauses = [
      ...state.clauses.filter((item) => item.is_active && item !== clause),
      ...(clause.is_active ? [clause] : []),
      ...state.clauses.filter((item) => !item.is_active),
    ];
    if (body.is_active === undefined) {
      const index = before.findIndex((item) => item.id === clause.id);
      const active = state.clauses.filter((item) => item.is_active && item !== clause);
      active.splice(index, 0, clause);
      state.clauses = [...active, ...state.clauses.filter((item) => !item.is_active)];
    }
    const name = labelOf(clause);
    const note =
      body.is_active === false
        ? `${name} برداشته شد`
        : body.is_active
          ? `${name} برگشت`
          : `${name} تغییر کرد`;
    keepVersion(state, before, note);
    return new HttpResponse(null, { status: 204 });
  }),

  // Django's `VariablesView` (S69): the kind of contract's blanks, all at once.
  http.put(`${BASE}/contract/variables/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const state = kindState(kindOf(request));
    if (!state) return notFound();
    const { variables } = (await request.json()) as { variables: ContractBuilder['variables'] };
    const rows = variables.map((row) => ({
      name: row.name.split(/\s+/).filter(Boolean).join(' '),
      default: row.default.trim(),
    }));
    const names = rows.map((row) => row.name);
    if (
      names.some(
        (name) => !name || /[{}]/.test(name) || BUILTIN_VARIABLES.some((row) => row.name === name),
      ) ||
      new Set(names).size !== names.length
    )
      return HttpResponse.json({ variables: ['invalid'] }, { status: 400 });
    state.variables = rows;
    return new HttpResponse(null, { status: 204 });
  }),

  http.put(`${BASE}/contract/prices/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const state = kindState(kindOf(request));
    if (!state) return notFound();
    const { prices } = (await request.json()) as { prices: ContractBuilder['prices'] };
    state.prices = state.prices.map((row) => {
      const next = prices.find((item) => item.feature === row.feature);
      return next ? { ...next, is_active: next.is_active && !!next.price } : row;
    });
    return new HttpResponse(null, { status: 204 });
  }),

  // Django's `ServicesView` (SVC7): the kind's services, replaced as a whole, and its one price.
  http.put(`${BASE}/contract/services/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const state = kindState(kindOf(request));
    if (!state?.services) return notFound();
    const { price, rows } = (await request.json()) as {
      price: number | null;
      rows: { key: string; mode: 'fixed' | 'optional' }[];
    };
    const catalog = state.services.catalog;
    const keys = rows.map((row) => row.key);
    if (
      new Set(keys).size !== keys.length ||
      keys.some((key) => !catalog.some((kind) => kind.key === key))
    )
      return HttpResponse.json({ rows: ['invalid'] }, { status: 400 });
    if (rows.length && (price === null || keys.every((key) => key === 'writing')))
      return HttpResponse.json({ price: ['required'] }, { status: 400 });
    state.services = {
      catalog,
      price: rows.length ? price : null,
      rows: rows.map((row) => ({
        ...row,
        name: catalog.find((kind) => kind.key === row.key)?.name ?? row.key,
      })),
    };
    return new HttpResponse(null, { status: 204 });
  }),

  http.put(`${BASE}/contract/rules/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const state = kindState(kindOf(request));
    if (!state) return notFound();
    const rules = (await request.json()) as ContractBuilder['rules'];
    state.rules = {
      ...rules,
      discounts: [...new Set([0, ...rules.discounts])].sort((a, b) => a - b),
      durations: [...new Set(rules.durations)].sort((a, b) => a - b),
      // Every degree is no limit (S73).
      degrees: rules.degrees.length === state.limits.degrees.length ? [] : rules.degrees,
    };
    return new HttpResponse(null, { status: 204 });
  }),

  // Django's `ContractOverviewView` (S74): every contract's card on the manager's list.
  http.get(`${BASE}/contract/overview/`, () => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    kindState(null);
    kindState(1);
    const all = [builder, ...(others ?? new Map<number, ContractBuilder>()).values()].filter(
      (item): item is ContractBuilder => item !== null,
    );
    return HttpResponse.json({
      contracts: all.map((state) => ({
        id: state.template.id,
        name: state.template.name,
        description: state.template.description,
        is_active: state.template.is_active,
        clauses: state.clauses.filter((clause) => clause.is_active).length,
        currency: state.rules.currency,
        features: state.prices.map((row) => ({
          key: row.feature,
          price: row.is_active ? row.price : null,
        })),
        countries: state.rules.countries
          .map((id) => state.limits.countries.find((row) => row.id === id)?.name ?? '')
          .filter(Boolean),
        degrees: state.rules.degrees,
        min_amount: state.rules.min_amount,
        max_amount: state.rules.max_amount,
        articles: state.clauses.filter((clause) => clause.is_active && clause.kind === 'article')
          .length,
        version: state.versions.length + 1,
        updated_at: ago(2 * 24 * HOUR),
        open_offers: 0,
      })),
    });
  }),

  http.get(`${BASE}/approvals/`, () => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    return HttpResponse.json({ drafts: draftsOf(data.sales, data.manager) });
  }),

  // Django's `ApprovalDocumentView` (S68): the offer's whole contract before approval.
  http.get(`${BASE}/approvals/:id/document/`, ({ params }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const item = data.sales.customers.find((entry) => entry.lead.id === Number(params.id));
    if (!item) return notFound();
    const offer = data.sales.offers.get(item.id);
    const template = offer?.template ?? null;
    const standard = template === null ? STANDARD_CLAUSES : TURKEY_CLAUSES;
    const edits = offer?.clauses ?? [];
    const amount = item.lead.amount ?? 0;
    const schedule = offer?.schedule ?? [
      { amount: Math.round(amount * 0.4), when: 'signing' as const, date: null },
      { amount: amount - Math.round(amount * 0.4), when: 'admission' as const, date: null },
    ];
    const start = offer?.start ?? new Date().toISOString().slice(0, 10);
    const months = offer?.months ?? 12;
    const end = new Date(start);
    end.setMonth(end.getMonth() + months);
    const body: ContractDocument = {
      number: null,
      file_id: null,
      approved_at: null,
      draft: true,
      template:
        template === null ? '' : (OFFER_TEMPLATES.find((kind) => kind.id === template)?.name ?? ''),
      customer: { name: item.name, national_code: null, phone: item.phone, email: '' },
      seller: 'نیما رستمی',
      features: offer?.features ?? ['admission', 'visa'],
      degrees: [offer?.degree ?? 2],
      countries: offer?.countries ?? item.countries,
      applies: offer?.applies ?? 8,
      start_date: start,
      end_date: end.toISOString().slice(0, 10),
      months,
      language_score: offer?.language_score ?? '',
      language_deadline: offer?.language_deadline || null,
      amount,
      installments: schedule.map((row, index) => ({
        id: index,
        number: index,
        amount: row.amount,
        due_date: row.when === 'date' ? row.date : null,
        condition: row.when === 'signing' || row.when === 'date' ? null : 'بعد از پذیرش',
      })),
      clauses: finalText(standard, edits, valuesOf(item.name, amount, offer?.variables)),
      agreement: null,
    };
    return HttpResponse.json(body);
  }),

  http.post(`${BASE}/approvals/:id/`, async ({ params, request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const item = data.sales.customers.find((entry) => entry.lead.id === Number(params.id));
    if (item?.lead.stage !== 'draft') return notFound();
    const { action, comment } = (await request.json()) as { action: string; comment: string };
    if (action !== 'approve' && !comment.trim())
      return HttpResponse.json({ comment: ['required'] }, { status: 400 });
    if (action === 'return') {
      const draft = draftsOf(data.sales, data.manager).find((entry) => entry.id === item.lead.id);
      data.manager.reviewed.set(item.lead.id, {
        terms: Object.fromEntries((draft?.terms ?? []).map((term) => [term.key, term.value])),
        clauses: data.sales.offers.get(item.id)?.clauses ?? [],
      });
    }
    // A returned offer comes back to this list when the seller sends it again.
    if (action !== 'return') data.manager.decided.add(item.lead.id);
    // The customer page's contract card (S71): returned, or no open offer any more.
    const status = data.sales.offerStates.get(item.id);
    if (action === 'return') {
      const at = new Date().toISOString();
      data.sales.returnComments.set(item.id, comment);
      if (status)
        data.sales.offerStates.set(item.id, {
          ...status,
          state: 'returned',
          reviewed_at: at,
          reviewer: 'رضا امیری',
        });
    } else {
      data.sales.offerStates.delete(item.id);
      data.sales.returnComments.delete(item.id);
    }
    item.lead.manager = false;
    item.lead.stage_since = new Date().toISOString();
    if (action === 'approve') {
      item.lead.stage = 'won';
      const schedule = data.sales.offers.get(item.id)?.schedule;
      openHandoff(item.id, item.name, item.lead.amount ?? 0, item.countries, schedule);
    } else if (action === 'return') item.lead.stage = 'offer';
    else {
      item.lead.stage = 'lost';
      item.lead.lost_reason = 'later';
    }
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${BASE}/team/`, ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const range = (new URL(request.url).searchParams.get('range') ?? 'month') as TeamRange;
    const team = teamOf(range);
    return HttpResponse.json({
      ...team,
      sellers: team.sellers.map((seller) => ({
        ...seller,
        commission: commissionOf(seller.id, seller.won, seller.sales),
      })),
    });
  }),

  http.get(`${BASE}/commission/`, () => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    return HttpResponse.json({
      rules: commissionRules,
      sellers: [...SELLER_NAMES].map(([id, name]) => ({ id, name })),
      currencies: CURRENCIES,
    });
  }),

  http.post(`${BASE}/commission/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const body = (await request.json()) as CommissionRuleInput;
    const error = ruleError(body);
    if (error) return HttpResponse.json(error, { status: 400 });
    const rule: CommissionRule = {
      id: nextRule++,
      ...body,
      seller_name: body.seller === null ? null : (SELLER_NAMES.get(body.seller) ?? null),
      since: new Date().toISOString().slice(0, 10),
    };
    commissionRules.push(rule);
    return HttpResponse.json(rule, { status: 201 });
  }),

  http.put(`${BASE}/commission/:id/`, async ({ params, request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const index = commissionRules.findIndex((rule) => rule.id === Number(params.id));
    if (index < 0) return notFound();
    const body = (await request.json()) as CommissionRuleInput;
    const error = ruleError(body, Number(params.id));
    if (error) return HttpResponse.json(error, { status: 400 });
    const rule: CommissionRule = {
      ...(commissionRules[index] as CommissionRule),
      ...body,
      seller_name: body.seller === null ? null : (SELLER_NAMES.get(body.seller) ?? null),
    };
    commissionRules[index] = rule;
    return HttpResponse.json(rule);
  }),

  http.delete(`${BASE}/commission/:id/`, ({ params }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    if (!commissionRules.some((rule) => rule.id === Number(params.id))) return notFound();
    commissionRules = commissionRules.filter((rule) => rule.id !== Number(params.id));
    return new HttpResponse(null, { status: 204 });
  }),

  // S75: one seller's month as their own month page shows it, without the password.
  http.get(`${BASE}/team/seller/`, ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const params = new URL(request.url).searchParams;
    const seller = Number(params.get('seller'));
    if (!teamOf('month').sellers.some((row) => row.id === seller))
      return HttpResponse.json({ seller: ['Choose an active seller.'] }, { status: 400 });
    const month = monthOf(data.sales, params.get('month') ?? undefined);
    // The other sellers' months: the same shape, fewer wins.
    return HttpResponse.json(
      seller === teamOf('month').sellers[0]?.id
        ? { ...month, contracts: month.contracts.filter((row) => !movedLeads.has(row.lead)) }
        : { ...month, won: 1, contracts: [] },
    );
  }),

  // S59: a seller's contracts in the range, and moving one (with a reason) to another seller.
  http.get(`${BASE}/team/contracts/`, ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const seller = Number(new URL(request.url).searchParams.get('seller'));
    if (!seller) return HttpResponse.json({ seller: ['Choose a seller.'] }, { status: 400 });
    const rows =
      seller === teamOf('month').sellers[0]?.id
        ? [
            {
              lead: 9001,
              customer: 122,
              name: 'سارا حیدری',
              title: 'پذیرش + ویزا · کانادا',
              amount: 120_000_000,
              amount_text: null,
              won_at: new Date().toISOString(),
              seller: teamOf('month').sellers[0]?.name ?? '',
              seller_id: seller,
              status: 'فعال',
            },
          ].filter((row) => !movedLeads.has(row.lead))
        : [];
    return HttpResponse.json(rows);
  }),
  // Round 3, phase 5: every customer's contract with its status (read only).
  http.get(`${BASE}/contracts/`, ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const search = new URL(request.url).searchParams;
    const status = search.get('status');
    if (status && !/^[1-7]$/.test(status))
      return HttpResponse.json({ status: ['Choose a status.'] }, { status: 400 });
    const seller = search.get('seller');
    const q = (search.get('q') ?? '').trim().replace(/^#/, '');
    const rows = REGISTER_ROWS.filter(
      (row) =>
        (!seller ||
          (seller === 'none' ? row.seller === null : row.seller?.id === Number(seller))) &&
        (!q || row.customer.name.includes(q) || String(row.id) === q),
    );
    const counts = Object.fromEntries(
      ['1', '2', '3', '4', '5', '6', '7'].map((code) => [
        code,
        rows.filter((row) => String(row.status.code) === code).length,
      ]),
    );
    const shown = status ? rows.filter((row) => String(row.status.code) === status) : rows;
    const page = Math.max(1, Number(search.get('page')) || 1);
    return HttpResponse.json({
      counts,
      total: rows.length,
      sellers: REGISTER_SELLERS,
      count: shown.length,
      page_size: REGISTER_PAGE,
      results: shown.slice((page - 1) * REGISTER_PAGE, page * REGISTER_PAGE),
    } satisfies ContractRegister);
  }),
  http.post(`${BASE}/contracts/:lead/credit/`, async ({ params, request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const body = (await request.json()) as { seller?: number; reason?: string };
    if (!body.seller || !body.reason?.trim())
      return HttpResponse.json({ reason: ['Say why.'] }, { status: 400 });
    movedLeads.add(Number(params.lead));
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${BASE}/estimate-funnel/`, () => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const funnel: FunnelData = {
      start: '2026-10-23',
      end: '2026-11-22',
      steps: { started: 200, finished: 120, wanted_call: 90, called: 81, contract: 9 },
      first_call_minutes: 14,
      by_goal: [
        { goal: 'study', started: 100, finished: 95, wanted_call: 70, called: 64, contract: 8 },
        { goal: 'work', started: 15, finished: 15, wanted_call: 12, called: 10, contract: 0 },
        { goal: 'both', started: 10, finished: 10, wanted_call: 8, called: 7, contract: 1 },
        { goal: 'unknown', started: 75, finished: 0, wanted_call: 0, called: 0, contract: 0 },
      ],
    };
    return HttpResponse.json(funnel);
  }),

  // S48: the team's board columns.
  http.get(`${BASE}/stages/`, () => {
    const data = managerOrError();
    return data instanceof Response ? data : HttpResponse.json(stagesOf(data.sales));
  }),

  http.put(`${BASE}/stages/`, async ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const body = (await request.json()) as Parameters<typeof saveStages>[1];
    const error = saveStages(data.sales, body);
    return error
      ? HttpResponse.json({ stages: [error] }, { status: 400 })
      : HttpResponse.json(stagesOf(data.sales));
  }),

  http.get(`${BASE}/follow-ups/`, ({ request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const team = (new URL(request.url).searchParams.get('team') ?? 'all') as HealthTeam;
    return HttpResponse.json(healthOf(data.manager, team));
  }),

  http.post('/api/staff/v1/tasks/:id/remind/', ({ params }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    data.manager.reminded.add(Number(params.id));
    return new HttpResponse(null, { status: 204 });
  }),

  http.post('/api/staff/v1/tasks/:id/reassign/', async ({ params, request }) => {
    const data = managerOrError();
    if (data instanceof Response) return data;
    const task = data.manager.oldest.find((item) => item.task === Number(params.id));
    if (!task) return notFound();
    const { assignee } = (await request.json()) as { assignee: number };
    const person = healthOf(data.manager, 'all').colleagues.find((item) => item.id === assignee);
    if (!person) return HttpResponse.json({ assignee: ['invalid'] }, { status: 400 });
    task.owner = { id: person.id, name: person.name };
    task.days = 0;
    return new HttpResponse(null, { status: 204 });
  }),
];

export function resetManagerMocks() {
  movedLeads.clear();
  manager = null;
  builder = null;
  others = null;
  commissionRules = freshRules();
  nextRule = 10;
  KNOWN_PHONES = knownPhones();
  leadImports.clear();
}
