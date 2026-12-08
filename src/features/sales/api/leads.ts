import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import type { Face } from '@/lib/face/api';
import {
  SALES_API,
  SALES_KEY,
  type Degree,
  type LeadSource,
  type LeadStage,
  type LostReason,
  STAGES,
} from '@/lib/sales/api';

export interface LeadRow {
  id: number;
  customer: number;
  name: string;
  phone: string;
  degree: Degree | null;
  /** Localized names. */
  countries: string[];
  source: LeadSource;
  /** A marketing team source's name; null for a system source. */
  source_label?: string | null;
  /** What brought them, localized ("Canada application consultation · 4 minutes ago"). */
  cause: string;
  /** Null until the automatic score (S5). */
  score: number | null;
  stage: LeadStage;
  lost_reason: LostReason | null;
  follow_up_at: string | null;
  /** The last contact: null before the first call. */
  last_contact: { at: string; summary: string } | null;
  created_at: string;
  /** Customer tag ids (S49), named by `tagsQuery`. */
  tags: number[];
  /** The emoji and color the team gave the customer (S66); null: none. */
  face?: Face | null;
  /** A sales manager's lists: whose it is ('' while nobody has it); null or absent for a seller. */
  seller?: string | null;
}

export type LeadFilter = LeadStage | 'all';

/** Customers who bought (paid) a consultation: any, only in-person or not, or none ever. */
export type ConsultationFilter = 'all' | 'any' | 'in_person' | 'online' | 'none';

export const CONSULTATION_FILTERS: readonly ConsultationFilter[] = [
  'all',
  'any',
  'in_person',
  'online',
  'none',
];

/** A consultation type for the list's filter; `online` is every type that is not in person. */
export interface ConsultationTypeOption {
  id: number;
  name: string;
  mode: 'in_person' | 'online';
  /** Still sold; an old one only finds those who bought it. */
  active: boolean;
}

export const LEAD_FILTERS: readonly LeadFilter[] = ['all', ...STAGES];

/** The stage tab in the URL (`?stage=`); anything else is "all". */
export const leadFilterOf = (value: string | null): LeadFilter =>
  LEAD_FILTERS.find((filter) => filter === value) ?? 'all';

/** The list as the page first shows it: the URL's stage tab, no other filter, page 1. */
/** The first page as the Customers page opens (stage and «تماس نگرفته» come from its address). */
export const firstLeadQuery = (stage: LeadFilter, uncalled = false): LeadQuery => ({
  stage,
  source: 'all',
  band: 'all',
  overdue: false,
  tag: null,
  search: '',
  page: 1,
  ...(uncalled ? { uncalled } : {}),
});

export interface LeadQuery {
  stage: LeadFilter;
  source: LeadSource | 'all';
  band: 'hot' | 'warm' | 'cold' | 'all';
  overdue: boolean;
  /** Open leads with no next step (no follow-up, no session ahead); absent: no filter. */
  noFollowUp?: boolean;
  /** Open leads nobody has phoned (answered or not) since they came in; absent: no filter. */
  uncalled?: boolean;
  /** Customers with this tag (S49). */
  tag: number | null;
  search: string;
  page: number;
  /** A sales manager's seller filter: a SupportStaff id, or the leads nobody has yet. */
  seller?: number | 'none' | null;
  /** Bought consultations; absent: no filter, so the first page stays the prefetched one. */
  consultation?: ConsultationFilter;
  /** A ConsultationType id the customer bought. */
  consultationType?: number | null;
  /** Leads whose note's first line is this («ارزیابی رایگان»), one of `leadDetailsQuery`'s. */
  detail?: string;
}

export interface LeadsData {
  /** Per stage, for the tabs (the other filters applied). */
  counts: Record<LeadFilter, number>;
  /** What the server can filter and change; the page hides the rest. */
  supports: {
    stages: readonly LeadFilter[];
    band: boolean;
    overdue: boolean;
    bulk: boolean;
    /** Customer tags: the filter, the row chips and bulk tagging (S49). */
    tags?: boolean;
    /** The bought-consultation filters (mode and type). */
    consultations?: boolean;
    /** The «بدون قدم بعدی» filter and its count. */
    no_follow_up?: boolean;
    /** The «تماس نگرفته» filter and its count; absent on an older server. */
    uncalled?: boolean;
    /** The sub-source filter (`detail`, `leads/details/`); absent on an older server. */
    details?: boolean;
  };
  stats: {
    new_waiting: number;
    oldest_new_minutes: number | null;
    today: number;
    today_before_noon: number;
    /** Null until follow-ups are stored on the lead (S3). */
    overdue: number | null;
    max_overdue_days: number;
    /** Open leads with no next step; absent on an older server. */
    no_follow_up?: number;
    /** Open leads nobody has phoned since they came in (a no-answer counts as a call); absent on an older server. */
    uncalled?: number;
    /** Null until the first answered call is recorded (S6). */
    first_call_minutes: number | null;
  };
  count: number;
  page_size: number;
  results: LeadRow[];
  /** A sales manager's seller filter (SupportStaff ids); empty or absent for a seller. */
  sellers?: { id: number; name: string }[];
  /** For the consultation type filter, active ones first. */
  consultation_types?: ConsultationTypeOption[];
}

