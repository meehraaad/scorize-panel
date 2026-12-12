import { http, HttpResponse } from 'msw';
import {
  SYSTEM_SOURCES,
  UPLOAD_SYSTEM_SOURCES,
  type LeadImportOptions,
  type LeadSourceRow,
} from '@/lib/leads/api';
import { previewLeadImport, takeLeadImport } from './salesManager';
import { forbidden, notFound, storage } from './session';

/**
 * Lead sources as Django answers them (api/marketing/v1/sources.py, api/sales/v1/sources.py) and
 * the marketing panel's CSV upload (api/marketing/v1/leads.py: the sales manager's upload, leads
 * always to the queue), and the sales manager's copy of the same views
 * (api/sales/v1/manager/sources/). The system sources come first and can only be renamed (a blank
 * name brings the default back); a used source is archived when deleted.
 */
const MARKETING = '/api/marketing/v1';
const SALES = '/api/sales/v1';
const MARKETERS = new Set([6, 7]);
const SELLERS = new Set([3, 4]);
const SALES_MANAGERS = new Set([4]);
const SYSTEM_NAMES: Record<string, string> = {
  failed_purchase: 'خرید ناموفق',
  call_request: 'درخواست تماس',
  self_apply: 'اپلای خودم',
  chance_estimate: 'تخمین شانس پذیرش',
  document_upload: 'مدرک برای ارزیابی',
  campaign: 'کمپین و فرم سایت',
  consultation: 'مشاوره',
  manual: 'ثبت دستی',
};

interface Stored {
  id: number;
  name: string;
  active: boolean;
  leads: number;
  /** Its category's code, '' at the top. */
  parent?: string;
}

const fresh = () => ({
  renamed: {} as Record<string, string>,
  sources: [
    { id: 1, name: 'اینستاگرام', active: true, leads: 3 },
    { id: 2, name: 'نمایشگاه پاییز', active: false, leads: 5 },
  ] as Stored[],
  next: 3,
});
let state = fresh();

/** The last move of leads to a source, for the tests to read. */
export let lastMove: { ids: number[]; source: string } | null = null;

export function resetLeadSourceMocks() {
  state = fresh();
  lastMove = null;
}

