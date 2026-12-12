import { http, HttpResponse } from 'msw';
import type { Offer, StandardClause } from '@/features/sales/api';
import { fillText } from '@/lib/contractText';
import { toLatinDigits } from '@/lib/text';
import { mergedText, valuesOf } from './contractText';
import type { ContractDocument } from '@/lib/sales/contractDocument';
import type {
  Agreement,
  AgreementClause,
  AgreementParty,
  AgreementRemark,
  OfferDetailField,
  OfferDetails,
  OfferInstalment,
  OfferSigning,
  OfferSigningMethod,
} from '@/lib/agreement/api';
import { storage } from './session';
import { signedByCode } from './signedByCode';

/**
 * The contract agreement desk (S62) as Django keeps it (`api/sales/v1/agreement.py`): a version
 * each time the seller sends or submits a text that reads differently, each party's agreement on
 * a version, and the remarks. The sales mock records versions (`recordVersion`); the customer's
 * side is a separate fake offer for Maryam, the applicant mock's user without a contract.
 */
interface Version {
  number: number;
  lines: { key: string; value: string }[];
  clauses: Omit<AgreementClause, 'since_previous' | 'previous_text'>[];
  amount: number;
  created_at: string;
  agreed: Partial<Record<AgreementParty, string>>;
}

interface Desk {
  state: string;
  seller: string;
  consultant: string | null;
  customer: string;
  versions: Version[];
  remarks: AgreementRemark[];
  /** The customer's own details (Django's `details_of`), on the customer's side only. */
  details?: Omit<OfferDetails, 'missing'>;
  /** How the customer signs (`api/applicant/v1/signing.py`), without `can_sign` (worked out). */
  signing?: Omit<OfferSigning, 'can_sign'>;
  instalments?: OfferInstalment[];
  contact?: Agreement['contact'];
}

/** The code the fake Django texts (and returns as `test_otp`, as build.scorize.com does). */
export const SIGN_CODE = '123456';

let desks: Map<number, Desk> | null = null;
let nextRemark = 700;
const MARYAM = 2;
const MARYAM_DESK = -MARYAM;

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

function seedMaryam(): Desk {
  const base = 'اسکورایز برای متقاضی ۶ اپلای انجام می‌دهد.';
  const promise = {
    title: 'تعهدات اسکورایز',
    text: 'اسکورایز برای متقاضی ۸ اپلای در کانادا و آلمان انجام می‌دهد.',
    change: 'changed' as const,
    base_text: base,
  };
  const cancel = {
    title: 'فسخ',
    text: 'تا ۷ روز بعد از امضا، فسخ با بازگشت کامل مبلغ.',
    change: null,
    base_text: null,
  };
  const clauses = [promise, cancel];
  const lines = [
    { key: 'services', value: 'خدمات پذیرش' },
    { key: 'countries', value: 'کانادا، آلمان' },
    { key: 'applies', value: '8' },
    { key: 'amount', value: '66,500,000 تومان' },
  ];
  return {
    state: 'sent',
    seller: 'نیما رستمی',
    consultant: 'کاوه نوری',
    customer: 'مریم کاظمی',
    versions: [
      {
        number: 1,
        lines: lines.map((line) => (line.key === 'applies' ? { ...line, value: '6' } : line)),
        clauses: [{ ...promise, text: base, change: null, base_text: null }, cancel],
        amount: 66_500_000,
        created_at: ago(30),
        agreed: { seller: ago(30) },
      },
      {
        number: 2,
        lines,
        clauses,
        amount: 66_500_000,
        created_at: ago(4),
        agreed: { seller: ago(4), consultant: ago(2) },
      },
    ],
    remarks: [],
    // Her contract's text names her father and national code: agreeing waits for both.
    details: {
      first_name: 'مریم',
      last_name: 'کاظمی',
      father_name: '',
      national_id: '',
      address: '',
      language_score: '',
      language_deadline: null,
      needed: ['first_name', 'last_name', 'national_id', 'father_name'],
    },
    // A paper kind: she may sign in the office, by post, or with a texted code.
    signing: {
      options: ['office', 'post', 'otp'],
      method: null,
      address: '',
      signed_at: null,
      emailed_at: null,
      phone: '0912•••4567',
      email: 'maryam@example.com',
    },
    contact: { phone: '02191018457', seller: 'نیما رستمی', extension: '214' },
    instalments: [
      { id: 0, number: 0, amount: 26_500_000, due_date: null, condition: null },
      { id: 1, number: 1, amount: 20_000_000, due_date: '2027-02-20', condition: null },
      { id: 2, number: 2, amount: 20_000_000, due_date: null, condition: 'بعد از پذیرش' },
    ],
  };
}

