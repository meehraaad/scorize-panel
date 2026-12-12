import type { ContractDocument } from '@/lib/sales/contractDocument';
import { queryOptions } from '@tanstack/react-query';
import { ApiError, api } from '@/lib/api/client';
import type { Agreement } from '@/lib/agreement/api';
import type { ContractFeature } from '@/lib/applicant/access';
import { APPLICANT_KEY, type Degree } from '@/lib/applicant/approval';

/**
 * "Contract & payment" of the applicant panel and the payment page (one invoice: an instalment or
 * a services purchase). Shapes: docs/backend-changes.md H22–H27.
 */

export type { ContractFeature };

/**
 * - `paid`: settled (online, or a receipt the sales team accepted)
 * - `due`: payable now (its date came, or its condition was met)
 * - `review`: a receipt was uploaded and waits for the sales team
 * - `upcoming`: not payable yet
 */
export type InstallmentStatus = 'paid' | 'due' | 'review' | 'upcoming';

export interface Installment {
  id: number;
  /** 0: the prepayment, then 1, 2, … */
  number: number;
  /** In `currency`. */
  amount: number;
  /** ISO 4217, or `IRT` for the toman; many contracts are priced in euros. */
  currency: string | null;
  status: InstallmentStatus;
  /** A fixed date to pay by; null when it depends on a step (`condition`). */
  due_date: string | null;
  /** When it falls due, written by staff ("after the first admission"). */
  condition: string | null;
  /** What happened that made it due, written by staff ("TU Munich admission recorded"). */
  note: string | null;
  paid_at: string | null;
  /** The invoice to pay it with (payment page); null while it isn't payable. */
  payment_id: number | null;
}

/** The applicant's details the team needs for university and embassy forms. */
export const PROFILE_FIELDS = [
  'file_id',
  'name',
  'email',
  'phone',
  'national_id',
  'birth_date',
  'passport_name',
  'postal_code',
  'home_phone',
  'address_en',
  'relative_name',
  'relative_phone',
  'relative_email',
] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];

export interface ContractFile {
  id: number;
  /** contract: the signed scan; customer_form: customer conditions form; terms: rules accepted. */
  kind: 'contract' | 'customer_form' | 'terms';
  url: string;
  /** PDF, HTML. */
  ext: string;
  /** Signed / issued / accepted on. */
  date: string;
}

export interface ContractData {
  /** Contract number (as on the paper contract). */
  number: number;
  holder: string;
  /** `turkey`: the free Turkey programme (no instalments, a pledge signed by SMS code). */
  kind: 'standard' | 'turkey';
  /** `pending`: approved, waiting for its prepayment and supervisor (S46). */
  status: 'active' | 'ended' | 'pending';
  /**
   * While `pending`: what is done of its start, each on its own (lang `handoff_steps`): agreed
   * online, signed in person (the scan is with the team), prepayment paid. Null otherwise; absent
   * from a server older than plan 6.
   */
  steps?: { agreed: boolean; signed: boolean; prepaid: boolean } | null;
  features: ContractFeature[];
  /** Localized by the server (Accept-Language). */
  countries: string[];
  degrees: Degree[];
  applies_total: number;
  /** Toman; null for a free contract. */
  total_amount: number | null;
  /** Of `total_amount`: ISO 4217, or `IRT` for the toman. */
  currency: string | null;
  start_date: string;
  end_date: string;
  /** Turkey: when the pledge was signed with the SMS code. */
  pledge_signed_at: string | null;
  installments: Installment[];
  /** The contract's text as approved for this case (S52); empty for older contracts. */
  /** S69: articles, clauses and notes, numbered by their order (none: an article, before S69). */
  clauses: TextClause[];
  profile: Record<ProfileField, string | null>;
  /** Fields the applicant may change (the rest are set by the team or the account). */
  editable: ProfileField[];
  files: ContractFile[];
  /** The consultant who follows up instalments. */
  consultant: string | null;
}

import type { PaymentStatus } from '@/lib/applicant/publicInvoice';
import type { TextClause } from '@/lib/contractText';

export type { PaymentStatus };

export type PaymentItemKind =
  | 'consultation'
  | 'writing'
  | 'campaign'
  | 'package'
  | 'webinar'
  | 'service'
  | 'lottery'
  | 'instalment'
  | 'other';

/** One line of the invoice and how its price came about (PAY6). */
export interface PaymentItem {
  /** Its invoice (null for an instalment); `removable`: can be taken out of the cart now. */
  id: number | null;
  removable: boolean;
  label: string;
  /** A session's start (ISO), when the item has one. */
  note: string | null;
  kind: PaymentItemKind;
  /** Its page in the panel, once bought. */
  href: string | null;
  /** The list price, then after the admin's discount (null: none). */
  price: number;
  discounted_price: number | null;
  /** What the discount code took off, the wallet credit it used and its tax. */
  code_discount: number;
  credit: number;
  tax: number;
  /** What is left to pay for it. */
  amount: number;
}

