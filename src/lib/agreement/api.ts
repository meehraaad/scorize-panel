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

/** A detail the customer gives about themselves on the desk (lang `api/applicant/v1/agreement.py`). */
export type OfferDetailField =
  | 'first_name'
  | 'last_name'
  | 'father_name'
  | 'national_id'
  | 'address'
  | 'language_score'
  | 'language_deadline';

/**
 * The customer's details on their offer (the customer's side only): their name, father's name,
 * national code and address fill the contract's blanks about them; the language score and its date
 * are the offer's. `needed`: what agreeing waits for; `missing`: those still empty.
 */
export type OfferDetails = Record<Exclude<OfferDetailField, 'language_deadline'>, string> & {
  /** ISO date; null when not set. */
  language_deadline: string | null;
  needed: OfferDetailField[];
  missing: OfferDetailField[];
};

/** How the customer signs (lang `api/applicant/v1/signing.py`): on paper in the office, by post, or with a texted code. */
export type OfferSigningMethod = 'office' | 'post' | 'otp';

export interface OfferSigning {
  /** Empty when the kind is signed online: the customer's «موافقم» is the signature. */
  options: OfferSigningMethod[];
  method: OfferSigningMethod | null;
  /** Where the paper goes, by post. */
  address: string;
  /** Signed with the code (ISO), else null. */
  signed_at: string | null;
  emailed_at: string | null;
  /** The masked phone the code goes to. */
  phone: string | null;
  /** Where the signed contract is emailed (their account's, until they sign). */
  email: string;
  /** A code may be asked for now: the offer is approved and they agreed. */
  can_sign: boolean;
}

/** One instalment of the offer; the first (`number` 0) is the prepayment. */
export interface OfferInstalment {
  id: number;
  number: number;
  amount: number;
  /** ISO date, when it is due on a day. */
  due_date: string | null;
  /** When it is due on an event («پذیرش»…); both null: at signing. */
  condition: string | null;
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
   * The blanks about the customer (names) the seller left empty: the customer fills them in their
   * panel, and the seller asks them to. Absent from an older server.
   */
  customer_missing?: string[];
  /** The customer's side only (servers before it send none). */
  details?: OfferDetails;
  /** How the customer signs: on the customer's side, and on the seller's, who may choose for them. */
  signing?: OfferSigning;
  instalments?: OfferInstalment[];
  /** Django's currency code (`IRT`: toman). */
  currency?: string;
  /** Whom the customer calls with a question: the office's phone, their seller and extension. */
  contact?: { phone: string; seller: string; extension: string | null };
}

export const agreedBy = (agreement: Agreement, party: AgreementParty) =>
  agreement.parties.find((row) => row.party === party)?.agreed_at != null;
