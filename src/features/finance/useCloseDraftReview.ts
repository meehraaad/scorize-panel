import { useState } from 'react';
import type { CloseData } from './nextApi';

function draftTerms(data: CloseData) {
  return JSON.stringify([
    data.state,
    Number(data.reserve_percent),
    data.figures?.profit,
    data.figures?.currency,
    data.shares,
    data.split,
    data.paid,
    data.partners.map(({ id, preference }) => [id, preference]).sort(),
    data.wallets?.map(({ id, currency, is_default, is_active }) => [
      id,
      currency,
      is_default,
      is_active,
    ]),
  ]);
}

/** Keep the server terms the owner had on screen when they started editing. */
export function useCloseDraftReview(data: CloseData, hasEdits: boolean) {
  const terms = draftTerms(data);
  const [reviewedTerms, setReviewedTerms] = useState<string | null>(null);
  return {
    needsReview: hasEdits && reviewedTerms !== null && reviewedTerms !== terms,
    beginEdit: () => {
      if (!hasEdits) setReviewedTerms(terms);
    },
    acknowledge: () => setReviewedTerms(terms),
  };
}
