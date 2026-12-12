import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { APPLICANT_KEY } from '@/lib/applicant/approval';
import { BASE } from './api';

/** What the online buy answers: the agreement's version to agree to, then the first payment. */
export interface OnlineBuy {
  contract: number;
  payment_id: number | null;
  version: number;
}

/**
 * «ساخت قرارداد و ادامه»: makes the pending contract of the kind (lang `contracts/online/<id>/buy/`).
 * Nothing is active until the person agrees on the contract page and pays. 409 `has_contract`,
 * `has_case`, `open_offer`, `no_price`.
 */
export function useBuySelfApply() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (kind: number) =>
      api<OnlineBuy>(`${BASE}/contracts/online/${String(kind)}/buy/`, {
        method: 'POST',
        body: {},
      }),
    // The access state, the contract tab and the payments all change.
    onSuccess: () => client.invalidateQueries({ queryKey: APPLICANT_KEY }),
  });
}

/** «سؤال دارم»: a new sales lead with the question (lang `self-apply/questions/`). */
export function useAskSelfApply() {
  return useMutation({
    mutationFn: (text: string) =>
      api(`${BASE}/self-apply/questions/`, { method: 'POST', body: { text } }),
  });
}
