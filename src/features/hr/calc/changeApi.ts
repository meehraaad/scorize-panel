import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { HR_KEY } from '../api';
import type { Kpi, PayMonth, PayRule } from '../pay/api';

/**
 * Changing one KPI or rule from a person's «حقوق و محاسبه» (lang PR 465, `api/hr/v1/kpi.py`). A
 * row carries the months it is in force (`starts`/`ends`, "YYYY-MM"), the group row it stands in
 * for, for one person (`replaces`), why (`reason`) and its first version (`line`). A paid month
 * never changes: Django refuses a start or end in one (400).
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
  kpis: KpiRow[];
  rules: RuleRow[];
}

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
