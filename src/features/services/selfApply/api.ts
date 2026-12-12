import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { APPLICANT_KEY } from '@/lib/applicant/approval';

/**
 * The PhD mentorship landing (/services/self-apply): «اپلای و منتورشیپ دکترا», sold as the online
 * contract kind «اپلای خودم» (lang `api/applicant/v1/self_apply.py`, docs/contract-activation.md
 * «Online purchase»). Buying is the online buy, then the agreement page and the payment.
 */

export const BASE = '/applicant/v1';

/** The kind as `contracts/online/` lists it. */
export interface SelfApplyKind {
  id: number;
  name: string;
  price: number;
  /** Django's currency code; null or `IRT` for the toman. */
  currency: string | null;
  /** The first is paid at once; one row: all at once. */
  instalments: number[];
}

export interface AdmissionLetter {
  id: number;
  university: string;
  field: string | null;
  /** Gregorian year of the admission. */
  year: number | null;
  picture: string;
}

export interface SelfApplyPage {
  /** Null while the kind isn't on sale: the page then only takes questions. */
  kind: SelfApplyKind | null;
  /** The video course that comes with the contract, chapter by chapter; lessons number on across them. */
  chapters: { title: string; lessons: string[] }[];
  /** PhD admissions the team has. */
  admissions: number;
  /** The newest PhD admission letters with a picture (up to three). */
  letters: AdmissionLetter[];
  /** The newest self-apply customer's video. */
  story: { name: string; video: string; poster: string | null } | null;
}

export const selfApplyQuery = queryOptions({
  queryKey: [...APPLICANT_KEY, 'self-apply'],
  queryFn: ({ signal }) => api<SelfApplyPage>(`${BASE}/self-apply/`, { signal }),
  staleTime: 5 * 60_000,
});
