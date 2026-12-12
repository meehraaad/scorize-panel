import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { SALES_API } from '@/lib/sales/api';

import { customerKey } from './customer';
import type { Instalment } from './month';

/** finance.Payment.Status, by name. */
export const PAYMENT_STATUSES = [
  'pending',
  'paid',
  'paid_by_receipt',
  'expired',
  'failed',
  'pending_receipt',
  'receipt_declined',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** finance.types.PaymentMethod (0 online, 1 receipt). */
export type PaymentMethod = 'online' | 'receipt';
export const METHOD_CODE: Record<PaymentMethod, number> = { online: 0, receipt: 1 };

export interface PaymentRow {
  id: number;
  /** What it pays for, localized. */
  what: string;
  /** In `currency`, after discounts and credit. */
  amount: number;
  /** The account's currency: ISO 4217, `IRT` for the toman (lang finance phase 2, part 3). */
  currency: string;
  /** The invoice link to text or copy, while it is unpaid. */
  link: string | null;
  /** Which contract instalment it pays (number 0: the prepayment). */
  instalment: { id: number; number: number; count: number } | null;
  /** `cash`: a contract instalment paid in cash (the seller can't change it: lang `change_method`). */
  method: PaymentMethod | 'cash';
  status: PaymentStatus;
  created_at: string;
  lines: { label: string; amount: number }[];
  /** Destination account for card transfers (Payment.wallet). */
  wallet: number;
  /** Bank reference once paid online. */
  reference: string | null;
  receipt: { url: string; uploaded_at: string } | null;
  /** Last time the invoice SMS went out, and whether the customer opened the link since. */
  factor: {
    sent_at: string;
    opened: boolean;
    state?: 'requested' | 'submitted' | 'sent' | 'failed' | null;
  } | null;
  /** The payment page link to share; empty when there is none (card transfers). */
  pay_url: string;
}

/** An instalment of the customer's contract (`customer_instalments`). */
export interface CustomerInstalment extends Instalment {
  /** A receipt of it waits for review. */
  review: boolean;
  /** 0: the prepayment, then 1, 2, … of `count`. */
  number: number;
  count: number;
  currency: string;
  /** Its open invoice (the system makes one when it falls due); null before that or once paid. */
  payment: InstalmentInvoice | null;
}

/** An instalment's open invoice, as the seller sends it. */
export interface InstalmentInvoice {
  id: number;
  status: 'pending' | 'pending_receipt' | 'receipt_declined';
  factor: {
    sent_at: string;
    opened: boolean;
    state?: 'requested' | 'submitted' | 'sent' | 'failed' | null;
  } | null;
  link: string | null;
  /** It may go by SMS: toman only (the SMS says toman); otherwise the link is copied. */
  sms: boolean;
  /**
   * Cash the customer says they handed the seller (declared in their panel): it waits for the seller to
   * put it on a cash box (lang `instalments/<id>/cash/`). Only the customer takes it back.
   */
  cash?: { currency: string; amount: number; at: string } | null;
}

export interface PaymentsData {
  /** Destination accounts for card transfers. */
  /** Sellable accounts, masked: the bank and the card's last 4 digits (lang `tabs.card_wallets`). */
  wallets: { id: number; name: string; bank?: string; tail?: string }[];
  results: PaymentRow[];
  /** The customer's contract instalments, the prepayment first; empty without a contract. */
  instalments: CustomerInstalment[];
  /** The seller may confirm receipts: one they record is paid at once, else it waits for review. */
  confirms_receipts: boolean;
}

/** The customer's payments, newest first, and the destination accounts (S22). */
export const paymentsQuery = (id: number) =>
  queryOptions({
    queryKey: [...customerKey(id), 'payments'],
    queryFn: ({ signal }) =>
      api<PaymentsData>(`${SALES_API}/customers/${String(id)}/payments/`, { signal }),
  });

/** Django's PaymentViewSet (api/user_profile/staff): declining and the method stay there (S23). */
export const staffPayment = (customer: number, payment: number) =>
  `/profile/staff/v1/users/${String(customer)}/payments/${String(payment)}`;

export type PaymentAction =
  | { kind: 'decline'; reason: string }
  | { kind: 'method'; method: PaymentMethod }
  | { kind: 'factor' }
  | { kind: 'wallet'; wallet: number };

/** What the receipt upload accepts (Django checks again, by content). */
export const RECEIPT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;
