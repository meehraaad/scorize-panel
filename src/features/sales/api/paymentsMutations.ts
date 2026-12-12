import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { SALES_API, SALES_KEY } from '@/lib/sales/api';
import { customerKey } from './customer';
import { uploadFile, type UploadMessages } from '@/lib/upload';
import { METHOD_CODE, staffPayment, type InstalmentTransfer, type PaymentAction } from './payments';

/**
 * The mutations of `./payments`, apart from its queries: the routes' page data imports those, so
 * this code stays out of the first load and comes with the pages that change something.
 */
/**
 * What a seller does to an invoice: decline a receipt (with an optional reason the customer sees), change the method, text the invoice link
 * (S24) or change the destination account (S25).
 * Confirming a receipt: useConfirmReceipt (lib/sales).
 */
export function usePaymentAction(customer: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ payment, action }: { payment: number; action: PaymentAction }) => {
      switch (action.kind) {
        case 'decline':
          return api(`${staffPayment(customer, payment)}/decline_receipt/`, {
            method: 'PATCH',
            body: { reason: action.reason },
          });
        case 'method':
          return api(
            `${staffPayment(customer, payment)}/change_method/${String(METHOD_CODE[action.method])}/`,
            { method: 'PATCH' },
          );
        case 'factor':
          return api(`${SALES_API}/payments/${String(payment)}/factor/`, { method: 'POST' });
        case 'wallet':
          return api(`${SALES_API}/payments/${String(payment)}/`, {
            method: 'PATCH',
            body: { wallet: action.wallet },
          });
      }
    },
    // Not awaited: the action is done when Django answers; the sales lists refresh behind it.
    onSuccess: () => void client.invalidateQueries({ queryKey: SALES_KEY }),
  });
}

/**
 * A receipt the customer sent the seller (by phone or a messenger), recorded on an instalment of their contract: paid
 * at once when the seller confirms receipts, else it waits for review. `wallet`: the card account it went to.
 */
export function useInstalmentReceipt() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      instalment,
      file,
      wallet,
      messages,
    }: {
      instalment: number;
      file: File;
      wallet: number | null;
      messages?: UploadMessages;
    }) => {
      const body = new FormData();
      body.append('receipt', file);
      if (wallet !== null) body.append('wallet', String(wallet));
      return uploadFile<{ status: 'paid' | 'review'; payment: number }>(
        `${SALES_API}/instalments/${String(instalment)}/receipt/`,
        body,
        file,
        messages,
      );
    },
    // Not awaited: the action is done when Django answers; the sales lists refresh behind it.
    onSuccess: () => void client.invalidateQueries({ queryKey: SALES_KEY }),
  });
}

/**
 * Sends an instalment's invoice (lang `instalments/<id>/invoice/`): made now if the hourly task
 * hasn't yet, then texted when it is in toman (`sent`); another currency's link is copied instead.
 */
export function useInstalmentInvoice(customer: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (instalment: number) =>
      api<{ payment: { id: number; link: string | null }; sent: boolean }>(
        `${SALES_API}/instalments/${String(instalment)}/invoice/`,
        { method: 'POST' },
      ),
    // Not awaited: the action is done when Django answers. Only this customer's pages change.
    onSuccess: () => void client.invalidateQueries({ queryKey: customerKey(customer) }),
  });
}

/**
 * The seller hands an instalment's cash to a cash box (lang `instalments/<id>/cash/`): its holder gets
 * a task and confirms it (`review`); a box the seller holds is confirmed at once (`paid`). 409
 * `paid`, `in_review`, `box`, `currency`, `no_wallet`.
 */
export function useInstalmentCash() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ instalment, box }: { instalment: number; box: number }) =>
      api<{ status: 'paid' | 'review'; payment: number }>(
        `${SALES_API}/instalments/${String(instalment)}/cash/`,
        { method: 'POST', body: { box } },
      ),
    onSuccess: () => void client.invalidateQueries({ queryKey: SALES_KEY }),
  });
}

/**
 * An exact amount for one card transfer to `wallet` (`instalments/<id>/transfer/`, behind
 * `ON_SERVER.instalmentShortcut`): the customer transfers exactly that, and the bank's SMS of it
 * pays the instalment while it is watched (two days).
 */
export function useInstalmentShortcut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ instalment, wallet }: { instalment: number; wallet: number }) =>
      api<InstalmentTransfer>(`${SALES_API}/instalments/${String(instalment)}/transfer/`, {
        method: 'POST',
        body: { wallet },
      }),
    onSuccess: () => void client.invalidateQueries({ queryKey: SALES_KEY }),
  });
}
