import { http, HttpResponse } from 'msw';
import type {
  ApplyFile,
  NewSale,
  ClauseEdit,
  ContractFeature,
  Offer,
  OfferData,
  Product,
  SaleQuote,
} from '@/features/sales/api';
import { recordVersion } from './agreement';
export { finalText, valuesOf } from './contractText';
import { notFound } from './session';
import { ERFAN, failed, stateOrError, type SalesState } from './sales';
import { addPayment, staffData } from './staff';

/**
 * Fake planned customer endpoints (docs/backend-changes.md S24–S33): the application file, product
 * sale, invoice SMS and offer. Payments, purchases and details come from Django's existing staff
 * API (src/mocks/staff.ts); a sale made here is written there, so the payments tab shows it.
 */

const BASE = '/api/sales/v1';
const DAY = 86_400_000;
const inDays = (days: number, hour: number) => {
  const date = new Date(Date.now() + days * DAY);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

/** finance.Wallet ids a card transfer can go to. */
const WALLETS = [1, 2];
/** The sellable accounts, masked as Django sends them with the products (`finance.accounts.masked`). */
const ACCOUNTS = [
  { id: 1, title: 'ملت، حساب اصلی', bank: 'ملت', tail: '4421' },
  { id: 2, title: 'سامان، فروش', bank: 'سامان', tail: '9012' },
];
/** The account the last card-transfer sale went to (tests read it). */
let lastSaleWallet: number | null = null;
export const saleWallet = () => lastSaleWallet;

const paymentExists = (id: unknown) =>
  staffData().payments.some((row) => row.data.id === Number(id));

const PRODUCTS: Product[] = [
  {
    id: 1,
    category: 'consultation',
    title: 'مشاوره‌ی اپلای ارشد · ۳۰ دقیقه',
    detail: 'آنلاین یا حضوری',
    price: 1_500_000,
    slots: [],
  },
  {
    id: 2,
    category: 'consultation',
    title: 'مشاوره‌ی اپلای دکتری · ۴۵ دقیقه',
    detail: 'آنلاین یا حضوری',
    price: 2_200_000,
    slots: [],
  },
  {
    id: 3,
    category: 'consultation',
    title: 'مشاوره‌ی ویزای تحصیلی',
    detail: 'حضوری',
    price: 1_800_000,
    slots: [],
  },
  {
    id: 4,
    category: 'writing',
    title: 'نگارش انگیزه‌نامه (ارشد)',
    detail: 'تحویل ۷ روز کاری',
    price: 6_000_000,
    slots: [],
  },
  {
    id: 5,
    category: 'writing',
    title: 'نگارش رزومه',
    detail: 'تحویل ۵ روز کاری',
    price: 3_500_000,
    slots: [],
  },
  {
    id: 6,
    category: 'writing',
    title: 'نگارش توصیه‌نامه',
    detail: 'هر توصیه‌نامه',
    price: 2_000_000,
    slots: [],
  },
  {
    id: 7,
    category: 'package',
    title: 'بسته‌ی نمونه انگیزه‌نامه‌های ارشد',
    detail: 'دانلودی',
    price: 1_500_000,
    slots: [],
  },
  {
    id: 8,
    category: 'package',
    title: 'بسته‌ی جامع اپلای هلند',
    detail: 'ویدیو + فایل',
    price: 2_900_000,
    slots: [],
  },
  {
    id: 9,
    category: 'event',
    title: 'وبینار «اپلای کانادا ۲۰۲۷»',
    detail: 'پنجشنبه ۸ آبان',
    price: 450_000,
    slots: [],
  },
  {
    id: 10,
    category: 'event',
    title: 'رویداد «تحصیل رایگان ترکیه»',
    detail: 'حضوری · ۱۵ آبان',
    price: 0,
    slots: [],
  },
];

/** Consultations get free times relative to today, so the list never shows the past. */
const products = (): Product[] =>
  PRODUCTS.map((product) =>
    product.category === 'consultation'
      ? {
          ...product,
          slots: [
            { id: product.id * 10 + 1, starts_at: inDays(1, 11), consultant: 'حسین رحیمی' },
            { id: product.id * 10 + 2, starts_at: inDays(1, 15), consultant: 'حسین رحیمی' },
            { id: product.id * 10 + 3, starts_at: inDays(2, 10), consultant: 'الهام رضوی' },
          ],
        }
      : product,
  );

/** Discount codes: 10% off, or one the customer already used. */
const CODES: Record<string, number | 'used_by_user'> = { SCORIZE10: 10, USED: 'used_by_user' };

function quoteOf(items: number[], code?: string): SaleQuote {
  const subtotal = PRODUCTS.filter((product) => items.includes(product.id)).reduce(
    (sum, product) => sum + product.price,
    0,
  );
  const rule = code ? CODES[code.toUpperCase()] : undefined;
  if (code && rule === undefined)
    return { subtotal, discount: 0, total: subtotal, discount_error: 'invalid' };
  if (rule === 'used_by_user')
    return { subtotal, discount: 0, total: subtotal, discount_error: 'used_by_user' };
  const discount = rule ? Math.round((subtotal * rule) / 100) : 0;
  return { subtotal, discount, total: subtotal - discount, discount_error: null };
}

const ERFAN_FILE: ApplyFile = {
  status: 'در حال اپلای',
  applies: { used: 4, total: 6 },
  admissions: 1,
  emails: { sent: 85, total: 120 },
  contract: {
    active: true,
    features: ['admission', 'writing'],
    start: '2026-11-22',
    end: '2027-11-22',
    degree: 2,
    countries: ['هلند', 'آلمان'],
    supervisors: ['مریم کاظمی'],
    consultant: 'حسین رحیمی',
    file_url: '#',
  },
  applications: [
    {
      id: 1,
      university: 'University of Twente',
      program: 'MSc Computer Science',
      fee_paid: true,
      status: 'accepted',
    },
    {
      id: 2,
      university: 'TU Delft',
      program: 'MSc Computer Science',
      fee_paid: true,
      status: 'submitted',
    },
    {
      id: 3,
      university: 'RWTH Aachen',
      program: 'MSc Data Science',
      fee_paid: false,
      status: 'ready',
    },
    {
      id: 4,
      university: 'University of Amsterdam',
      program: 'MSc AI',
      fee_paid: true,
      status: 'rejected',
    },
  ],
};

/** Django's standard contract (`ContractClause`, S51), as the admin keeps it. */
export const STANDARD_CLAUSES: OfferData['options']['clauses'] = [
  {
    id: 1,
    kind: 'article',
    title: 'موضوع قرارداد',
    text: 'اسکورایز در انتخاب دانشگاه، آماده‌سازی مدارک و ثبت درخواست پذیرش، مشاوره و همراهی می‌کند.',
    // A fixed clause (S64): the seller can't change it.
    locked: true,
  },
  {
    id: 2,
    kind: 'article',
    title: 'تعهدات متقاضی',
    text: 'متقاضی مدارک خواسته‌شده را تا ۷ روز پس از درخواست کارشناس ارائه می‌کند.',
    locked: false,
  },
  {
    id: 3,
    kind: 'article',
    title: 'فسخ قرارداد',
    text: 'تا ۷ روز پس از امضا، با فسخ قرارداد کل مبلغ پرداختی بازگردانده می‌شود.',
    locked: false,
  },
  // S69: an article of untitled clauses (۴-۱، ۴-۲) and a note, one naming a variable.
  { id: 4, kind: 'article', title: 'تعهدات مؤسسه', text: '', locked: false },
  {
    id: 5,
    kind: 'clause',
    title: '',
    text: 'مؤسسه {{تعداد سرچ}} دانشگاه را برای {{نام مشتری}} سرچ می‌کند.',
    locked: false,
  },
  {
    id: 6,
    kind: 'clause',
    title: '',
    text: 'مؤسسه رزومه و انگیزه‌نامه را با همکاری متقاضی تهیه می‌کند.',
    locked: false,
  },
  { id: 7, kind: 'note', title: '', text: 'مسئولیت صحت مدارک با متقاضی است.', locked: true },
];

/** The standard contract's blanks (S69, Django's `ContractVariable`). */
export const STANDARD_VARIABLES: OfferData['options']['variables'] = [
  { name: 'تعداد سرچ', default: '10' },
];

/** Django's `BUILTINS`: what the system fills, with the builder preview's samples. */
export const BUILTIN_VARIABLES: OfferData['options']['builtins'] = [
  { name: 'نام مشتری', sample: 'سارا محمدی' },
  { name: 'تلفن مشتری', sample: '09120000000' },
  { name: 'ایمیل مشتری', sample: 'sara@example.com' },
  { name: 'مبلغ قرارداد', sample: '120,000,000 تومان' },
  { name: 'کشورها', sample: 'آلمان' },
  { name: 'مقطع', sample: 'کارشناسی ارشد' },
  { name: 'تعداد اپلای', sample: '6' },
  { name: 'مدت قرارداد', sample: '12 ماه' },
  { name: 'تاریخ شروع', sample: '1405/09/01' },
];

/** A template's text (S68): free apply to Turkey, one fixed clause. */
export const TURKEY_CLAUSES: OfferData['options']['clauses'] = [
  {
    id: 101,
    kind: 'article',
    title: 'تعهدنامه‌ی اپلای رایگان',
    text: 'متقاضی پس از پذیرش، ثبت‌نام را از طریق اسکورایز انجام می‌دهد و مستقیم ثبت‌نام نمی‌کند.',
    locked: true,
  },
];

/** Django's `clean_edits`: an "edit" that leaves a clause of its contract as it is drops out. */
function cleanClauses(
  rows: ClauseEdit[],
  standard: OfferData['options']['clauses'] = STANDARD_CLAUSES,
): ClauseEdit[] | null {
  const kept: ClauseEdit[] = [];
  for (let row of rows) {
    if (row.clause === null) {
      if (row.removed) continue;
      // S69: an article needs a title; every clause added a text.
      if ((row.kind === 'article' && !row.title.trim()) || !row.text.trim()) return null;
      if (row.after !== null && !standard.some((clause) => clause.id === row.after)) return null;
      kept.push({ ...row, title: row.kind === 'article' ? row.title.trim() : '' });
      continue;
    }
    const base = standard.find((clause) => clause.id === row.clause);
    if (!base || kept.some((edit) => edit.clause === row.clause)) return null;
    row = { ...row, kind: base.kind, after: null };
    const changed =
      row.removed ||
      (base.kind === 'article' ? row.title.trim() || base.title : '') !== base.title ||
      row.text.trim() !== base.text;
    if (base.locked && changed) return null;
    if (row.removed) {
      kept.push({ ...row, title: base.title, text: base.text });
      continue;
    }
    if (!row.text.trim() && base.text) return null;
    const title = base.kind === 'article' ? row.title.trim() || base.title : '';
    if (title !== base.title || row.text.trim() !== base.text)
      kept.push({ ...row, title, text: row.text.trim() });
  }
  return kept;
}

/** SVC7: a kind that lists its services, with one price for the whole contract. */
const PHD_SERVICES: NonNullable<OfferData['options']['services']> = {
  price: 100_000_000,
  services: [
    { key: 'search', name: 'سرچ', mode: 'fixed' },
    { key: 'correspondence', name: 'مکاتبه با استاد', mode: 'fixed' },
    { key: 'writing', name: 'نگارش', mode: 'optional' },
  ],
};

/**
 * The kinds of contract a seller starts from (S68): the standard one, free apply to Turkey, and a
 * PhD contract that lists its services (SVC7).
 */
export const OFFER_TEMPLATES: OfferData['options']['templates'] = [
  {
    id: null,
    name: 'قرارداد استاندارد',
    description: '',
    features: [
      { key: 'admission', price: 70_000_000 },
      { key: 'visa', price: 40_000_000 },
      { key: 'writing', price: 25_000_000 },
    ],
    articles: 4,
    variables: 1,
  },
  {
    id: 1,
    name: 'اپلای رایگان ترکیه',
    description: 'فقط اپلای ترکیه، بدون هزینه و قسط',
    features: [{ key: 'admission', price: 0 }],
    articles: 1,
    variables: 0,
  },
  {
    id: 2,
    name: 'دکترای آمریکا',
    description: 'سرچ و مکاتبه با استاد، نگارش به انتخاب مشتری',
    features: [],
    services: PHD_SERVICES,
    articles: 3,
    variables: 1,
  },
];

const OFFER_OPTIONS: OfferData['options'] = {
  template: null,
  templates: OFFER_TEMPLATES,
  features: [
    { key: 'admission', price: 70_000_000 },
    { key: 'visa', price: 40_000_000 },
    { key: 'writing', price: 25_000_000 },
  ],
  degrees: [1, 2, 3],
  durations: [6, 12, 18],
  countries: ['هلند', 'آلمان', 'کانادا', 'ایتالیا', 'سوئد', 'انگلستان', 'آمریکا', 'ترکیه'],
  discounts: [0, 5, 10, 15],
  approval_above: 10,
  min_prepayment: 30,
  max_applies: 30,
  min_applies: 1,
  currency: 'IRT',
  min_amount: null,
  max_amount: null,
  instalments: [1, 2, 3, 4],
  clauses: STANDARD_CLAUSES,
  variables: STANDARD_VARIABLES,
  builtins: BUILTIN_VARIABLES,
};

/** Django's options of the free Turkey template: admission at 0 toman, its own clause. */
const TURKEY_OPTIONS: OfferData['options'] = {
  ...OFFER_OPTIONS,
  template: 1,
  features: [{ key: 'admission', price: 0 }],
  durations: [6, 12],
  discounts: [0],
  clauses: TURKEY_CLAUSES,
  variables: [],
};

/** Django's options of the PhD kind: its services and one price, no per-service prices. */
const PHD_OPTIONS: OfferData['options'] = {
  ...OFFER_OPTIONS,
  template: 2,
  features: [],
  services: PHD_SERVICES,
};

const optionsOf = (template: number | null) =>
  template === 1 ? TURKEY_OPTIONS : template === 2 ? PHD_OPTIONS : OFFER_OPTIONS;

/** Django's `legacy_features`: the old ticks a contract with these services gets. */
const legacyFeatures = (keys: string[]): ContractFeature[] => {
  const features = new Set<ContractFeature>(
    keys.map((key) => (key === 'writing' ? 'writing' : key === 'visa' ? 'visa' : 'admission')),
  );
  return (['admission', 'visa', 'writing'] as const).filter((key) => features.has(key));
};

const customerOrError = (data: SalesState, id: unknown) =>
  data.customers.find((item) => item.id === Number(id)) ?? null;

export const salesCustomerHandlers = [
  // Planned (S24, S25): text the invoice, choose the destination account. Django doesn't report
  // either back yet, so the payments tab doesn't show them.
  http.post(`${BASE}/payments/:id/factor/`, ({ params }) => {
    const data = stateOrError();
    if (failed(data)) return data;
    return paymentExists(params.id) ? new HttpResponse(null, { status: 204 }) : notFound();
  }),

  http.patch(`${BASE}/payments/:id/`, async ({ params, request }) => {
    const data = stateOrError();
    if (failed(data)) return data;
    if (!paymentExists(params.id)) return notFound();
    const { wallet } = (await request.json()) as { wallet: number };
    return WALLETS.includes(wallet)
      ? new HttpResponse(null, { status: 204 })
      : HttpResponse.json({ wallet: ['invalid'] }, { status: 400 });
  }),

  http.get(`${BASE}/customers/:id/apply/`, ({ params }) => {
    const data = stateOrError();
    if (failed(data)) return data;
    return Number(params.id) === ERFAN ? HttpResponse.json(ERFAN_FILE) : notFound();
  }),

  http.get(`${BASE}/products/`, () => {
    const data = stateOrError();
    return failed(data) ? data : HttpResponse.json({ products: products(), accounts: ACCOUNTS });
  }),

  http.post(`${BASE}/customers/:id/sell/quote/`, async ({ request }) => {
    const data = stateOrError();
    if (failed(data)) return data;
    const body = (await request.json()) as Pick<NewSale, 'products' | 'discount_code'>;
    return HttpResponse.json(quoteOf(body.products, body.discount_code));
  }),

  http.post(`${BASE}/customers/:id/sell/`, async ({ params, request }) => {
    const data = stateOrError();
    if (failed(data)) return data;
    const item = customerOrError(data, params.id);
    if (!item) return notFound();
    const sale = (await request.json()) as NewSale;
    const chosen = PRODUCTS.filter((product) => sale.products.includes(product.id));
    if (chosen.length === 0) return HttpResponse.json({ products: ['required'] }, { status: 400 });
    if (chosen.some((product) => product.category === 'consultation') && !sale.slot)
      return HttpResponse.json({ slot: ['required'] }, { status: 400 });
    // Django: only a card transfer goes to an account, and only a sellable one.
    if (sale.wallet !== undefined && (sale.method !== 'receipt' || !WALLETS.includes(sale.wallet)))
      return HttpResponse.json({ wallet: ['invalid'] }, { status: 400 });
    lastSaleWallet = sale.method === 'receipt' ? (sale.wallet ?? null) : null;
    // Django keeps one invoice per product; a discount lowers the invoices' amounts.
    const { total, subtotal } = quoteOf(sale.products, sale.discount_code);
    const id = addPayment(
      item.id,
      chosen.map((product) => ({
        title: product.title,
        price: Math.round((product.price * total) / (subtotal || 1)),
        category: product.category,
      })),
      sale.method,
    );
    return HttpResponse.json({ payment: id }, { status: 201 });
  }),

  http.get(`${BASE}/customers/:id/offer/`, ({ params, request }) => {
    const data = stateOrError();
    if (failed(data)) return data;
    // A customer of the staff mock (added by hand) has no offer yet: Django answers with none.
    const item = customerOrError(data, params.id) ?? { id: Number(params.id), lead: null };
    const draft = data.offers.get(item.id) ?? null;
    // `?template=`: that kind's options (`standard`: the standard one); none: the draft's.
    const asked = new URL(request.url).searchParams.get('template');
    const template =
      asked === null ? (draft?.template ?? null) : asked === 'standard' ? null : Number(asked);
    if (template !== null && !OFFER_TEMPLATES.some((kind) => kind.id === template))
      return notFound();
    const status = data.offerStates.get(item.id) ?? null;
    const body: OfferData = {
      options: optionsOf(template),
      draft,
      state: item.lead?.stage === 'draft' ? 'submitted' : draft ? 'saved' : 'none',
      comment: status?.state === 'returned' ? (data.returnComments.get(item.id) ?? '') : '',
      status,
    };
    return HttpResponse.json(body);
  }),

  http.post(`${BASE}/customers/:id/offer/`, async ({ params, request }) => {
    const data = stateOrError();
    if (failed(data)) return data;
    const item = customerOrError(data, params.id);
    if (!item) return notFound();
    const { action, ...body } = (await request.json()) as Offer & { action: string };
    const offer: Offer = { ...body, template: body.template ?? null };
    if (offer.template !== null && !OFFER_TEMPLATES.some((kind) => kind.id === offer.template))
      return HttpResponse.json({ template: ['invalid'] }, { status: 400 });
    const options = optionsOf(offer.template);
    const listed = options.services ?? null;
    if (listed) {
      // Django's `chosen`: every fixed service, and the optional ones the seller sent.
      const sent = offer.services ?? [];
      if (sent.some((key) => !listed.services.some((row) => row.key === key)))
        return HttpResponse.json({ services: ['unknown'] }, { status: 400 });
      offer.services = listed.services
        .filter((row) => row.mode === 'fixed' || sent.includes(row.key))
        .map((row) => row.key);
      if (!offer.services.some((key) => key !== 'writing'))
        return HttpResponse.json({ services: ['writing_only'] }, { status: 400 });
      offer.features = legacyFeatures(offer.services);
    } else delete offer.services;
    if (offer.features.length === 0 || offer.countries.length === 0)
      return HttpResponse.json({ features: ['required'] }, { status: 400 });
    if (
      !listed &&
      offer.features.some((key) => !options.features.some((entry) => entry.key === key))
    )
      return HttpResponse.json({ features: ['no_price'] }, { status: 400 });
    if (action === 'send' && offer.discount > options.approval_above)
      return HttpResponse.json({ discount: ['needs_approval'] }, { status: 400 });
    // Django's S47 checks: the prepayment first and only first, a date on dated rows (no rows: a
    // free contract, S68).
    const [first, ...rest] = offer.schedule;
    if (
      (first && first.when !== 'signing') ||
      rest.some((row) => row.when === 'signing') ||
      offer.schedule.some((row) => row.amount < 1 || (row.when === 'date' && !row.date))
    )
      return HttpResponse.json({ schedule: ['invalid'] }, { status: 400 });
    const total = listed
      ? (listed.price ?? 0)
      : offer.features.reduce(
          (sum, key) => sum + (options.features.find((entry) => entry.key === key)?.price ?? 0),
          0,
        );
    const amount = Math.round(total * (1 - offer.discount / 100));
    if (action !== 'save' && offer.schedule.reduce((sum, row) => sum + row.amount, 0) !== amount)
      return HttpResponse.json({ schedule: ['total'] }, { status: 400 });
    const clauses = cleanClauses(offer.clauses, options.clauses);
    if (!clauses) return HttpResponse.json({ clauses: ['invalid'] }, { status: 400 });
    // Django's `clean_values` (S69): known blanks only, a missing one takes its default, and what
    // goes to someone leaves none empty.
    const sent = (offer.variables as Record<string, string> | undefined) ?? {};
    if (Object.keys(sent).some((name) => !options.variables.some((row) => row.name === name)))
      return HttpResponse.json({ variables: ['unknown'] }, { status: 400 });
    const variables = Object.fromEntries(
      options.variables.map((row) => [row.name, (sent[row.name] ?? row.default).trim()]),
    );
    if (action !== 'save' && Object.values(variables).some((value) => !value))
      return HttpResponse.json({ variables: ['required'] }, { status: 400 });
    data.offers.set(item.id, { ...offer, clauses, variables });
    item.lead.amount = amount;
    // Django's `status_of` (S71): what the customer page's contract card says.
    const now = new Date().toISOString();
    const was = data.offerStates.get(item.id);
    data.offerStates.set(item.id, {
      state: action === 'submit' ? 'submitted' : action === 'send' ? 'sent' : 'saved',
      template: offer.template,
      name: OFFER_TEMPLATES.find((kind) => kind.id === offer.template)?.name ?? '',
      amount,
      updated_at: now,
      sent_at: action === 'send' ? now : (was?.sent_at ?? null),
      submitted_at: action === 'submit' ? now : (was?.submitted_at ?? null),
      reviewed_at: was?.reviewed_at ?? null,
      reviewer: '',
    });
    if (action !== 'save') {
      recordVersion(
        { id: item.id, name: item.name },
        { ...offer, clauses, variables },
        amount,
        action === 'submit' ? 'submitted' : 'sent',
        options.clauses,
      );
      item.lead.stage = action === 'submit' ? 'draft' : 'offer';
      item.lead.stage_since = new Date().toISOString();
      item.lead.manager = action === 'submit';
    }
    return new HttpResponse(null, { status: 201 });
  }),
];
