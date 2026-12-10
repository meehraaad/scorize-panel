import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import type { Degree } from '@/lib/applicant/approval';
import { SUPERVISOR_API, SUPERVISOR_KEY } from './common';
import type { UnassignedServices } from './services';

/**
 * New cases waiting for a supervisor (docs/backend-changes.md SV18–SV20), for managers with
 * `can_assign_supervisor`. Assigning starts the case: the contract becomes active. Cancelling one
 * that won't start rejects the contract (409 while the prepayment is paid or its receipt in review:
 * that is refunded in Django's admin).
 */
export const ASSIGN_PERMISSION = 'can_assign_supervisor';

export interface HandoffCase {
  /** The applicant file. */
  case: number;
  name: string;
  phone: string | null;
  seller: string;
  approved_at: string | null;
  features: ('admission' | 'writing' | 'visa')[];
  countries: string[];
  degrees: Degree[];
  /** In `currency`. */
  amount: number;
  /** ISO 4217, IRT for the toman; absent from a server older than plan 6 (toman). */
  currency?: string;
  /** Ready to assign at `supervisor`: signed and prepaid. */
  state: 'signing' | 'payment' | 'supervisor';
  /** Each on its own; `agreed` is shown, never required (signed in person). Absent: older server. */
  steps?: { agreed: boolean; signed: boolean; prepaid: boolean };
  scans: { id: number; url: string; uploaded_at: string }[];
  prepayment: {
    payment_id: number;
    amount: number;
    status: 'unpaid' | 'review' | 'declined' | 'paid';
  } | null;
  /** SupportStaff id the server suggests (the contract's countries, fewest active cases). */
  suggested: number | null;
}

export interface HandoffSupervisor {
  id: number;
  name: string;
  /** Active cases. */
  active: number;
  countries: string[];
}

export interface HandoffsData {
  results: HandoffCase[];
  supervisors: HandoffSupervisor[];
  /** Open services nobody owns (SVC2); null while switched off, missing from an older Django. */
  unassigned_services?: UnassignedServices | null;
}

export const handoffsQuery = queryOptions({
  queryKey: [...SUPERVISOR_KEY, 'handoffs'],
  queryFn: ({ signal }) => api<HandoffsData>(`${SUPERVISOR_API}/handoffs/`, { signal }),
});

export function useCancelHandoff() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      api(`${SUPERVISOR_API}/handoffs/${String(id)}/cancel/`, { method: 'POST', body: { reason } }),
    onSuccess: () => client.invalidateQueries({ queryKey: SUPERVISOR_KEY }),
  });
}

export function useAssignSupervisor() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, supervisor }: { id: number; supervisor: number }) =>
      api(`${SUPERVISOR_API}/handoffs/${String(id)}/`, { method: 'POST', body: { supervisor } }),
    onSuccess: () => client.invalidateQueries({ queryKey: SUPERVISOR_KEY }),
  });
}
