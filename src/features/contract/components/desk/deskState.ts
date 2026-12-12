import { agreedBy, type Agreement, type AgreementParty } from '@/lib/agreement/api';
import { kindOf, numberClauses, type ClauseNumber } from '@/lib/contractText';

/**
 * Where the customer stands on the desk (canvas «قرارداد روی میز (حالت ۲)», its «مرحله» tweak):
 * - `review`: their question on this version waits for an answer, so agreeing is locked
 * - `details`: their details the contract needs (name, father's name…) aren't all filled yet
 * - `turn`: they can agree (the others may still be reading)
 * - `mine`: they agreed, someone else hasn't yet
 * - `done`: every party agreed on this version
 */
export type DeskStage = 'review' | 'details' | 'turn' | 'mine' | 'done';

export function deskStage(agreement: Agreement): DeskStage {
  if (agreement.agreed) return 'done';
  if (agreedBy(agreement, 'customer')) return 'mine';
  if (agreement.open_remarks > 0) return 'review';
  return agreement.details?.missing.length ? 'details' : 'turn';
}

/** One party's seal: agreed, still reading, or the customer's turn. */
export type SealState = 'done' | 'reading' | 'turn';

export interface Seal {
  party: AgreementParty;
  name: string;
  state: SealState;
  agreedAt: string | null;
}

export function sealsOf(agreement: Agreement, stage: DeskStage): Seal[] {
  return agreement.parties.map((row) => ({
    party: row.party,
    name: row.name,
    agreedAt: row.agreed_at,
    state: row.agreed_at
      ? 'done'
      : row.party === 'customer' && stage !== 'review'
        ? 'turn'
        : 'reading',
  }));
}

/** What changed since the version before: its terms and its clauses (none on the first version). */
export const changesSincePrevious = (agreement: Agreement) =>
  agreement.version > 1
    ? agreement.lines.filter((line) => line.previous !== null).length +
      agreement.clauses.filter((clause) => clause.since_previous).length
    : 0;

type Clause = Agreement['clauses'][number];

/** One article of the whole contract with its clauses and notes, as the contract numbers them. */
export interface ArticleGroup {
  /** The article itself; null for clauses written before the first article. */
  article: Clause | null;
  number: ClauseNumber | null;
  rows: { clause: Clause; number: ClauseNumber }[];
  /** Something in it was written for this customer. */
  mine: boolean;
}

export function articlesOf(clauses: Clause[]): ArticleGroup[] {
  const kept = clauses.filter((clause) => clause.change !== 'removed');
  const numbers = numberClauses(kept);
  const groups: ArticleGroup[] = [];
  kept.forEach((clause, index) => {
    const number = numbers[index];
    if (!number) return;
    const last = groups.at(-1);
    if (kindOf(clause) === 'article' || !last) {
      const article = kindOf(clause) === 'article';
      groups.push({
        article: article ? clause : null,
        number: article ? number : null,
        rows: article ? [] : [{ clause, number }],
        mine: clause.change !== null,
      });
      return;
    }
    last.rows.push({ clause, number });
    if (clause.change !== null) last.mine = true;
  });
  return groups;
}

/** The prepayment of a contract waiting to start (`access.prepayment`), as far as the next step needs it. */
export interface PrepaymentState {
  payment_id: number;
  status: 'unpaid' | 'review' | 'declined' | 'paid';
}

/**
 * The customer's one next step before the case starts, in the order the contract asks for them:
 * fill the details it needs, wait for the answer to their question, agree, sign (choose how, or
 * sign with the texted code once it may be asked for), then pay the first instalment. Agreeing,
 * signing on paper and paying don't wait for each other, so a paper signature still to come at
 * the office (or by post) doesn't hold the payment back. `wait`: nothing is theirs to do now.
 */
export type NextStep =
  | { kind: 'details' }
  | { kind: 'review' }
  | { kind: 'agree' }
  | { kind: 'sign' }
  | { kind: 'pay'; payment: number; again: boolean }
  | { kind: 'paying'; payment: number }
  | { kind: 'wait' };

export function nextStep(
  agreement: Agreement | null,
  prepayment: PrepaymentState | null,
): NextStep {
  if (agreement) {
    const stage = deskStage(agreement);
    if (stage === 'details') return { kind: 'details' };
    if (stage === 'review') return { kind: 'review' };
    if (stage === 'turn') return { kind: 'agree' };
    const signing = agreement.signing;
    if (signing?.options.length && !signing.signed_at) {
      // Not chosen yet, or the code may be asked for now: the signing section is the step.
      if (signing.method === null || (signing.method === 'otp' && signing.can_sign))
        return { kind: 'sign' };
    }
  }
  if (prepayment?.status === 'unpaid' || prepayment?.status === 'declined')
    return {
      kind: 'pay',
      payment: prepayment.payment_id,
      again: prepayment.status === 'declined',
    };
  if (prepayment?.status === 'review') return { kind: 'paying', payment: prepayment.payment_id };
  return { kind: 'wait' };
}

/**
 * The customer's details may change until the contract is signed: by the texted code, by the
 * signed scan (`contractSigned`), or, for a kind signed online, by their «موافقم» itself (an
 * older server without `signing` reads as signed online).
 */
export function detailsOpen(agreement: Agreement, contractSigned: boolean): boolean {
  if (contractSigned || agreement.signing?.signed_at) return false;
  const online = !agreement.signing?.options.length;
  return !(online && agreedBy(agreement, 'customer'));
}
