import { queryOptions, type QueryKey } from '@tanstack/react-query';
import { API_BASE, api } from '@/lib/api/client';

/**
 * Lead sources and CSV lead uploads, shared by the sales manager and the marketing panel.
 * Django: `api/marketing/v1/sources.py` (the marketing team and the sales manager keep the
 * sources; the system's can only be renamed) and `api/sales/v1/imports.py` (the upload; the marketing panel's copy is
 * `api/marketing/v1/leads/import/`, whose leads always go to the sales queue).
 */

/**
 * A source: one of the system's (`failed_purchase`, `call_request`, …; named by the panel's
 * dictionary) or one the marketing team added (`c<id>`, named by `name`).
 */
export interface LeadSourceRow {
  /** null for a system source. */
  id: number | null;
  /** What a lead's `source` says. */
  code: string;
  name: string;
  system: boolean;
  /** Archived team sources stay on their leads but can't be picked. */
  active: boolean;
  /** Leads with this source (the lists for keeping sources only). */
  leads?: number;
  /** A system source's default name, when Django sends it; null for a team source. */
  default?: string | null;
  /** A sub-source's category: a system source's code or a top-level team source's `c<id>`. */
  parent?: string | null;
}

/**
 * The sources in list order with their sub-sources right under them (`depth` 1): each system
 * source, then each team source at the top. A sub-source whose category is gone stays at the top.
 */
export function sourceTree<T extends LeadSourceRow>(rows: readonly T[]) {
  const codes = new Set(rows.map((row) => row.code));
  const top = rows.filter((row) => !row.parent || !codes.has(row.parent));
  return top.flatMap((row) => [
    { row, depth: 0 },
    ...rows.filter((child) => child.parent === row.code).map((child) => ({ row: child, depth: 1 })),
  ]);
}

/**
 * The name a manager gave a system source (Django `SystemSourceName`), or null while it keeps
 * its default: then the panel's own name for it (`source.<code>`) is shown.
 */
export function renamedSource(rows: readonly LeadSourceRow[] | undefined, code: string) {
  const row = rows?.find((item) => item.code === code);
  return row?.system && row.default != null && row.name !== row.default ? row.name : null;
}

/** The system's sources (Django `user_profile.leads.SYSTEM_SOURCES`), in the order lists show them. */
export const SYSTEM_SOURCES = [
  'failed_purchase',
  'call_request',
  'self_apply',
  'chance_estimate',
  'document_upload',
  'campaign',
  'consultation',
  'manual',
] as const;
export type SystemSource = (typeof SYSTEM_SOURCES)[number];

export const isSystemSource = (code: string): code is SystemSource =>
  (SYSTEM_SOURCES as readonly string[]).includes(code);

/** The system sources an upload may name; the rest of its choices are the team's active ones. */
export const UPLOAD_SYSTEM_SOURCES = [
  'campaign',
  'manual',
] as const satisfies readonly SystemSource[];

/** Every source, for the sales panel's filters and names (Django `api/sales/v1/sources/`). */
export const salesSourcesQuery = queryOptions({
  queryKey: ['sales', 'sources'],
  queryFn: () => api<LeadSourceRow[]>('/sales/v1/sources/'),
  staleTime: 5 * 60_000,
});

/** What a file's row would do. */
export type LeadImportChange = 'new' | 'existing' | 'skip';

/** Why a row is left out. */
export type LeadImportProblem = 'missing_column' | 'bad_phone' | 'duplicate' | 'open_lead';

/** A customer's open lead that keeps a row out (`open_lead`), and that `replace` closes. */
export interface LeadImportOpenLead {
  id: number;
  stage: 'new' | 'contacted' | 'consulted' | 'offer';
  /** null: waiting in the assignment queue. */
  seller: string | null;
  created: string;
  /** Days since it was opened. */
  days: number;
  /** Whether a seller has called the customer on it. */
  called: boolean;
}

export interface LeadImportRow {
  /** Line in the file (the header is line 1). */
  line: number;
  phone: string;
  name: string;
  /** The known customer with this number; null for a new one. */
  customer: number | null;
  change: LeadImportChange;
  problem: LeadImportProblem | null;
  /** For `open_lead`: the open leads, newest first. */
  open_leads: LeadImportOpenLead[];
}

export interface LeadImportPreview {
  /** Hands the checked file to the apply step (the server keeps it 15 minutes). */
  token: string;
  file: { name: string; size: number; rows: number };
  counts: Record<LeadImportChange, number>;
  rows: LeadImportRow[];
}

export interface LeadImportOptions {
  token: string;
  /** `campaign`, `manual`, or an active team source's `c<id>`. */
  source: string;
  /** Added to every lead's description, after the row's own note. */
  note: string;
  /** null: the assignment queue (always, from the marketing panel). */
  seller: number | null;
  /** The welcome SMS for new customers. */
  notify: boolean;
  /** Lines whose open leads close as lost so the row gets a new lead (sales manager only). */
  replace?: number[];
}

export interface LeadImportResult {
  created: number;
  new_customers: number;
  /** Rows whose old open leads were closed for a new one. */
  replaced: number;
}

/** One upload endpoint: `<base>/preview/`, `<base>/` and `<base>/sample/`. */
export const sampleHref = (base: string) => `${API_BASE}${base}/sample/`;

export function previewLeadImport(base: string, file: File) {
  const body = new FormData();
  body.append('file', file);
  return api<LeadImportPreview>(`${base}/preview/`, { method: 'POST', body });
}

export function applyLeadImport(base: string, options: LeadImportOptions) {
  return api<LeadImportResult>(`${base}/`, { method: 'POST', body: options });
}

/** Where a panel keeps lead sources (the hooks are in `./sources`). */
export interface SourcesEndpoint {
  /** The list's address without the trailing slash, e.g. `/sales/v1/manager/sources`. */
  base: string;
  key: QueryKey;
}

export const SALES_MANAGER_SOURCES: SourcesEndpoint = {
  base: '/sales/v1/manager/sources',
  key: ['sales', 'manager', 'sources'],
};

export const sourcesListQuery = ({ base, key }: SourcesEndpoint) =>
  queryOptions({
    queryKey: key,
    queryFn: ({ signal }) => api<LeadSourceRow[]>(`${base}/`, { signal }),
  });

/** The sales manager's settings page («منبع‌های لید»). */
export const managerSourcesQuery = sourcesListQuery(SALES_MANAGER_SOURCES);