export interface PaymentData {
  id: number;
  status: PaymentStatus;
  /** How it was (or is being) paid; null before the applicant chose. */
  method: 'online' | 'receipt' | 'cash' | null;
  /** The instalment it settles, when it is one (back link goes to the contract). */
  installment: number | null;
  items: PaymentItem[];
  /** Sum of the items, credit used, and what is left to pay, in `currency`. */
  total: number;
  /** Sum of the list prices, the admin's discounts, the code (null: none) and the tax. */
  original: number;
  admin_discount: number;
  code: { code: string; discount: number } | null;
  tax: number;
  credit_used: number;
  /** Raised to the bank's minimum, or a price the seller set (negative: lower); not the transfer's tail. */
  adjustment: number;
  amount: number;
  /** The receiving account's currency: ISO 4217, or `IRT` for the toman. */
  currency: string | null;
  created_at: string;
  /** When an unpaid invoice expires; null: it doesn't. */
  expires_at: string | null;
  paid_at: string | null;
  /** The bank's reference, once paid online. */
  ref_id: string | null;
  seller: string | null;
  /** The uploaded receipt, while one is waiting or was declined. */
  receipt: { url: string; uploaded_at: string } | null;
  /** Why the sales team declined the receipt. */
  decline_reason: string | null;
  /**
   * Where to transfer for a receipt payment (from the server, never hard-coded here): always an
   * account in the invoice's own currency. No card and no IBAN: none takes transfers yet.
   */
  bank: {
    card: string;
    iban: string;
    holder: string;
    /** The bank's name, from the card or IBAN (lang finance phase 1; older answers lack it). */
    bank?: string;
    /** When finance moved this invoice to this account (its old one was closed); null: never. */
    changed_at?: string | null;
    /**
     * 6 digits to write in the transfer's description: the bank's SMS carries it back, so the
     * payment is found even when others have the same amount (lang finance phase 2, part 4). Null
     * or missing: this account's bank doesn't send it, so nothing is asked.
     */
    code?: string | null;
  };
  /** A transfer receipt can be sent now (an invoice started online, on an account with a card, too). */
  receipt_allowed: boolean;
  /** The bank gateway can take it now (`online/`): toman, unpaid, at least the bank's minimum. */
  online_allowed: boolean;
  /** The tab the seller chose to show first; null: the person's own purchase. Both stay open. */
  preferred_method: 'online' | 'receipt' | 'cash' | null;
  /** A contract instalment can be paid in cash to a cash box's holder now (`cash/`). */
  cash_allowed: boolean;
  /**
   * A cash payment: what was handed over and who it waits for. `seller`: the customer said they handed it to their
   * seller, who puts it on a cash box; `holder`: that box's holder confirms it. Null for any other way.
   */
  cash: {
    stage: 'seller' | 'holder';
    holder: string;
    currency: string | null;
    amount: number;
    at: string | null;
  } | null;
  /** Who the customer says they hand cash to: the invoice's seller, else the contract's. */
  cash_seller?: string | null;
  /**
   * A foreign instalment priced in tomans at today's rate, so the bank and card transfer take it:
   * its own currency and amount, and the rate (tomans for one); null otherwise.
   */
  exchange: { currency: string; amount: number; rate: number | null; at: string | null } | null;
  /**
   * The card transfer's own tail (1–999 tomans), already in `amount`; 0: none. The person transfers
   * exactly `amount` and the bank's SMS settles it, no receipt needed (lang `finance/card_transfer.py`).
   */
  transfer_extra: number;
  /** A card transfer with its own amount can start (`transfer/`): unpaid, toman, an account with a card. */
  transfer_allowed: boolean;
  /** An instalment's contract, with every instalment (the same list as the contract page). */
  contract: InvoiceContract | null;
  /** The code and the credit can change: unpaid, made by the person, not at the bank yet. */
  editable: boolean;
  /** The wallet's credit now (for the switch); null when it can't change. */
  wallet: number | null;
  use_credit: boolean;
  /** Toman purchases give this back to the wallet once paid. */
  reward: number;
  /** How an expired or failed one is bought again: a new invoice, from the seller, or its page. */
  renew: 'self' | 'seller' | 'rebook' | null;
  /** The open to-dos the purchase left (ids in the activities list). */
  activities: number[];
  /** Its public link: `/pay/<token>`. */
  token: string;
}

/** The contract an instalment's invoice belongs to (lang finance phase 2, part 3). */
export interface InvoiceContract {
  number: number | null;
  currency: string | null;
  /** Null when the instalments are in more than one currency (never added together). */
  total: number | null;
  paid_count: number;
  count: number;
  instalments: Installment[];
  /**
   * Where the contract itself stands, shown beside the instalments (paying never waits for it):
   * its text agreed online, signed in person (the scan is with the team). Absent from an older server.
   */
  steps?: { agreed: boolean; signed: boolean } | null;
}

/**
 * A card transfer with its own amount can start: every instalment with a card to pay into takes it
 * (no flag asked), any other invoice when Django says so (`transfer_allowed`).
 */
export const canTransfer = (payment: PaymentData) =>
  payment.transfer_allowed || (payment.installment !== null && Boolean(payment.bank.card));

