import type { AgreementParty } from '@/lib/agreement/api';
import type { TextClause } from '@/lib/contractText';
import type { Degree } from './api';

/** S52: the approved contract as it is printed and signed. */
export interface ContractDocument {
  /** Null before the manager approves: an offer's contract read as a preview (S68). */
  number: number | null;
  /** The applicant file number; null before approval. */
  file_id: string | null;
  approved_at: string | null;
  /** Not approved yet: a preview (S68). */
  draft?: boolean;
  /** S74: ISO code of the money the amounts are in; absent: IRT (toman). */
  currency?: string;
  /** The kind of contract (S68), e.g. "اپلای رایگان ترکیه"; empty for the standard one. */
  template?: string;
  customer: { name: string; national_code: string | null; phone: string | null; email: string };
  seller: string;
  features: ('admission' | 'writing' | 'visa')[];
  degrees: Degree[];
  /** Localized by the server. */
  countries: string[];
  applies: number;
  start_date: string;
  end_date: string;
  months: number;
  language_score: string;
  language_deadline: string | null;
  /** Toman. */
  amount: number;
  /** The prepayment first (number 0); `condition` localized by the server. Empty: a free contract. */
  installments: {
    id: number;
    number: number;
    amount: number;
    due_date: string | null;
    condition: string | null;
  }[];
  /**
   * The contract's text as approved: the standard clauses with this customer's changes, as
   * articles, clauses and notes with their variables filled (S69).
   */
  clauses: TextClause[];
  /**
   * Who agreed online on the approved version (S62), and the clauses written for this customer
   * (titles); null for a contract made before the agreement desk.
   */
  agreement?: {
    version: number;
    changed: string[];
    parties: { party: AgreementParty; name: string; agreed_at: string }[];
  } | null;
}
