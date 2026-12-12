import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Agreement, OfferSigningMethod } from '@/lib/agreement/api';
import { api } from '@/lib/api/client';
import { SALES_API } from '@/lib/sales/api';
import { customerKey } from './customer';

/** The contract agreement desk of a customer (S62): null until the seller sends or submits. */
export const agreementKey = (id: number) => [...customerKey(id), 'agreement'] as const;
const base = (id: number) => `${SALES_API}/customers/${String(id)}/agreement/`;

export const agreementQuery = (id: number) =>
  queryOptions({
    queryKey: agreementKey(id),
    queryFn: ({ signal }) => api<{ agreement: Agreement | null }>(base(id), { signal }),
    select: (data) => data.agreement,
  });

function useAgreementChange<T>(id: number, mutationFn: (variables: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => client.invalidateQueries({ queryKey: agreementKey(id) }),
  });
}

/** The session consultant agrees to a version (409 `stale` when a newer one came meanwhile). */
export const useAgree = (id: number) =>
  useAgreementChange(id, (version: number) =>
    api(`${base(id)}agree/`, { method: 'POST', body: { version } }),
  );

export const useAddRemark = (id: number) =>
  useAgreementChange(id, (body: { version: number; clause: string; text: string }) =>
    api(`${base(id)}remarks/`, { method: 'POST', body }),
  );

/** The seller answers a question or change request. */
export const useAnswerRemark = (id: number) =>
  useAgreementChange(id, ({ remark, text }: { remark: number; text: string }) =>
    api(`${base(id)}remarks/${String(remark)}/answer/`, { method: 'POST', body: { text } }),
  );

/**
 * The seller (or the manager) chooses how the customer signs, for them (lang `SigningView`): the
 * same choice the customer has in their panel. 400 `address` (post without one), 409 `online`
 * (signed by agreeing in the panel) or `signed`.
 */
export const useChooseSigning = (id: number) =>
  useAgreementChange(id, (body: { method: OfferSigningMethod; address: string }) =>
    api(`${base(id)}signing/`, { method: 'POST', body }),
  );

/**
 * The signing code texted to the customer while they sit with the seller, who types it in
 * (`agreement/sign/code/`, behind `ON_SERVER.salesSignCode`). 429 with `Retry-After` when asked
 * too soon.
 */
export function useSellerSignCode(id: number) {
  return useMutation({
    mutationFn: () =>
      api<{ phone: string; seconds: number; resend: number; test_otp?: string }>(
        `${base(id)}sign/code/`,
        { method: 'POST' },
      ),
  });
}

/** Signs with the customer's code (`agreement/sign/`): the contract and its handoff read again. */
export function useSellerSign(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => api(`${base(id)}sign/`, { method: 'POST', body: { code } }),
    // Not awaited: signing moves the card on, and its form closes with the success toast first.
    onSuccess: () => void client.invalidateQueries({ queryKey: customerKey(id) }),
  });
}