/** Same as Django's `tag_key`, enough for the tests: spaces, ي/ك, half-space. */
const keyOf = (name: string) =>
  name
    .replace(/‌/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .split(/\s+/)
    .join(' ')
    .trim()
    .toLowerCase();

const custom = (source: Stored, counts: boolean): LeadSourceRow => ({
  id: source.id,
  code: `c${String(source.id)}`,
  name: source.name,
  system: false,
  active: source.active,
  parent: source.parent || null,
  default: null,
  ...(counts && { leads: source.leads }),
});

const rows = (counts: boolean): LeadSourceRow[] => [
  ...SYSTEM_SOURCES.map((code) => ({
    id: null,
    code,
    name: state.renamed[code] ?? SYSTEM_NAMES[code] ?? code,
    system: true,
    active: true,
    parent: null,
    default: SYSTEM_NAMES[code] ?? code,
    ...(counts && { leads: 0 }),
  })),
  ...state.sources.map((source) => custom(source, counts)),
];

/** Whether an upload may name `code`: `campaign`, `manual` or an active team source. */
export const uploadSource = (code: string) =>
  (UPLOAD_SYSTEM_SOURCES as readonly string[]).includes(code) ||
  state.sources.some((source) => source.active && `c${String(source.id)}` === code);

const marketer = () => MARKETERS.has(storage.get() ?? 0);
const salesManager = () => SALES_MANAGERS.has(storage.get() ?? 0);
const systemNow = () =>
  Object.fromEntries(
    Object.keys(SYSTEM_NAMES).map((code) => [code, state.renamed[code] ?? SYSTEM_NAMES[code]]),
  );
const taken = (name: string, except?: number, exceptCode?: string) =>
  Object.entries(systemNow()).some(
    ([code, system]) => code !== exceptCode && keyOf(system ?? '') === keyOf(name),
  ) || state.sources.some((source) => source.id !== except && keyOf(source.name) === keyOf(name));
const nameError = () => HttpResponse.json({ name: ['منبعی با همین نام هست.'] }, { status: 400 });

/** Django's `check_parent`: a system source, or a team source at the top; one level only. */
const categoryOk = (parent: string, self?: Stored) => {
  if (!parent) return true;
  const code = self && `c${String(self.id)}`;
  if (code && state.sources.some((item) => item.parent === code)) return false;
  if (parent in SYSTEM_NAMES) return true;
  return state.sources.some(
    (item) => `c${String(item.id)}` === parent && !item.parent && item !== self,
  );
};
const parentError = () =>
  HttpResponse.json({ parent: ['یک دسته از فهرست انتخاب کنید.'] }, { status: 400 });

/** The views that keep sources, served to marketing and to the sales manager alike. */
const keepingHandlers = (base: string, allowed: () => boolean) => [
  http.get(`${base}/`, () => (allowed() ? HttpResponse.json(rows(true)) : forbidden())),
  http.post(`${base}/`, async ({ request }) => {
    if (!allowed()) return forbidden();
    const { name = '', parent = '' } = (await request.json()) as { name?: string; parent?: string };
    if (!name.trim() || taken(name)) return nameError();
    if (!categoryOk(parent)) return parentError();
    const source = { id: state.next++, name: name.trim(), active: true, leads: 0, parent };
    state.sources.push(source);
    return HttpResponse.json(custom(source, true), { status: 201 });
  }),
  http.patch(`${base}/:id/`, async ({ params, request }) => {
    if (!allowed()) return forbidden();
    const source = state.sources.find((item) => item.id === Number(params.id));
    if (!source) return notFound();
    const body = (await request.json()) as { name?: string; active?: boolean; parent?: string };
    if (body.parent !== undefined) {
      if (!categoryOk(body.parent, source)) return parentError();
      source.parent = body.parent;
    }
    if (body.name !== undefined) {
      if (!body.name.trim() || taken(body.name, source.id)) return nameError();
      source.name = body.name.trim();
    }
    if (body.active !== undefined) source.active = body.active;
    return HttpResponse.json(custom(source, true));
  }),
  http.delete(`${base}/:id/`, ({ params }) => {
    if (!allowed()) return forbidden();
    const source = state.sources.find((item) => item.id === Number(params.id));
    if (!source) return notFound();
    if (source.leads > 0) {
      source.active = false;
      return HttpResponse.json(custom(source, true));
    }
    state.sources = state.sources.filter((item) => item !== source);
    return new HttpResponse(null, { status: 204 });
  }),
  http.patch(`${base}/system/:code/`, async ({ params, request }) => {
    if (!allowed()) return forbidden();
    const code = String(params.code);
    const standard = SYSTEM_NAMES[code];
    if (standard === undefined) return notFound();
    const { name = '' } = (await request.json()) as { name?: string };
    const next = name.trim().split(/\s+/).join(' ');
    if (!next || next === standard) {
      Reflect.deleteProperty(state.renamed, code);
    } else {
      if (taken(next, undefined, code)) return nameError();
      state.renamed[code] = next;
    }
    return HttpResponse.json(rows(true).find((row) => row.code === code));
  }),
];

export const leadSourceHandlers = [
  http.get(`${SALES}/sources/`, () =>
    SELLERS.has(storage.get() ?? 0) ? HttpResponse.json(rows(false)) : forbidden(),
  ),
  ...keepingHandlers(`${MARKETING}/sources`, marketer),
  ...keepingHandlers(`${SALES}/manager/sources`, salesManager),
  // A manager puts leads under another source (Django `ManagerMoveSourceView`).
  http.post(`${SALES}/manager/leads/source/`, async ({ request }) => {
    if (!salesManager()) return forbidden();
    const { ids = [], source = '' } = (await request.json()) as { ids?: number[]; source?: string };
    if (source && !state.sources.some((item) => item.active && `c${String(item.id)}` === source))
      return HttpResponse.json({ source: ['یک منبع از فهرست انتخاب کنید.'] }, { status: 400 });
    lastMove = { ids, source };
    return HttpResponse.json({ moved: ids.length });
  }),
  http.post(`${MARKETING}/leads/import/preview/`, async ({ request }) => {
    if (!marketer()) return forbidden();
    const file = (await request.formData()).get('file');
    if (!(file instanceof File)) return HttpResponse.json({ file: ['required'] }, { status: 400 });
    return HttpResponse.json(previewLeadImport(file.name, file.size, await file.text()));
  }),
  http.post(`${MARKETING}/leads/import/`, async ({ request }) => {
    if (!marketer()) return forbidden();
    const { token, source } = (await request.json()) as LeadImportOptions;
    if (!uploadSource(source)) return HttpResponse.json({ source: ['invalid'] }, { status: 400 });
    const work = takeLeadImport(token);
    if (!work) return HttpResponse.json({ token: ['expired'] }, { status: 400 });
    const team = state.sources.find((item) => `c${String(item.id)}` === source);
    if (team) team.leads += work.length;
    return HttpResponse.json({ created: work.length, new_customers: work.length, replaced: 0 });
  }),
];
