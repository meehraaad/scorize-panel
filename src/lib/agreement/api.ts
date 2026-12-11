/**
 * The contract agreement desk (S62): one version of a contract offer, who has agreed to it, the
 * clauses with what differs, and the questions or change requests on it. The sales panel reads it
 * at `/sales/v1/customers/<user>/agreement/`, the customer at `/applicant/v1/offer/` (only their
 * own remarks). A new version needs everyone's agreement again.
 */
import type { ClauseKind } from '@/lib/contractText';

export type AgreementParty = 'seller' | 'consultant' | 'manager' | 'customer';
export const AGREEMENT_PARTIES: readonly AgreementParty[] = [
  'seller',
  'consultant',
  'manager',
  'customer',
];

export type ClauseChangeKind = 'changed' | 'added' | 'removed';

export interface AgreementClause {
  /** S69: tells clauses without titles apart; versions before have none. */
  key?: string;
  /** S69: an article, a clause or a note (none: an article). */
  kind?: ClauseKind;
  /** Only an article's. */
  title: string;
  text: string;
  /** What differs from the standard contract; null: as the standard. */
  change: ClauseChangeKind | null;
  /** `changed`: the standard text it replaces. */
  base_text: string | null;
  /** Different from the previous version. */
  since_previous: boolean;
  /** Its text in the previous version, when it was different. */
  previous_text: string | null;
}

export interface AgreementRemark {
  id: number;
  version: number;
  /** The clause's title; null: about the whole offer. */
  clause: string | null;
  party: AgreementParty;
  author: string;
  text: string;
  created_at: string;
  answer: string | null;
  answered_at: string | null;
}

export interface Agreement {
  /** SalesOffer.State: `sent`, `submitted` (with the manager), `approved`… */
  state: string;
  version: number;
  amount: number;
  versions: { number: number; created_at: string; author: string }[];
  /** In order; the consultant only when someone else than the seller held the session. */
  parties: { party: AgreementParty; name: string; agreed_at: string | null }[];
  /** The viewer's part; null: a colleague who only reads. */
  you: AgreementParty | null;
  /** Everyone agreed on this version. */
  agreed: boolean;
  /** The offer's terms as text (`key`: services, degree, countries, applies, period, amount…). */
  lines: { key: string; value: string; previous: string | null }[];
  clauses: AgreementClause[];
  remarks: AgreementRemark[];
  /** Remarks on this version still without an answer. */
  open_remarks: number;
  /**
   * The customer's own details (blank names) the seller left empty: the customer fills them in
   * their panel, and the seller asks them to. Absent from an older server.
   */
  customer_missing?: string[];
  /** Only the customer's own reading (`/applicant/v1/offer/`): what they fill or correct themselves. */
  details?: CustomerDetails;
}

/** One blank of the contract about the customer themselves, as they fill it. */
export interface CustomerBlank {
  name: string;
  kind: 'text' | 'number' | 'date';
  /** Needed before the customer agrees. */
  required: boolean;
  /** Holds a national code (ten digits). */
  national_id: boolean;
  /** ISO for a date; '' while empty. */
  value: string;
}

export interface CustomerDetails {
  first_name: string;
  last_name: string;
  blanks: CustomerBlank[];
}

/** Required details still empty: the customer can't agree until they fill them. */
export const missingDetails = (agreement: Agreement) =>
  (agreement.details?.blanks ?? []).filter((row) => row.required && row.value.trim() === '');

export const agreedBy = (agreement: Agreement, party: AgreementParty) =>
  agreement.parties.find((row) => row.party === party)?.agreed_at != null;
