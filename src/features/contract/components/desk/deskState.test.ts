import { describe, expect, it } from 'vitest';
import type { Agreement, OfferSigning } from '@/lib/agreement/api';
import { detailsOpen, nextStep } from './deskState';

const AGREED = '2026-01-10T09:00:00Z';

const signing = (patch: Partial<OfferSigning> = {}): OfferSigning => ({
  options: ['office', 'post', 'otp'],
  method: null,
  address: '',
  signed_at: null,
  emailed_at: null,
  phone: null,
  email: 'maryam@example.com',
  can_sign: false,
  ...patch,
});

const offer = (patch: Partial<Agreement> = {}, customerAgreed = false): Agreement => ({
  state: 'approved',
  version: 2,
  amount: 1000,
  versions: [],
  parties: [
    { party: 'seller', name: 'Nima', agreed_at: AGREED },
    { party: 'customer', name: 'Maryam', agreed_at: customerAgreed ? AGREED : null },
    { party: 'manager', name: 'Sara', agreed_at: null },
  ],
  you: 'customer',
  agreed: false,
  lines: [],
  clauses: [],
  remarks: [],
  open_remarks: 0,
  ...patch,
});

const unpaid = { payment_id: 502, status: 'unpaid' } as const;

describe('the contract screen’s next step', () => {
  it('asks for the details first, then the answer to a question, then agreeing', () => {
    const details = {
      first_name: 'Maryam',
      last_name: '',
      father_name: '',
      national_id: '',
      address: '',
      language_score: '',
      language_deadline: null,
      needed: ['last_name'],
      missing: ['last_name'],
    } as unknown as NonNullable<Agreement['details']>;
    expect(nextStep(offer({ details }), unpaid)).toEqual({ kind: 'details' });
    expect(nextStep(offer({ open_remarks: 1 }), unpaid)).toEqual({ kind: 'review' });
    expect(nextStep(offer(), unpaid)).toEqual({ kind: 'agree' });
  });

  it('signs before paying while no way to sign is chosen, or the code may be asked for', () => {
    expect(nextStep(offer({ signing: signing() }, true), unpaid)).toEqual({ kind: 'sign' });
    expect(
      nextStep(offer({ signing: signing({ method: 'otp', can_sign: true }) }, true), unpaid),
    ).toEqual({ kind: 'sign' });
  });

  it('pays once signing waits on the office, or is done', () => {
    expect(nextStep(offer({ signing: signing({ method: 'office' }) }, true), unpaid)).toEqual({
      kind: 'pay',
      payment: 502,
      again: false,
    });
    expect(
      nextStep(offer({ signing: signing({ signed_at: AGREED }) }, true), {
        payment_id: 502,
        status: 'declined',
      }),
    ).toEqual({ kind: 'pay', payment: 502, again: true });
    expect(nextStep(null, { payment_id: 7, status: 'review' })).toEqual({
      kind: 'paying',
      payment: 7,
    });
    expect(nextStep(null, { payment_id: 7, status: 'paid' })).toEqual({ kind: 'wait' });
  });
});

describe('the customer’s details', () => {
  it('stay open after agreeing until the contract is signed', () => {
    expect(detailsOpen(offer({ signing: signing() }, true), false)).toBe(true);
    expect(detailsOpen(offer({ signing: signing({ signed_at: AGREED }) }, true), false)).toBe(
      false,
    );
    expect(detailsOpen(offer({ signing: signing() }, true), true)).toBe(false);
  });

  it('close on agreeing when agreeing is the signature', () => {
    expect(detailsOpen(offer({ signing: signing({ options: [] }) }), false)).toBe(true);
    expect(detailsOpen(offer({ signing: signing({ options: [] }) }, true), false)).toBe(false);
  });
});
