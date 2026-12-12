import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { SALES_API, SALES_KEY } from '@/lib/sales/api';

/** A cash box a seller can hand an instalment's cash to (lang `instalments/<id>/cash/`). */
export interface InstalmentCashBox {
  id: number;
  name: string;
  holder: string;
  /** ISO 4217, `IRT` for the toman. */
  currency: string;
  /** The seller holds it: handing cash to it is confirmed at once. */
  mine: boolean;
}

/** The cash boxes an instalment's cash can be handed to, the seller's own first. */
export const instalmentCashBoxesQuery = (instalment: number) =>
  queryOptions({
    queryKey: [...SALES_KEY, 'instalment-cash', instalment],
    queryFn: ({ signal }) =>
      api<InstalmentCashBox[]>(`${SALES_API}/instalments/${String(instalment)}/cash/`, { signal }),
  });

/**
 * The seller says they handed the customer's cash to `box`: its holder then confirms it and only
 * then is the instalment paid (a box the seller holds confirms at once).
 */
export function useHandOverCash() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ instalment, box }: { instalment: number; box: number }) =>
      api<{ status: 'paid' | 'review'; payment: number }>(
        `${SALES_API}/instalments/${String(instalment)}/cash/`,
        { method: 'POST', body: { box } },
      ),
    // Not awaited: the sales lists refresh behind it.
    onSuccess: () => void client.invalidateQueries({ queryKey: SALES_KEY }),
  });
}
