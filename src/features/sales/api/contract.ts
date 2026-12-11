import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { SALES_API } from '@/lib/sales/api';

import { customerKey } from './customer';

/**
 * The approved contract's handoff (docs/backend-changes.md S43–S45): signed on paper, the scan
 * uploaded here, the prepayment paid, then a manager hands the case to a supervisor.
 * `signing` → `payment` → `supervisor` (waiting for the manager) → `active`.
 */
export type HandoffState = 'signing' | 'payment' | 'supervisor' | 'active';
export const HANDOFF_STEPS: readonly HandoffState[] = [
  'signing',
  'payment',
  'supervisor',
  'active',
];

/**
 * What is done of a case's start, each on its own (lang `handoff_steps`): the customer agreed online
 * to the approved version (shown, never required: it is signed in person), the signed scan is
 * uploaded, the prepayment is paid (or there is none).
 */
export interface HandoffSteps {
  agreed: boolean;
  signed: boolean;
  prepaid: boolean;
}

export interface ContractScan {
  id: number;
  url: string;
  uploaded_at: string;
}

export interface Prepayment {
  payment_id: number;
  /** In `currency`. */
  amount: number;
  /** S74: ISO code of the money the amounts are in; absent: IRT (toman). */
  currency?: string;
  status: 'unpaid' | 'review' | 'declined' | 'paid';
}

export interface HandoffContract {
  id: number;
  /** The applicant file. */
  case: number;
  state: HandoffState;
  /** What is done of its start, each on its own; absent from a server older than plan 6. */
  steps?: HandoffSteps;
  scans: ContractScan[];
  prepayment: Prepayment | null;
  instalments: number;
  /** Names, once the case started. */
  supervisors: string[];
}

export const SCAN_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const MAX_SCAN_BYTES = 10 * 1024 * 1024;

export const handoffQuery = (id: number) =>
  queryOptions({
    queryKey: [...customerKey(id), 'contract'],
    queryFn: ({ signal }) =>
      api<{ contract: HandoffContract | null }>(`${SALES_API}/customers/${String(id)}/contract/`, {
        signal,
      }),
  });

/** One page of the signed contract, or the whole file. */
export type { ContractDocument } from '@/lib/sales/contractDocument';
import type { ContractDocument } from '@/lib/sales/contractDocument';

export const contractDocumentQuery = (id: number) =>
  queryOptions({
    queryKey: [...customerKey(id), 'contract', 'document'],
    queryFn: ({ signal }) =>
      api<ContractDocument>(`${SALES_API}/customers/${String(id)}/contract/document/`, { signal }),
  });
