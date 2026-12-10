import { http, HttpResponse } from 'msw';
import type {
  BillingData,
  BillingInstallment,
  BillingRow,
  BillingTotal,
} from '@/features/contract/billing';
import type { Installment, PaymentData } from '@/features/contract/api';
import { applicantMoney } from './applicant';
import { storage } from './session';

/**
 * The customer's money page (lang `api/applicant/v1/finance.py`), from the same fake case the
 * contract and payment pages read: Sara's instalments and payments. Anyone else signed in has no
 * contract and no payments here.
 */
const BASE = '/api/applicant/v1';
const PAGE = 20;
const HISTORY = new Set(['paid', 'review', 'declined']);

function withOverdue(items: Installment[]): BillingInstallment[] {
  const today = new Date().toISOString().slice(0, 10);
  return items.map((row) => ({
    ...row,
    overdue: row.status === 'due' && row.due_date !== null && row.due_date.slice(0, 10) < today,
  }));
}

function totalsOf(items: BillingInstallment[]): BillingTotal[] {
  const totals = new Map<string | null, BillingTotal>();
  for (const row of items) {
    const total = totals.get(row.currency) ?? {
      currency: row.currency,
      total: 0,
      paid: 0,
      in_review: 0,
      remaining: 0,
      overdue: 0,
      count: 0,
      paid_count: 0,
    };
    totals.set(row.currency, total);
    total.count += 1;
    total.total += row.amount;
    if (row.status === 'paid') {
      total.paid += row.amount;
      total.paid_count += 1;
      continue;
    }
    total.remaining += row.amount;
    if (row.status === 'review') total.in_review += row.amount;
    if (row.overdue) total.overdue += row.amount;
  }
  return [...totals.values()];
}

function nextDue(items: BillingInstallment[]) {
  const byDate = (a: BillingInstallment, b: BillingInstallment) =>
    (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || a.number - b.number;
  const due = items.filter((row) => row.status === 'due').sort(byDate);
  const upcoming = items.filter((row) => row.status === 'upcoming' && row.due_date).sort(byDate);
  return due[0] ?? upcoming[0] ?? null;
}

const rowOf =
  (installments: Installment[]) =>
  (payment: PaymentData): BillingRow => ({
    id: payment.id,
    status: payment.status as BillingRow['status'],
    method: payment.method,
    labels: payment.items.map((item) => item.label),
    installment_id: installments.find((row) => row.payment_id === payment.id)?.id ?? null,
    amount: payment.amount,
    currency: payment.currency,
    created_at: payment.created_at,
    paid_at: payment.status === 'paid' ? payment.paid_at : null,
    ref_id: payment.ref_id,
    decline_reason: payment.status === 'declined' ? payment.decline_reason : null,
  });

function history(payments: PaymentData[], installments: Installment[], before: number | null) {
  const rows = payments
    .filter((payment) => HISTORY.has(payment.status) && (before === null || payment.id < before))
    .sort((a, b) => b.id - a.id);
  const page = rows.slice(0, PAGE);
  return {
    history: page.map(rowOf(installments)),
    next: rows.length > PAGE ? (page.at(-1)?.id ?? null) : null,
  };
}

function money():
  | { installments: Installment[]; payments: PaymentData[]; contract: BillingData['contract'] }
  | Response {
  const state = applicantMoney();
  if (!(state instanceof Response))
    return {
      installments: state.contract.installments,
      payments: state.payments,
      contract: {
        number: state.contract.number,
        total: state.contract.total_amount,
        currency: state.contract.currency,
      },
    };
  // Signed in without a case: no contract and nothing paid here.
  return state.status === 404 ? { installments: [], payments: [], contract: null } : state;
}

export const billingHandlers = [
  http.get(`${BASE}/finance/`, () => {
    const state = money();
    if (state instanceof Response) return state;
    const installments = withOverdue(state.installments);
    const body: BillingData = {
      contract: state.contract,
      totals: totalsOf(installments),
      next_due: nextDue(installments),
      installments,
      credit: Math.max(0, ...state.payments.map((payment) => payment.wallet ?? 0)),
      open_payments: state.payments.filter((payment) =>
        ['unpaid', 'review', 'declined'].includes(payment.status),
      ).length,
      ...history(state.payments, state.installments, null),
    };
    return HttpResponse.json(body);
  }),

  http.get(`${BASE}/finance/history/`, ({ request }) => {
    const state = money();
    if (state instanceof Response) return state;
    const before = new URL(request.url).searchParams.get('before');
    return HttpResponse.json(
      history(state.payments, state.installments, before ? Number(before) : null),
    );
  }),

  http.post(`${BASE}/finance/instalments/:id/pay/`, ({ params }) => {
    if (!storage.get()) return HttpResponse.json({ detail: 'Forbidden' }, { status: 403 });
    const state = money();
    if (state instanceof Response) return state;
    const row = state.installments.find((item) => item.id === Number(params.id));
    if (!row) return HttpResponse.json({ detail: 'Not found.' }, { status: 404 });
    if (row.status === 'paid')
      return HttpResponse.json({ detail: 'paid', code: 'paid' }, { status: 409 });
    if (row.status === 'upcoming')
      return HttpResponse.json({ detail: 'not due', code: 'not_due' }, { status: 409 });
    if (row.payment_id === null)
      return HttpResponse.json({ detail: 'no wallet', code: 'no_wallet' }, { status: 409 });
    return HttpResponse.json({ payment_id: row.payment_id }, { status: 201 });
  }),
];