/** An account in the invoice's currency takes transfers (a card or an IBAN to show). */
export const hasAccount = (payment: PaymentData) => Boolean(payment.bank.card || payment.bank.iban);

/** One open payment in the list (PAY7). */
export interface OpenPayment {
  id: number;
  status: PaymentStatus;
  labels: string[];
  installment: boolean;
  amount: number;
  currency: string | null;
  created_at: string;
  expires_at: string | null;
  due_date: string | null;
  seller: string | null;
}

export type { PublicInvoice } from '@/lib/applicant/publicInvoice';
export { publicInvoiceQuery } from '@/lib/applicant/publicInvoice';

export type DiscountResult = 'ok' | 'invalid' | 'expired' | 'used' | 'maxed' | 'not_for_items';

/** What the receipt upload accepts. The server checks again. */
export const RECEIPT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;

export const BASE = '/applicant/v1';

export const contractQuery = queryOptions({
  queryKey: [...APPLICANT_KEY, 'contract'],
  queryFn: async ({ signal }): Promise<ContractData | null> => {
    try {
      return await api<ContractData>(`${BASE}/contract/`, { signal });
    } catch (error) {
      // No applicant file yet (no contract).
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },
  staleTime: 60_000,
});

/** A seller opening their customer's invoice by its page: the public link's token, to show its preview. */
export interface StaffPreview {
  preview: string;
}

const previewOf = (body: unknown): StaffPreview | null => {
  if (typeof body !== 'object' || body === null) return null;
  const { code, token } = body as { code?: unknown; token?: unknown };
  return code === 'staff_preview' && typeof token === 'string' ? { preview: token } : null;
};

/**
 * One invoice; null when it doesn't exist or isn't the applicant's (lang answers 404 either way).
 * A seller opening their customer's gets its public token instead (403 `staff_preview`).
 */
export const paymentQuery = (id: number) =>
  queryOptions({
    queryKey: [...APPLICANT_KEY, 'payment', id],
    queryFn: async ({ signal }): Promise<PaymentData | StaffPreview | null> => {
      try {
        return await api<PaymentData>(`${BASE}/payments/${String(id)}/`, { signal });
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        const preview = error instanceof ApiError && error.status === 403 && previewOf(error.body);
        if (preview) return preview;
        throw error;
      }
    },
    staleTime: 30_000,
  });

/** What an instalment's cash comes to in one currency: the contract's own, or tomans at today's rate. */
export interface CashPrice {
  currency: string;
  amount: number;
}

/** The currencies an instalment's cash can be handed over in, and the amount in each (`cash/`). */
export const cashPricesQuery = (id: number) =>
  queryOptions({
    queryKey: [...APPLICANT_KEY, 'payment', id, 'cash'],
    queryFn: ({ signal }) =>
      api<CashPrice[]>(`${BASE}/payments/${String(id)}/cash/?currencies=1`, { signal }),
  });

/** The person's open payments: unpaid, a receipt in review or declined (PAY7). */
export const openPaymentsQuery = queryOptions({
  queryKey: [...APPLICANT_KEY, 'payments', 'open'],
  queryFn: ({ signal }) => api<OpenPayment[]>(`${BASE}/payments/?open=1`, { signal }),
  staleTime: 30_000,
});

/** A campaign to register for in the panel (PAY10). */
export interface CampaignData {
  id: number;
  slug: string;
  title: string;
  description: string;
  /** Today's price after the admin's discount (0: free), and the price before it. */
  price: number;
  old_price: number | null;
  /** The background form before payment, after it, or none. */
  form_stage: 'before' | 'after' | null;
  wizard: 'personal' | 'basic' | 'downgrade' | null;
  /** null: no limit. */
  seats_left: number | null;
  form_complete: boolean;
  registration: { id: number; status: 'unpaid' | 'review' | 'paid'; payment_id: number } | null;
}

/** An open campaign by its slug; null when it is closed or unknown. */
export const campaignQuery = (slug: string) =>
  queryOptions({
    queryKey: [...APPLICANT_KEY, 'campaign', slug],
    queryFn: async ({ signal }): Promise<CampaignData | null> => {
      try {
        return await api<CampaignData>(`${BASE}/campaigns/${encodeURIComponent(slug)}/`, {
          signal,
        });
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    staleTime: 30_000,
  });

/** The contract offer waiting for the customer's agreement (S62); null when there is none. */
/** The offer's contract as it prints (the sales sheet), for the customer's PDF. */
export const offerDocumentQuery = queryOptions({
  queryKey: [...APPLICANT_KEY, 'offer', 'document'],
  queryFn: ({ signal }) => api<ContractDocument>(`${BASE}/offer/document/`, { signal }),
});

export const offerAgreementQuery = queryOptions({
  queryKey: [...APPLICANT_KEY, 'offer'],
  queryFn: ({ signal }) =>
    api<{ agreement: Agreement | null }>(`${BASE}/offer/`, { signal }).then(
      (data) => data.agreement,
    ),
});
