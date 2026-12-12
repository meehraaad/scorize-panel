import { describe, expect, it } from 'vitest';
import type { Agreement } from '@/lib/agreement/api';
import type { HandoffContract } from './api/contract';
import { journeyOf } from './journey';

const contract = (extra: Partial<HandoffContract> = {}): HandoffContract => ({
  id: 1,
  case: 2,
  state: 'signing',
  scans: [],
  prepayment: { payment_id: 3, amount: 10, status: 'unpaid' },
  instalments: 3,
  supervisors: [],
  ...extra,
});
const agreement = (state: string, signedAt: string | null = null) =>
  ({
    state,
    signing: {
      options: ['office', 'post', 'otp'],
      method: 'otp',
      address: '',
      signed_at: signedAt,
      emailed_at: null,
      phone: null,
      email: '',
      can_sign: false,
    },
  }) as unknown as Agreement;

describe('journeyOf', () => {
  it('nothing before an offer', () => {
    expect(journeyOf(null, null)).toBeNull();
  });

  it('follows the offer until it is approved', () => {
    expect(journeyOf(agreement('sent'), null)?.step).toBe('agree');
    expect(journeyOf(agreement('submitted'), null)?.step).toBe('manager');
    expect(journeyOf(agreement('returned'), null)).toMatchObject({
      step: 'manager',
      returned: true,
    });
  });

  it('is active only once signed and the first payment is paid', () => {
    expect(journeyOf(null, contract())?.step).toBe('sign');
    expect(journeyOf(null, contract({ state: 'payment' }))).toMatchObject({
      step: 'pay',
      signed: true,
      prepayment: 'unpaid',
    });
    expect(journeyOf(null, contract({ state: 'supervisor' }))).toMatchObject({
      step: 'active',
      supervisor: true,
    });
    expect(journeyOf(null, contract({ state: 'active' }))?.step).toBe('active');
  });

  it("counts the customer's code as a signature, and paying first still waits for it", () => {
    expect(journeyOf(agreement('approved', '2026-12-01T10:00:00Z'), contract())?.step).toBe('pay');
    const prepaid = contract({
      prepayment: { payment_id: 3, amount: 10, status: 'paid' },
      steps: { agreed: true, signed: false, prepaid: true },
    });
    expect(journeyOf(null, prepaid)).toMatchObject({ step: 'sign', prepayment: 'paid' });
    expect(
      journeyOf(null, contract({ prepayment: { payment_id: 3, amount: 10, status: 'review' } }))
        ?.prepayment,
    ).toBe('review');
  });
});
