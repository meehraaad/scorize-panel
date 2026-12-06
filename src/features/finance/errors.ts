import { ApiError } from '@/lib/api/client';

/**
 * The finance API's refusal codes (`Conflict(…, code)`, and 403 for someone deciding on their own
 * sale or upload) as dictionary keys of `finance:errors`, so the panel says them in its own words.
 */
const CODES = [
  'changed',
  'deposit_mismatch',
  'closed',
  'open_payments',
  'is_default',
  'inactive',
  'has_payments',
  'revoked',
  'archived',
  'not_draft',
  'stale',
  'no_samples',
  'unknown_template',
  'no_sample',
  'sample_unread',
  'ambiguous',
  'explained',
  'not_a_match',
  'linked',
  'not_open',
  'not_waiting',
  'not_enough',
  'handover',
  'no_rate',
  'already_paid',
  'recurring_off',
  'duplicate',
  'unread',
  'other_account',
  'too_long',
  'sold',
  'month_closed',
  'missing_rates',
  'writer_unpriced',
  'obligation_amount',
  'open_items',
  'not_over',
  'legs',
  'balance',
  'currency',
  'not_closed',
] as const;
type Code = (typeof CODES)[number];
const KNOWN_CODES: ReadonlySet<string> = new Set(CODES);

export type FinanceErrorKey = `errors.${Code | 'generic' | 'forbidden' | 'missing'}`;

export function financeError(error: unknown): FinanceErrorKey {
  if (!(error instanceof ApiError)) return 'errors.generic';
  if (error.status === 403) return 'errors.forbidden';
  if (error.status === 404) return 'errors.missing';
  const code = (error.body as { code?: unknown } | null)?.code;
  return typeof code === 'string' && KNOWN_CODES.has(code)
    ? `errors.${code as Code}`
    : 'errors.generic';
}