/** Kian (sales customer 112): approved, his paper contract waits for a signature (src/mocks/handoff.ts). */
const KIAN = 112;
function seedKian(): Desk {
  const lines = [
    { key: 'countries', value: 'ایتالیا' },
    { key: 'applies', value: '5' },
    { key: 'amount', value: '120,000,000 تومان' },
  ];
  return {
    state: 'approved',
    seller: 'نیما رستمی',
    consultant: null,
    customer: 'کیان مرادی',
    versions: [
      {
        number: 1,
        lines,
        clauses: [],
        amount: 120_000_000,
        created_at: ago(30),
        agreed: { seller: ago(30), manager: ago(6), customer: ago(8) },
      },
    ],
    remarks: [],
    signing: {
      options: ['office', 'post', 'otp'],
      method: null,
      address: '',
      signed_at: null,
      emailed_at: null,
      phone: '0912•••0000',
      email: 'kian@example.com',
    },
  };
}

const missingOf = (details: Omit<OfferDetails, 'missing'>): OfferDetailField[] =>
  details.needed.filter((field) => !details[field]);

/** The version on the table; a desk always has one. */
function latest(desk: Desk): Version {
  const version = desk.versions.at(-1);
  if (!version) throw new Error('A desk without a version.');
  return version;
}

function all() {
  desks ??= new Map([
    [MARYAM_DESK, seedMaryam()],
    [KIAN, seedKian()],
  ]);
  return desks;
}

const PARTIES: AgreementParty[] = ['seller', 'consultant', 'manager', 'customer'];

function view(desk: Desk, you: AgreementParty | null, customerOnly: boolean): Agreement {
  const current = latest(desk);
  const previous = desk.versions.at(-2);
  const names: Record<AgreementParty, string> = {
    seller: desk.seller,
    consultant: desk.consultant ?? '',
    manager: '',
    customer: desk.customer,
  };
  const parties = PARTIES.filter((party) => party !== 'consultant' || desk.consultant).map(
    (party) => ({ party, name: names[party], agreed_at: current.agreed[party] ?? null }),
  );
  const before = new Map(previous?.lines.map((line) => [line.key, line.value]));
  const oldText = new Map(previous?.clauses.map((clause) => [clause.title, clause.text]));
  const remarks = desk.remarks.filter((remark) => !customerOnly || remark.party === 'customer');
  return {
    state: desk.state,
    version: current.number,
    amount: current.amount,
    versions: desk.versions.map((version) => ({
      number: version.number,
      created_at: version.created_at,
      author: desk.seller,
    })),
    parties,
    you,
    agreed: parties.every((row) => row.agreed_at),
    lines: current.lines.map((line) => ({
      ...line,
      previous:
        previous && before.get(line.key) !== line.value ? (before.get(line.key) ?? null) : null,
    })),
    clauses: current.clauses.map((clause) => {
      const old = oldText.get(clause.title);
      return {
        ...clause,
        since_previous: previous !== undefined && old !== clause.text,
        previous_text: previous && old !== undefined && old !== clause.text ? old : null,
      };
    }),
    remarks,
    open_remarks: remarks.filter((r) => r.version === current.number && !r.answered_at).length,
    ...(customerOnly && desk.details
      ? { details: { ...desk.details, missing: missingOf(desk.details) } }
      : {}),
    ...(customerOnly && desk.signing
      ? {
          signing: { ...desk.signing, can_sign: canSign(desk) },
          instalments: desk.instalments ?? [],
          currency: 'IRT',
          ...(desk.contact ? { contact: desk.contact } : {}),
        }
      : {}),
  };
}

