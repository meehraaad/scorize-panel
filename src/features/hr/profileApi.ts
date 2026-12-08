import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import type { Face } from '@/lib/face/api';
import { HR_API, HR_KEY, type ContractKind, type Named, type Team } from './api';
import type { MyMonth, MySummary } from './me/api';
import type { CalcExtras } from './calc/model';
import type { KpiResults, PayMonth, Slip } from './pay/api';

/**
 * Company and individual work reports for the unified HR/payroll staff area.
 * Django: `api/hr/v1/profile.py` (`pulse/`, `me/overview/`, `staff/<pk>/overview/`).
 */
export type ReportPeriod = 'week' | 'month';

export interface PeriodInput {
  period?: ReportPeriod | undefined;
  year?: number | undefined;
  month?: number | undefined;
}

export interface PulseTaskSummary {
  open: number;
  overdue: number;
  today: number;
  done: number;
  /** 0–100 percent; null when nothing counted in the period. */
  on_time: number | null;
  on_time_before: number | null;
  /** Due in the period and done or overdue («از N کار»); from a Django that sends it. */
  eligible?: number;
  /** Of `eligible`, not done on time. */
  late?: number;
}

export interface AttendanceSummary {
  worked_hours: number;
  late_days: number;
  absent_days: number;
  present_today: number;
  /** The office's open hours on their workdays of the period so far («هدف N ساعت»). */
  target_hours?: number;
  /**
   * One person's days of the range, oldest first (a day not listed is a day off). Only on a
   * person's overview, from a Django that sends it.
   */
  days?: AttendanceDay[];
}

export interface AttendanceDay {
  date: string;
  /** `pending`: today, not in yet. */
  status: 'present' | 'late' | 'absent' | 'pending';
  hours: number;
}

export interface PulseAlert {
  kind: 'overdue_team';
  team: Team;
  count: number;
}

export interface PulseData {
  first: string;
  last: string;
  headcount: {
    active: number;
    trial: number;
    joining: number;
    leaving: number;
    forms_to_review: number;
    ending_soon: number;
  };
  tasks: PulseTaskSummary;
  people_tasks: Record<string, PulseTaskSummary>;
  attendance: AttendanceSummary;
  alerts: PulseAlert[];
  ending: { staff: Named; kind: ContractKind; end: string }[];
  birthdays: { staff: Named; day: string }[];
}

export interface OverviewContract {
  id: number;
  kind: ContractKind;
  start: string;
  end: string | null;
  file?: string | null;
}

export interface OverviewWork {
  id: number;
  name: string;
  face: Face | null;
  position: Named | null;
  manager: Named | null;
  personnel_code: string;
  entry_date: string | null;
  teams: Team[];
  work_email: string;
  internal_number: string | null;
  office_extension: string | null;
  mobile_extension: string | null;
  devices: number[];
  contract: OverviewContract | null;
}

export interface SalesWorkReport {
  leads: number;
  calls: number;
  consultations: number;
  contracts_won: number;
  conversion: number | null;
  ratings: number;
  rating: number | null;
  [funnel: `funnel_${string}`]: number | undefined;
}

export interface DeliveryWorkReport {
  active_services: number;
  active_cases: number;
  waiting_replies: number;
  waiting_documents: number;
  ticket_reply_hours: number | null;
  satisfaction: number | null;
  submitted: number;
  accepted: number;
  on_time?: number | null;
}

export interface WritingWorkReport {
  open_orders: number;
  waiting_applicant: number;
  [delivered: `delivered_${string}`]: number | undefined;
}

export interface MarketingWorkReport {
  in_work: number;
  waiting_review: number;
  completed: number;
}

export interface OverviewReports {
  sales?: SalesWorkReport;
  support?: SalesWorkReport;
  executive?: DeliveryWorkReport;
  visa?: DeliveryWorkReport;
  writing?: WritingWorkReport;
  marketing?: MarketingWorkReport;
}

export interface OverviewTaskItem {
  id: number;
  text: string;
  due: string | null;
  done: boolean;
}

export interface StaffPayMonth extends MyMonth, CalcExtras {
  payroll_slip: Slip | null;
  results: KpiResults;
}

export interface StaffOverview {
  first: string;
  last: string;
  work: OverviewWork;
  tasks: PulseTaskSummary;
  reports: OverviewReports;
  attendance: AttendanceSummary | null;
  task_items?: OverviewTaskItem[];
  pay?: StaffPayMonth;
}

const qs = (input?: PeriodInput, extra = '') =>
  `period=${input?.period ?? 'week'}${input?.period === 'month' && input.year && input.month ? `&year=${String(input.year)}&month=${String(input.month)}` : ''}${extra}`;

export const pulseQuery = (input?: PeriodInput & { all?: boolean }) => {
  const query = qs(input, input?.all ? '&all=1' : '');
  return queryOptions({
    queryKey: [...HR_KEY, 'pulse', query],
    queryFn: ({ signal }) => api<PulseData>(`${HR_API}/pulse/?${query}`, { signal }),
  });
};

export const myOverviewQuery = (input?: PeriodInput & { includeTasks?: boolean }) => {
  const query = qs(input, input?.includeTasks ? '&include_tasks=1' : '');
  return queryOptions({
    queryKey: [...HR_KEY, 'me-overview', query],
    queryFn: ({ signal }) => api<StaffOverview>(`${HR_API}/me/overview/?${query}`, { signal }),
  });
};

export const staffOverviewQuery = (
  id: number,
  input?: PeriodInput & { pay?: PayMonth | undefined; includePay?: boolean | undefined },
) => {
  const query = qs(
    input,
    `${input?.pay ? `&pay_year=${String(input.pay.year)}&pay_month=${String(input.pay.month)}` : ''}${input?.includePay === false ? '&include_pay=0' : ''}`,
  );
  return queryOptions({
    queryKey: [...HR_KEY, 'staff-overview', id, query],
    queryFn: ({ signal }) =>
      api<StaffOverview>(`${HR_API}/staff/${String(id)}/overview/?${query}`, { signal }),
  });
};

/** «این ماه» without a password (`GET me/summary/`; the types in `me/api`). */
export const mySummaryQuery = queryOptions({
  queryKey: [...HR_KEY, 'me-summary'],
  queryFn: ({ signal }) => api<MySummary>(`${HR_API}/me/summary/`, { signal }),
});

/**
 * «اطلاعات من» (`GET me/info/`, lang `api/hr/v1/myinfo.py`): what only my file keeps about me.
 * The IBAN comes as its last four digits only; the emergency phone and national code never come.
 */
export interface MyInfo {
  name: string;
  birth_date: string | null;
  internal_email: string;
  /** From the approved new-hire form; null when there is none. */
  personal: {
    iban_end: string;
    bank_name: string;
    emergency_name: string;
    emergency_relation: string;
  } | null;
  /** The documents every file keeps, in or missing; `url` opens mine (served to me and HR only). */
  documents: { name: string; uploaded: boolean; url: string | null; at: string | null }[];
  /** My request to HR to correct my file is still open. */
  correction_open: boolean;
}

export const myInfoQuery = queryOptions({
  queryKey: [...HR_KEY, 'me-info'],
  queryFn: ({ signal }) => api<MyInfo>(`${HR_API}/me/info/`, { signal }),
});
