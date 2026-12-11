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
