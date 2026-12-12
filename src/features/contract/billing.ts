import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { APPLICANT_KEY } from '@/lib/applicant/approval';
import { BASE, type Installment, type PaymentStatus } from './api';

/**
 * The customer's money page («مالی», lang `api/applicant/v1/finance.py`): what they paid and what is
 * still due. Amounts are never added across currencies: `totals` has one row per currency.
 */

export interface BillingTotal {
  currency: string | null;
  total: number;
  paid: number;
  /** A receipt the team is reading (part of `remaining`). */
  in_review: number;
  remaining: number;
  /** Due instalments whose date has passed (part of `remaining`). */
  overdue: number;
  count: number;
  paid_count: number;
}

export interface BillingInstallment extends Installment {
  /** Due, and its date has passed. */
  overdue: boolean;
}

export interface BillingRow {
  /** Opens `/payments/<id>`. */
  id: number;
  status: Extract<PaymentStatus, 'paid' | 'review' | 'declined'>;
  method: 'online' | 'receipt' | 'cash' | null;
  labels: string[];
  /** The instalment it paid, if any. */
  installment_id: number | null;
  amount: number;
  currency: string | null;
  created_at: string;
  paid_at: string | null;
  /** The bank's reference of an online payment. */
  ref_id: string | null;
  decline_reason: string | null;
}

export interface BillingHistory {
  history: BillingRow[];
  /** `?before=` of the next page; null on the last. */
  next: number | null;
}

export interface BillingData extends BillingHistory {
  /** Null without a contract (the page then lists purchases only). */
  contract: { number: number; total: number | null; currency: string | null } | null;
  totals: BillingTotal[];
  /** The instalment to pay next: a due one first, else the nearest dated one. */
  next_due: BillingInstallment | null;
  installments: BillingInstallment[];
  /** Wallet credit in tomans, used on the next payment. */
  credit: number;
  /** Unpaid, in review or declined: the `/payments` list. */
  open_payments: number;
}

export const BILLING_KEY = [...APPLICANT_KEY, 'billing'] as const;

export const billingQuery = queryOptions({
  queryKey: BILLING_KEY,
  queryFn: ({ signal }) => api<BillingData>(`${BASE}/finance/`, { signal }),
  staleTime: 30_000,
});

/** The history after the first page (which comes with `billingQuery`), from its `next`. */
export const billingHistoryQuery = (first: number) =>
  infiniteQueryOptions({
    queryKey: [...BILLING_KEY, 'history', first],
    queryFn: ({ pageParam, signal }) =>
      api<BillingHistory>(`${BASE}/finance/history/?before=${String(pageParam)}`, { signal }),
    initialPageParam: first,
    getNextPageParam: (last) => last.next,
    staleTime: 30_000,
  });

/**
 * A due instalment's pay button: its one open invoice (made now when the hourly task hasn't yet).
 * 409 `not_due`, `paid` or `no_wallet` when it can't be paid.
 */
export function usePayInstalment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      api<{ payment_id: number }>(`${BASE}/finance/instalments/${String(id)}/pay/`, {
        method: 'POST',
      }),
    onSettled: () => client.invalidateQueries({ queryKey: BILLING_KEY }),
  });
}
