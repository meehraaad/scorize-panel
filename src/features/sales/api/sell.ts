import { useRef } from 'react';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { useUser } from '@/lib/auth/session';
import { SALES_API, SALES_KEY } from '@/lib/sales/api';
import { customerKey } from './customer';
import type { PaymentMethod, PaymentRow, PaymentStatus } from './payments';
import type { ProductCategory } from './purchases';

export interface Product {
  id: number;
  category: ProductCategory;
  title: string;
  /** Localized ("Online or in person", "Delivered in 7 working days"). */
  detail: string;
  /** Toman; 0 = free. */
  price: number;
  /** Consultations: free times to book. */
  slots: { id: number; starts_at: string; consultant: string }[];
}

/** An account a card transfer can go to, without its numbers (`finance.accounts.masked`). */
export interface SaleAccount {
  id: number;
  /** Its nickname («ملت شرکت»): how staff name it. */
  name: string;
  title: string;
  bank: string;
  /** The card's (or IBAN's) last 4 digits. */
  tail: string;
}

export const productsQuery = queryOptions({
  queryKey: [...SALES_KEY, 'products'],
  queryFn: ({ signal }) =>
    api<{ products: Product[]; accounts?: SaleAccount[] }>(`${SALES_API}/products/?compact=1`, {
      signal,
    }),
  staleTime: 5 * 60_000,
});

export const productSlotsQuery = (product: number) =>
  queryOptions({
    queryKey: [...SALES_KEY, 'products', product, 'slots'],
    queryFn: ({ signal }) =>
      api<Product['slots']>(`${SALES_API}/products/${String(product)}/slots/`, { signal }),
    staleTime: 30_000,
  });

/**
 * The seller's price for a basket (lang `finance.pricing.agreed_quote`): the standard total `S`, the
 * agreed total before credit `G` (S when none was given), the credit taken `C = min(credit, G)` when
 * it is on, and what is left to pay `P = G − C`. Integer tomans; the sale stores exactly these.
 */
export interface SaleQuote {
  standard: number;
  agreed: number;
  credit: number;
  payable: number;
  /** The gateway can take `payable` (0 < P < the bank's minimum: transfer only). */
  online_allowed: boolean;
  /** Why not online; `needs_manager`: a free sale (agreed 0) only a sales manager makes. */
  reason: 'paid_by_credit' | 'below_minimum' | 'needs_manager' | null;
}

export interface NewSale {
  products: number[];
  slot?: number;
  /** The agreed invoice total before credit; absent: the standard price. */
  agreed_amount?: number;
  use_credit: boolean;
  method: PaymentMethod;
  /** A card transfer's account (`receipt` only); none: the default one. */
  wallet?: number;
  expected?: Pick<SaleQuote, 'agreed' | 'credit' | 'payable'>;
}

/** What a sale answers, the first time and on a repeated `Idempotency-Key` alike. */
export interface SaleResult {
  payment: number;
  /** `paid`: nothing was left to pay (credit or a zero total). */
  status: PaymentStatus;
  /** The customer's invoice page (`/panel/pay/<token>`), never the bank's. */
  link: string | null;
  amount: number;
  currency: string;
  /** The tab the customer sees first; they can still pick the other one. */
  method: PaymentMethod;
  assigned_account: SaleAccount | null;
  credit: number;
  agreed: number;
  standard: number | null;
  lines: PaymentRow['lines'];
  factor: PaymentRow['factor'];
}

export const saleDetailQuery = (customer: number, id: number) =>
  queryOptions({
    queryKey: [...customerKey(customer), 'sale', id],
    queryFn: ({ signal }) =>
      api<SaleResult>(`${SALES_API}/customers/${String(customer)}/sell/${String(id)}/`, { signal }),
    meta: { persist: false },
  });

export type QuoteInput = Pick<NewSale, 'products' | 'agreed_amount' | 'use_credit'>;

/**
 * The price of a basket at the agreed amount, from the server (the sale uses the same function),
 * cached by its inputs so going back to an earlier one asks nothing and a late answer for an older
 * one never shows for the current one.
 */
export const quoteQuery = (customer: number, input: QuoteInput) =>
  queryOptions({
    queryKey: [
      ...customerKey(customer),
      'quote',
      [...input.products].sort((a, b) => a - b).join(','),
      input.agreed_amount ?? null,
      input.use_credit,
    ],
    queryFn: ({ signal }) =>
      api<SaleQuote>(`${SALES_API}/customers/${String(customer)}/sell/quote/`, {
        method: 'POST',
        body: input,
        signal,
      }),
    staleTime: 60_000,
    retry: false,
  });

/**
 * Creates the unpaid invoice in the customer's name and texts them its link (S30); nothing is paid
 * here, the customer pays from the link. Each sale carries one `Idempotency-Key` until it succeeds,
 * so a double click or a retry after a lost answer makes one sale and one SMS (Django answers the
 * first sale again).
 */
export function useSell(customer: number) {
  const client = useQueryClient();
  const seller = useUser();
  const attempts = useRef(new Map<string, string>());
  const attempt = (sale: NewSale) =>
    `scorize.sale.${String(seller.id)}.${String(customer)}.${JSON.stringify(sale)}`;
  return useMutation({
    mutationFn: (sale: NewSale) => {
      const storageKey = attempt(sale);
      let key = attempts.current.get(storageKey) ?? crypto.randomUUID();
      try {
        key = sessionStorage.getItem(storageKey) ?? key;
        sessionStorage.setItem(storageKey, key);
      } catch {
        // A browser may deny session storage.
      }
      attempts.current.set(storageKey, key);
      return api<SaleResult>(`${SALES_API}/customers/${String(customer)}/sell/`, {
        method: 'POST',
        body: sale,
        headers: { 'Idempotency-Key': key },
      });
    },
    onSuccess: (result, sale) => {
      attempts.current.delete(attempt(sale));
      try {
        sessionStorage.removeItem(attempt(sale));
      } catch {
        // A browser may deny session storage.
      }
      client.setQueryData(saleDetailQuery(customer, result.payment).queryKey, result);
      // The sale changed the payments, the purchases and the customer's credit: nothing else.
      return Promise.all([
        client.invalidateQueries({ queryKey: customerKey(customer), exact: true }),
        client.invalidateQueries({ queryKey: [...customerKey(customer), 'payments'] }),
        client.invalidateQueries({ queryKey: [...customerKey(customer), 'purchases'] }),
      ]);
    },
  });
}