/** Django's `can_sign`: chose the code, not signed yet, and agreed (the mock has no approval step). */
const canSign = (desk: Desk) =>
  desk.signing?.method === 'otp' &&
  desk.signing.signed_at === null &&
  Boolean(latest(desk).agreed.customer);

/** The sales mock calls this when the seller sends or submits an offer. */
export function recordVersion(
  customer: { id: number; name: string },
  offer: Offer,
  amount: number,
  state: 'sent' | 'submitted',
  standard: StandardClause[],
) {
  const desk = all().get(customer.id) ?? {
    state,
    seller: 'نیما رستمی',
    consultant: null,
    customer: customer.name,
    versions: [],
    remarks: [],
  };
  desk.state = state;
  // Django's `clauses_of` (S69): keyed, in place, variables filled.
  const values = valuesOf(customer.name, amount, offer.variables);
  const clauses = mergedText(standard, offer.clauses).map((row) => ({
    ...row,
    text: fillText(row.text, values),
    base_text: row.base_text === null ? null : fillText(row.base_text, values),
  }));
  const lines = [
    { key: 'countries', value: offer.countries.join('، ') },
    { key: 'applies', value: String(offer.applies) },
    { key: 'amount', value: String(amount) },
  ];
  const last = desk.versions.at(-1);
  if (!last || JSON.stringify([last.lines, last.clauses]) !== JSON.stringify([lines, clauses]))
    desk.versions.push({
      number: (last?.number ?? 0) + 1,
      lines,
      clauses,
      amount,
      created_at: new Date().toISOString(),
      agreed: { seller: new Date().toISOString() },
    });
  all().set(customer.id, desk);
}

const SALES = '/api/sales/v1';
const APPLICANT = '/api/applicant/v1';
const SELLERS = new Set([3, 4]);
const MANAGER = 4;

const stale = () =>
  HttpResponse.json({ detail: 'The offer changed meanwhile.', code: 'stale' }, { status: 409 });

async function addRemark(desk: Desk, party: AgreementParty, author: string, request: Request) {
  const body = (await request.json()) as { version: number; clause?: string; text: string };
  const current = latest(desk);
  if (body.version !== current.number) return stale();
  desk.remarks.push({
    id: (nextRemark += 1),
    version: current.number,
    clause: body.clause?.trim() || null,
    party,
    author,
    text: body.text.trim(),
    created_at: new Date().toISOString(),
    answer: null,
    answered_at: null,
  });
  return HttpResponse.json({ id: nextRemark }, { status: 201 });
}