/** The seller's leads (managers: everyone's), with per-stage counts and the stats line (S11). */
function fetchLeads(query: LeadQuery, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(query.page) });
  if (query.stage !== 'all') params.set('stage', query.stage);
  if (query.source !== 'all') params.set('source', query.source);
  if (query.band !== 'all') params.set('band', query.band);
  if (query.overdue) params.set('overdue', '1');
  if (query.noFollowUp) params.set('no_follow_up', '1');
  if (query.uncalled) params.set('uncalled', '1');
  if (query.tag !== null) params.set('tag', String(query.tag));
  if (query.search.trim()) params.set('search', query.search.trim());
  if (query.seller !== undefined && query.seller !== null)
    params.set('seller', String(query.seller));
  if (query.consultation && query.consultation !== 'all')
    params.set('consultation', query.consultation);
  if (query.consultationType !== undefined && query.consultationType !== null)
    params.set('consultation_type', String(query.consultationType));
  if (query.detail) params.set('detail', query.detail);
  return api<LeadsData>(`${SALES_API}/leads/?${params.toString()}`, { signal });
}

/** One of the seller's open leads found by name or phone (S56). */
export interface LeadMatch {
  id: number;
  customer: number;
  name: string;
  phone: string;
  stage: LeadStage;
  follow_up_at: string | null;
  /** A sales manager's lists: whose it is ('' while nobody has it); null or absent for a seller. */
  seller?: string | null;
}

/** Up to 8 open leads matching what the seller typed, best first (S56): the customer pickers. */
export const leadSearchQuery = (typed: string) =>
  queryOptions({
    queryKey: [...SALES_KEY, 'lead-search', typed],
    queryFn: ({ signal }) =>
      api<{ results: LeadMatch[] }>(
        `${SALES_API}/leads/search/?${new URLSearchParams({ q: typed }).toString()}`,
        { signal },
      ),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });

/**
 * Whose a found customer is (S63): the seller's, nobody's, or another seller's (named). A seller
 * opens any of them; it only decides what the row says.
 */
export type CustomerAccess = 'mine' | 'free' | 'other';

/** Anyone with an account, found by name, email or phone (S63), like the old CRM's search. */
export interface CustomerMatch {
  customer: number;
  name: string;
  phone: string;
  email: string;
  access: CustomerAccess;
  /** With `other`: whose they are. */
  seller: string | null;
  /** Their open lead's stage, if any. */
  stage: LeadStage | null;
}

/** Up to 10 active users matching what the seller typed, the seller's or not, best first (S63). */
export const customerSearchQuery = (typed: string) =>
  queryOptions({
    queryKey: [...SALES_KEY, 'customer-search', typed],
    queryFn: ({ signal }) =>
      api<{ results: CustomerMatch[] }>(
        `${SALES_API}/customers/search/?${new URLSearchParams({ q: typed }).toString()}`,
        { signal },
      ),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });

export const leadsQuery = (query: LeadQuery) =>
  queryOptions({
    queryKey: [...SALES_KEY, 'leads', query],
    queryFn: ({ signal }) => fetchLeads(query, signal),
    placeholderData: keepPreviousData,
  });

/** One detail a source's leads share (their note's first line) and how many leads have it. */
export interface LeadDetail {
  text: string;
  count: number;
}

/**
 * The sub-sources of a source: the details two or more of its leads share, most first (a manager's
 * `seller` filter applied), for the list's `detail` filter.
 */
export const leadDetailsQuery = (source: LeadQuery['source'], seller?: number | 'none' | null) =>
  queryOptions({
    queryKey: [...SALES_KEY, 'lead-details', source, seller ?? null],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (source !== 'all') params.set('source', source);
      if (seller !== undefined && seller !== null) params.set('seller', String(seller));
      return api<{ results: LeadDetail[] }>(`${SALES_API}/leads/details/?${params.toString()}`, {
        signal,
      });
    },
    staleTime: 60_000,
  });

export type BulkChange =
  | { stage: Exclude<LeadStage, 'lost' | 'draft' | 'won'> }
  | { follow_up_at: string }
  | { add_tag: number }
  | { remove_tag: number };

export interface NewLead {
  first_name: string;
  last_name: string;
  phone: string;
  note: string;
  /** From an unknown caller's popup: a number that has an account becomes this seller's (no SMS). */
  from_call?: boolean;
}

/** `existing`: the number already had an account, so no welcome SMS went. */
export interface NewLeadAnswer {
  customer: number;
  existing?: boolean;
}

/**
 * A customer typed in by the seller (referral, walk-in): creates the user when the phone is new
 * and their lead (source `manual`, S14). Errors come back as `{phone: ['invalid' | 'exists']}`.
 */
export const createLead = (lead: NewLead) =>
  api<NewLeadAnswer>(`${SALES_API}/leads/`, { method: 'POST', body: lead });
