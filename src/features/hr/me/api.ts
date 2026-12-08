import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { toCalendar } from '@/lib/calendar';
import type { DisputeStatus, Kpi, PayMonth, ResultDetail, SlipLine } from '../pay/api';
import { myInfoQuery, type MyInfo } from '../profileApi';

/**
 * «من»: a staff member's own KPIs and pay, open to anyone with an active staff file. Django:
 * `api/hr/v1/me/` (lang `api/hr/v1/me.py`).
 */
export interface MyKpi extends Pick<
  Kpi,
  'id' | 'name' | 'metric' | 'direction' | 'target' | 'worst' | 'weight' | 'unit' | 'trial'
> {
  /** null: no value yet. */
  detail: ResultDetail | null;
  /** Who it is for (the scope chip); a team's name for a team's KPI. */
  scope?: Kpi['scope'];
  team?: string | null;
}

export interface MyDispute {
  id: number;
  kpi: number;
  text: string;
  value: number | null;
  status: DisputeStatus;
  answer: string;
  new_value: number | null;
  created_at: string;
  resolved_at: string | null;
}

export interface MySlip {
  base: number;
  kpi_bonus: number;
  addition: number;
  adjustment: number;
  gross: number;
  insurance: number;
  tax: number;
  deduction: number;
  /** Advances and other deductions added by hand (after tax). */
  after_tax: number;
  net: number;
  /** Paid: no longer changes. Before that the slip can still change (objections). */
  final: boolean;
  /** The official part (insurance and tax come from it alone); null: all of it. */
  official?: number | null;
  /** What the income tax was worked out on: the taxed pay after insurance. */
  taxable?: number;
}

export interface MyMonth extends PayMonth {
  /** Worked here that month. */
  worked: boolean;
  /** The month's pay is final. Once the month is shown to staff (`closed`), `lines` are the slip's and `slip` is set. */
  final: boolean;
  /** Closed for review: values no longer measured. */
  closed: boolean;
  disputes_until: string | null;
  /** I can object to a value now. */
  can_object: boolean;
  kpis: MyKpi[];
  score: number | null;
  /** Rewards and penalties: with today's values until the month is final. */
  lines: SlipLine[];
  compensation?: {
    salary: number | null;
    has_insurance: boolean;
    commission: string;
  };
  rewards?: SlipLine[];
  punishments?: SlipLine[];
  penalty_cap_percent?: number | null;
  penalized_tasks?: { id: number; text: string; due: string | null; done: boolean }[];
  team_money?: {
    sales_commission: number;
    writer_rates: Record<string, number>;
    writer_payout: number;
  };
  slip: MySlip | null;
  disputes: MyDispute[];
  /** My score in the months before, oldest first (months with no score left out). */
  history: (PayMonth & { score: number })[];
}

/** This Persian month. */
export function thisMonth(): PayMonth {
  const today = toCalendar(new Date(), 'persian');
  return { year: today.year, month: today.month };
}

/**
 * My month, read with my password on every visit (`POST`, never cached): 400 wrong password, 429
 * too many, 409 no password (`api.core.password_gate`).
 */
export const useMyMonth = () =>
  useMutation({
    mutationFn: (body: PayMonth & { password: string }) =>
      api<MyMonth>('/hr/v1/me/kpis/', { method: 'POST', body }),
  });

/** Objects to one of my values; answers my month again. */
export function useObject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: PayMonth & { password: string; kpi: number; text: string }) =>
      api<MyMonth>('/hr/v1/me/disputes/', { method: 'POST', body }),
    // HR's «نتیجه‌ها» lists objections (the same person may be HR).
    onSuccess: () => client.invalidateQueries({ queryKey: ['hr', 'pay'] }),
  });
}

/** «درخواست اصلاح به منابع انسانی»: one HR task per person that collects each ask. */
export function useCorrection() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (text: string) =>
      api<MyInfo>('/hr/v1/me/correction/', { method: 'POST', body: { text } }),
    onSuccess: (info) => client.setQueryData(myInfoQuery.queryKey, info),
  });
}

/** One of my KPIs on «این ماه» (`me/summary/`): this month so far. */
export interface SummaryKpi {
  id: number;
  name: string;
  unit: string;
  direction: Kpi['direction'];
  target: number;
  worst: number | null;
  /** null: not measured yet. */
  value: number | null;
  /** 0–100 (up to the KPI's cap). */
  part: number | null;
  reached: boolean;
  trial: boolean;
  /** Weight 0: measured for a rule, not in the score. */
  measured_only: boolean;
  /** Its percent of the score (counted KPIs only). */
  share: number | null;
}

/** The KPI that would raise my score most, and what one more unit of it is worth. */
export interface SummaryRaise {
  kpi: number;
  name: string;
  unit: string;
  direction: Kpi['direction'];
  value: number;
  target: number;
  needed: number;
  /** A whole-number KPI only. */
  per_unit: { points: number; money: number } | null;
  score_at_target: number | null;
  money_at_target: number;
}

/**
 * «این ماه» without the password (`GET me/summary/`, owner decision 1): the score, KPIs, goals,
 * each rule's amount so far and the estimate. Never the salary, the slip or its amount.
 */
export interface MySummary {
  year: number;
  month: number;
  days_left: number;
  score: number | null;
  /** The newest automatic measurement (nightly); null when nothing is measured yet. */
  measured_at: string | null;
  kpis: SummaryKpi[];
  goals: { reached: number; total: number };
  lines: { name: string; amount: number; trial: boolean }[];
  /** Rules and the KPI bonus if things stay as they are; null when pay doesn't follow KPIs. */
  estimate: number | null;
  kpi_affects_pay: boolean;
  raise: SummaryRaise | null;
  /** The newest month whose slip I may open (with my password). */
  last_slip: { year: number; month: number; final: boolean } | null;
}