export const agreementHandlers = [
  http.get(`${SALES}/customers/:id/agreement/`, ({ params }) => {
    const user = storage.get();
    if (!user || !SELLERS.has(user)) return HttpResponse.json({}, { status: 403 });
    const desk = all().get(Number(params.id));
    if (!desk) return HttpResponse.json({ agreement: null });
    // The seller and the manager see how the customer signs (`AgreementView`).
    const seen = ['sent', 'submitted', 'approved'].includes(desk.state) && desk.signing;
    return HttpResponse.json({
      agreement: {
        ...view(desk, user === MANAGER ? 'manager' : 'seller', false),
        ...(seen && desk.signing ? { signing: { ...desk.signing, can_sign: canSign(desk) } } : {}),
      },
    });
  }),
  // lang `SigningView`: the seller chooses for the customer, until it is signed.
  http.post(`${SALES}/customers/:id/agreement/signing/`, async ({ params, request }) => {
    const desk = all().get(Number(params.id));
    if (!desk?.signing) return HttpResponse.json({ code: 'not_open' }, { status: 409 });
    if (desk.signing.options.length === 0)
      return HttpResponse.json({ code: 'online' }, { status: 409 });
    if (desk.signing.signed_at) return HttpResponse.json({ code: 'signed' }, { status: 409 });
    const body = (await request.json()) as { method: OfferSigningMethod; address?: string };
    if (body.method === 'post' && !body.address?.trim())
      return HttpResponse.json(
        { address: ['نشانی را بنویسید تا قرارداد به آن پست شود.'] },
        { status: 400 },
      );
    desk.signing = {
      ...desk.signing,
      method: body.method,
      address: body.method === 'post' ? (body.address ?? '').trim() : '',
    };
    return new HttpResponse(null, { status: 204 });
  }),
  // docs/backend-changes.md CI1 (not in Django yet: `ON_SERVER.salesSignCode`).
  http.post(`${SALES}/customers/:id/agreement/sign/code/`, ({ params }) => {
    const desk = all().get(Number(params.id));
    if (!desk?.signing || !canSign(desk))
      return HttpResponse.json({ code: 'cannot_sign' }, { status: 409 });
    return HttpResponse.json(
      { phone: desk.signing.phone, seconds: 300, resend: 90, test_otp: SIGN_CODE },
      { status: 201 },
    );
  }),
  http.post(`${SALES}/customers/:id/agreement/sign/`, async ({ params, request }) => {
    const desk = all().get(Number(params.id));
    if (!desk?.signing || !canSign(desk))
      return HttpResponse.json({ code: 'cannot_sign' }, { status: 409 });
    const body = (await request.json()) as { code: string };
    if (body.code !== SIGN_CODE)
      return HttpResponse.json({ code: ['کد درست نیست.'] }, { status: 400 });
    const now = new Date().toISOString();
    desk.signing = { ...desk.signing, signed_at: now, emailed_at: now };
    signedByCode.add(Number(params.id));
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(
    `${SALES}/customers/:id/agreement/remarks/:remark/answer/`,
    async ({ params, request }) => {
      const desk = all().get(Number(params.id));
      const remark = desk?.remarks.find((item) => item.id === Number(params.remark));
      if (!remark) return HttpResponse.json({}, { status: 404 });
      remark.answer = ((await request.json()) as { text: string }).text.trim();
      remark.answered_at = new Date().toISOString();
      return new HttpResponse(null, { status: 204 });
    },
  ),
  http.post(`${SALES}/customers/:id/agreement/remarks/`, ({ params, request }) => {
    const desk = all().get(Number(params.id));
    if (!desk) return HttpResponse.json({}, { status: 409 });
    return addRemark(desk, 'seller', desk.seller, request);
  }),

  // The customer's side.
  http.get(`${APPLICANT}/offer/`, () => {
    const desk = storage.get() === MARYAM ? all().get(MARYAM_DESK) : undefined;
    return HttpResponse.json({ agreement: desk ? view(desk, 'customer', true) : null });
  }),
  http.post(`${APPLICANT}/offer/remarks/`, ({ request }) => {
    const desk = storage.get() === MARYAM ? all().get(MARYAM_DESK) : undefined;
    if (!desk) return HttpResponse.json({ code: 'not_open' }, { status: 409 });
    return addRemark(desk, 'customer', desk.customer, request);
  }),
  // Django's `OfferDetailsView`: only the fields sent change; a national code has 10 digits.
  http.patch(`${APPLICANT}/offer/details/`, async ({ request }) => {
    const desk = storage.get() === MARYAM ? all().get(MARYAM_DESK) : undefined;
    if (!desk?.details) return HttpResponse.json({ code: 'not_open' }, { status: 409 });
    // Open until the contract is signed (Django's `OfferDetailsView`): by its signing, or, for kinds
    // signed online, by agreeing.
    const signed = desk.signing?.options.length
      ? Boolean(desk.signing.signed_at)
      : Boolean(latest(desk).agreed.customer);
    if (signed) return HttpResponse.json({ code: 'signed' }, { status: 409 });
    const body = (await request.json()) as Partial<Record<OfferDetailField, string>>;
    const code = toLatinDigits(body.national_id ?? '').replace(/\D/g, '');
    if (body.national_id && code.length !== 10)
      return HttpResponse.json({ national_id: ['کد ملی ۱۰ رقم است.'] }, { status: 400 });
    desk.details = {
      ...desk.details,
      ...body,
      ...(body.national_id === undefined ? {} : { national_id: code }),
      ...(body.language_deadline === undefined
        ? {}
        : { language_deadline: body.language_deadline || null }),
    };
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(`${APPLICANT}/offer/agree/`, async ({ request }) => {
    const desk = storage.get() === MARYAM ? all().get(MARYAM_DESK) : undefined;
    if (!desk) return HttpResponse.json({ code: 'not_open' }, { status: 409 });
    const { version } = (await request.json()) as { version: number };
    const current = latest(desk);
    if (version !== current.number) return stale();
    if (
      desk.remarks.some(
        (remark) =>
          remark.party === 'customer' && remark.version === version && !remark.answered_at,
      )
    )
      return HttpResponse.json({ code: 'open_remarks' }, { status: 409 });
    if (desk.details && missingOf(desk.details).length)
      return HttpResponse.json({ code: 'missing_details' }, { status: 409 });
    current.agreed.customer = new Date().toISOString();
    return new HttpResponse(null, { status: 204 });
  }),
  // Django's `OfferDocumentView`: the offer's contract as it prints.
  http.get(`${APPLICANT}/offer/document/`, () => {
    const desk = storage.get() === MARYAM ? all().get(MARYAM_DESK) : undefined;
    if (!desk) return HttpResponse.json({ code: 'not_open' }, { status: 409 });
    const current = latest(desk);
    const body: ContractDocument = {
      number: null,
      file_id: null,
      approved_at: null,
      draft: true,
      currency: 'IRT',
      template: '',
      customer: {
        name: desk.customer,
        national_code: desk.details?.national_id || null,
        phone: '09121234567',
        email: desk.signing?.email ?? '',
      },
      seller: desk.seller,
      features: ['admission'],
      degrees: [2],
      countries: ['کانادا', 'آلمان'],
      applies: 8,
      start_date: '2026-12-15',
      end_date: '2027-12-15',
      months: 12,
      language_score: desk.details?.language_score ?? '',
      language_deadline: desk.details?.language_deadline ?? null,
      amount: current.amount,
      installments: desk.instalments ?? [],
      clauses: current.clauses
        .filter((clause) => clause.change !== 'removed')
        .map((clause, index) => ({ id: index + 1, title: clause.title, text: clause.text })),
      agreement: null,
    };
    return HttpResponse.json(body);
  }),
  // Django's `api/applicant/v1/signing.py`.
  http.post(`${APPLICANT}/offer/signing/`, async ({ request }) => {
    const desk = storage.get() === MARYAM ? all().get(MARYAM_DESK) : undefined;
    if (!desk?.signing) return HttpResponse.json({ code: 'not_open' }, { status: 409 });
    if (desk.signing.signed_at) return HttpResponse.json({ code: 'signed' }, { status: 409 });
    const body = (await request.json()) as { method: OfferSigningMethod; address?: string };
    if (body.method === 'post' && !body.address?.trim())
      return HttpResponse.json(
        { address: ['نشانی را بنویسید تا قرارداد به آن پست شود.'] },
        { status: 400 },
      );
    desk.signing = {
      ...desk.signing,
      method: body.method,
      address: body.method === 'post' ? (body.address ?? '').trim() : '',
    };
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(`${APPLICANT}/offer/sign/code/`, () => {
    const desk = storage.get() === MARYAM ? all().get(MARYAM_DESK) : undefined;
    if (!desk?.signing || !canSign(desk))
      return HttpResponse.json({ code: 'cannot_sign' }, { status: 409 });
    return HttpResponse.json(
      { phone: desk.signing.phone, seconds: 300, resend: 90, test_otp: SIGN_CODE },
      { status: 201 },
    );
  }),
  http.post(`${APPLICANT}/offer/sign/`, async ({ request }) => {
    const desk = storage.get() === MARYAM ? all().get(MARYAM_DESK) : undefined;
    if (!desk?.signing || !canSign(desk))
      return HttpResponse.json({ code: 'cannot_sign' }, { status: 409 });
    const body = (await request.json()) as { code: string; email: string };
    if (body.code !== SIGN_CODE)
      return HttpResponse.json({ code: ['کد درست نیست.'] }, { status: 400 });
    const now = new Date().toISOString();
    desk.signing = { ...desk.signing, signed_at: now, emailed_at: now, email: body.email };
    return new HttpResponse(null, { status: 204 });
  }),
];

/** Test helper: answer the customer's open remarks as the seller would. */
export function answerCustomerRemarks(text: string) {
  for (const remark of all().get(MARYAM_DESK)?.remarks ?? []) {
    remark.answer ??= text;
    remark.answered_at ??= new Date().toISOString();
  }
}

export function resetAgreementMocks() {
  desks = null;
}
