import type { Agreement } from '@/lib/agreement/api';
import type { HandoffContract } from './api/contract';

/** The contract's path on the money tab, one step after another. */
export const JOURNEY_STEPS = ['agree', 'manager', 'sign', 'pay', 'active'] as const;
export type JourneyStep = (typeof JOURNEY_STEPS)[number];

/**
 * Where the contract stands: the step it is on, and what activates it. A contract is active once
 * it is signed (the customer's code, or the signed paper's scan) and its first payment is paid
 * (lang docs/contract-activation.md); `supervisor` is active and waits for a manager to hand the
 * case to a supervisor.
 */
export interface Journey {
  step: JourneyStep;
  /** The manager sent the offer back to the seller. */
  returned: boolean;
  /** Active, and nobody supervises the case yet. */
  supervisor: boolean;
  /** Approved: the contract exists (its handoff). */
  approved: boolean;
  signed: boolean;
  /** `paid`: paid; `review`: a receipt or cash waits for confirmation; `unpaid`: not yet. */
  prepayment: 'unpaid' | 'review' | 'paid';
}

/**
 * The journey from the agreement desk and the approved contract's handoff; null with neither.
 * Signing and paying don't wait for each other (one may pay before signing): the step is the
 * earliest still open.
 */
export function journeyOf(
  agreement: Agreement | null,
  contract: HandoffContract | null,
): Journey | null {
  if (contract) {
    const active = contract.state === 'active' || contract.state === 'supervisor';
    // `steps.signed` counts scans only; the state knows a code signature too.
    const signed =
      active ||
      contract.state === 'payment' ||
      Boolean(agreement?.signing?.signed_at) ||
      (contract.steps?.signed ?? false);
    const status = contract.prepayment?.status;
    const prepayment =
      active || !contract.prepayment || status === 'paid' || contract.steps?.prepaid
        ? 'paid'
        : status === 'review'
          ? 'review'
          : 'unpaid';
    return {
      step: active ? 'active' : !signed ? 'sign' : 'pay',
      returned: false,
      supervisor: contract.state === 'supervisor',
      approved: true,
      signed,
      prepayment,
    };
  }
  if (!agreement) return null;
  const base = { supervisor: false, signed: false, prepayment: 'unpaid' as const };
  if (agreement.state === 'approved')
    return { ...base, step: 'sign', returned: false, approved: true };
  if (agreement.state === 'returned')
    return { ...base, step: 'manager', returned: true, approved: false };
  return {
    ...base,
    step: agreement.state === 'submitted' ? 'manager' : 'agree',
    returned: false,
    approved: false,
  };
}
