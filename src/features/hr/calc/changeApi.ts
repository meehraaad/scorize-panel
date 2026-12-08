import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { HR_KEY } from '../api';
import type { Kpi, PayMonth, PayRule } from '../pay/api';

/**
 * Changing one KPI or rule from a person's «حقوق و محاسبه» (lang PR 465, `api/hr/v1/kpi.py`). A
 * row carries the months it is in force (`starts`/`ends`, "YYYY-MM"), the group row it stands in
 * for, for one person (`replaces`), why (`reason`) and its first version (`line`). A paid month
 * never changes: Django refuses a start or end in one (409 `month_closed`; an older Django 400).
 */
export interface Versioned {
  starts?: string | null;
  ends?: string | null;
  replaces?: number | null;
  reason?: string;
  line?: number | null;
}

export type KpiRow = Kpi & Versioned;
export type RuleRow = PayRule & Versioned;

/** One person's KPIs and rules with their full rows (the staff list's «همه‌چیز در یک نگاه»). */
export interface PersonRows {
  /** `reach`: how many people the row applies to this month (the sheet's headcount). */
  kpis: (KpiRow & { reach?: number; share?: number })[];
  rules: (RuleRow & { reach?: number })[];
  /** Everyone working that month. */
  everyone?: number;
  /** `YYYY-MM`: the first month a change can start from (later than every final month). */
  first_open?: string;
}

/** One person a change reaches, before and after (lang `api/hr/v1/change.py`). */
export interface PreviewPerson {
  staff: { id: number; name: string };
  /** What the rule or KPI read this month; null: nothing yet. */
  value: number | null;
  /** The rule's own amount (− a penalty); null for a KPI. */
  line_before: number | null;
  line_after: number | null;
  score_before: number | null;
  score_after: number | null;
  /** The month's money from rules and the KPI bonus. */
  money_before: number;
  money_after: number;
}

export interface ChangePreview extends PayMonth {
  kind: Kind;
  /** `YYYY-MM`: the month the change starts. */
  starts: string;
  /** The values are measured up to this day. */
  measured_to: string;
  people: PreviewPerson[];
  count: number;
  money_before: number;
  money_after: number;
}

/** What a change would do on the start month's values so far; nothing is saved. */
export const previewQuery = (
  staff: number,
  change: { kind: Kind; id: number | null; body: Record<string, unknown> },
) =>
  queryOptions({
    queryKey: [...HR_KEY, 'change-preview', staff, change],
    queryFn: ({ signal }) =>
      api<ChangePreview>(`/hr/v1/staff/${String(staff)}/change-preview/`, {
        method: 'POST',
        body: change,
        signal,
      }),
    staleTime: 0,
  });

export const personRowsQuery = (id: number, month: PayMonth) =>
  queryOptions({
    queryKey: [...HR_KEY, 'person-rows', id, month.year, month.month],
    queryFn: ({ signal }) =>
      api<PersonRows>(
        `/hr/v1/staff/${String(id)}/pay/?year=${String(month.year)}&month=${String(month.month)}`,
        { signal },
      ),
  });

export type Kind = 'kpi' | 'rule';
const PATH: Record<Kind, string> = { kpi: 'kpis', rule: 'pay-rules' };

export const versionsQuery = (kind: Kind, id: number) =>
  queryOptions({
    queryKey: [...HR_KEY, 'versions', kind, id],
    queryFn: ({ signal }) =>
      api<{ versions: (KpiRow & RuleRow)[] }>(`/hr/v1/${PATH[kind]}/${String(id)}/versions/`, {
        signal,
      }),
  });

/** Saves a change: a new row (`id` left out: one person's own version) or a change of `id`. */
export function useSaveChange() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      kind,
      id,
      body,
    }: {
      kind: Kind;
      id: number | null;
      body: Record<string, unknown>;
    }) =>
      id === null
        ? api(`/hr/v1/${PATH[kind]}/`, { method: 'POST', body })
        : api(`/hr/v1/${PATH[kind]}/${String(id)}/`, { method: 'PUT', body }),
    // Every pay page, the staff overview and «من» read these rules.
    onSettled: () => client.invalidateQueries({ queryKey: HR_KEY }),
  });
}
