import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { toValue } from '@/lib/calendar';
import type { Face } from '@/lib/face/api';
import type { TaskCalendarData } from '@/lib/tasks/calendar';
import type { OnboardingBrief, PersonalInfo } from './onboarding/api';

/**
 * The HR panel: staff files, work contracts and salary history, joining and leaving checklists,
 * HR's calendar and day. Django: `api/hr/v1/` (lang `human_resource/`), key
 * `apply.can_manage_support_staff`. The staff list never carries national codes; a file does. Its
 * rows carry the salary (`pay`) for HR and pay's key only.
 */
export const HR_PERMISSION = 'can_manage_support_staff';
/** human_resource.manage_pay: «حقوق و پاداش» (KPIs, rules, the month's pay), apart from the rest of HR. */
export const PAY_PERMISSION = 'manage_pay';
/** Either HR management or payroll management can open the unified staff list and profiles. */
export const HR_OR_PAY_PERMISSIONS = [HR_PERMISSION, PAY_PERMISSION] as const;
/**
 * HR's «تلفن» (the office line's hours, `api/sales/v1/calls/hours/`): HR's hours key, or the
 * Sales phone key.
 */
export const OFFICE_HOURS_PERMISSIONS = ['can_manage_office_hours', 'can_manage_phone'] as const;
export const HR_API = '/hr/v1';
export const HR_KEY = ['hr'] as const;

export type Team =
  | 'sales'
  | 'executive'
  | 'marketing'
  | 'management'
  | 'support'
  | 'technical'
  | 'writing'
  | 'search'
  | 'language'
  | 'visa';
export type ContractKind = 'trial' | 'fixed' | 'permanent' | 'project';
export type StaffState = 'active' | 'trial' | 'joining' | 'leaving' | 'inactive';
export type MoveKind = 'entry' | 'exit';
export type MoveStatus = 'open' | 'done' | 'cancelled';

export interface Named {
  id: number;
  name: string;
}

export interface Contract {
  id: number;
  kind: ContractKind;
  /** `YYYY-MM-DD`. */
  start: string;
  end: string | null;
  note: string;
  file: string | null;
}

export interface MoveStep {
  id: number;
  label: string;
  done: boolean;
  /** Its task (StaffToDo id): it shows on the owner's tasks page and calendar. */
  task: number | null;
  due: string | null;
  owner: Named | null;
}

export interface Move {
  id: number;
  kind: MoveKind;
  /** The first day of work (joining) or the last (leaving). */
  day: string;
  status: MoveStatus;
  reason: string;
  done: number;
  total: number;
  steps?: MoveStep[];
}

export interface OpenMove extends Move {
  staff: Named;
  steps: MoveStep[];
}

export interface StaffRow {
  /** SupportStaff id. */
  id: number;
  user: number;
  name: string;
  face: Face | null;
  position: Named | null;
  team: Team | null;
  manager: Named | null;
  personnel_code: string;
  entry_date: string | null;
  leaving_date: string | null;
  is_active: boolean;
  birth_date: string | null;
  contract: Contract | null;
  /** A number on the attendance terminal is theirs. */
  device: boolean;
  move: Move | null;
  state: StaffState;
  /**
   * The new-hire form (OB5): on a row the open one, on a file the latest. Absent until Django ships
   * it (`ON_SERVER.hrOnboarding`).
   */
  onboarding?: OnboardingBrief | null;
  /**
   * The salary in force (`official`: its part on the contract and insurance list, null: all of it)
   * and the first change set for a later day. Sent to HR and pay's key only.
   */
  pay?: StaffPay;
}

export interface StaffPay {
  total: number;
  official: number | null;
  next: { amount: number; official: number | null; effective: string } | null;
}

export interface StaffInfo {
  full_name: string;
  fathers_name: string;
  id_number: string;
  national_code: string;
  birth_place: string;
  birth_date: string | null;
  marital_status: 'single' | 'married' | null;
  number_of_children: number | null;
  degree: string | null;
  work_experience: number | null;
  address: string;
  phone_number: string | null;
  work_email: string;
  internal_email: string;
  internal_number: string | null;
  office_extension: string | null;
  mobile_extension: string | null;
}

export interface SalaryChange {
  id: number;
  amount: number;
  /** The official part (contract and insurance list); null: all of it. */
  official: number | null;
  effective: string;
  note: string;
  by: string | null;
  at: string;
}

/** A month of the Persian calendar, as history rows name it. */
export interface HistoryMonth {
  year: number;
  month: number;
}

/**
 * One thing that happened to the file (lang `history_of`), newest first. `form`: the new-hire form
 * approved; `document`: one uploaded (`name` its type); `dispute`: an objection to a KPI value
 * (`name` the KPI, when answered else when sent); `rule`: the person's own KPI (`effect` `kpi`) or
 * reward/penalty rule, each version once. Older Djangos send only the first six kinds.
 */
export interface HistoryRow {
  at: string;
  kind:
    | 'joined'
    | 'contract'
    | 'salary'
    | 'entry'
    | 'exit'
    | 'left'
    | 'form'
    | 'document'
    | 'dispute'
    | 'rule';
  by: string | null;
  contract?: ContractKind;
  end?: string | null;
  amount?: number;
  note?: string;
  status?: MoveStatus | 'open' | 'accepted' | 'rejected';
  reason?: string;
  /** An entry or exit checklist's steps. */
  total?: number;
  /** A document's type, a disputed KPI's or a rule's name. */
  name?: string;
  /** A dispute's month. */
  month?: HistoryMonth;
  value?: number | null;
  new_value?: number | null;
  effect?: 'reward' | 'penalty' | 'kpi';
  starts?: HistoryMonth | null;
  ends?: HistoryMonth | null;
  replaces?: boolean;
  changed?: boolean;
}

/** One of the documents HR keeps on every file: its type (null until one of that name exists). */
export interface ExpectedDocument {
  name: string;
  type: number | null;
  uploaded: boolean;
}

export interface StaffFile extends Omit<StaffRow, 'pay'> {
  info: StaffInfo;
  pay: {
    /** Tomans a month. */
    salary: number | null;
    /** The part on the contract and insurance list; null: all of it. */
    official_salary: number | null;
    has_insurance: boolean;
    commission: string;
    changes: SalaryChange[];
  };
  contracts: Contract[];
  /** `at`: when it was uploaded (null: before documents kept a time). */
  documents: { id: number; type: Named; url: string | null; at?: string | null }[];
  /** The documents every file should have, each with whether it is in (absent from older Djangos). */
  expected_documents?: ExpectedDocument[];
  /** The terminal numbers that are theirs. */
  devices: number[];
  moves: (Move & { steps: MoveStep[] })[];
  history: HistoryRow[];
  /** What an approved new-hire form added (OB1); null before one. */
  personal?: PersonalInfo | null;
}

/** Pay-only users receive a scoped StaffRow from GET /hr/v1/staff/:id/; HR receives StaffFile. */
export type StaffRecord = StaffFile | StaffRow;

export const isStaffFile = (record: StaffRecord): record is StaffFile => 'info' in record;

/**
 * A person's (or a team's summed) tasks (lang `api/hr/v1/teams.py`): open, overdue (past its due
 * time), due today, the oldest overdue one's age in days, this month's done (on time or late), and
 * the on-time share of the tasks due this month and last (0–1; null when none counted).
 */
export interface TaskNumbers {
  open: number;
  overdue: number;
  today: number;
  oldest_days: number | null;
  done: number;
  done_on_time: number;
  on_time: number | null;
  on_time_before: number | null;
}

export interface Brief extends Named {
  face: Face | null;
}

/** What HR's day names as worth a look (at most four). */
export type HrAlert =
  | { kind: 'team_overdue'; team: Team; overdue: number; staff: Brief; staff_overdue: number }
  | { kind: 'old_overdue'; staff: Brief; team: Team | null; days: number }
  | { kind: 'contract_ending'; staff: Brief; team: Team | null; day: string; days: number }
  | { kind: 'no_team'; count: number };

export interface HrToday {
  /** Everyone's tasks summed (absent on a server from before the team page). */
  tasks?: TaskNumbers;
  alerts?: HrAlert[];
  counts: Record<'active' | 'trial' | 'joining' | 'leaving' | 'total' | 'no_device', number> & {
    /** New-hire forms waiting for HR (OB5; absent until shipped). */
    forms_to_review?: number;
  };
  attendance: Record<'present' | 'late' | 'absent' | 'pending', number>;
  moves: OpenMove[];
  ending: { staff: Named; kind: ContractKind; end: string }[];
  birthdays: { staff: Named; day: string }[];
}

export type { CalendarTaskDay, CalendarTaskRow } from '@/lib/tasks/calendar';

export type HrEventKind = 'contract_end' | 'trial_end' | 'entry' | 'exit' | 'birthday';

export interface HrCalendar extends TaskCalendarData {
  events: { id: string; kind: HrEventKind; day: string; staff: Named }[];
}

export interface HrOptions {
  positions: (Named & { parent: number | null })[];
  teams: Team[];
  contracts: ContractKind[];
  document_types: Named[];
}

/**
 * A new staff member. HR sends the hire's names and phone (their login), first day, contract and
 * salary; the hire types their ID card number and the rest on the new-hire form.
 */
export interface NewStaff {
  phone_number: string;
  first_name: string;
  last_name: string;
  id_number?: string;
  /** Work email, optional. */
  email?: string;
  position?: number | null;
  team?: Team | null;
  entry_date: string;
  contract: ContractKind;
  contract_end?: string | null;
  salary: number;
}

export const todayQuery = queryOptions({
  queryKey: [...HR_KEY, 'today'],
  queryFn: ({ signal }) => api<HrToday>(`${HR_API}/today/`, { signal }),
});

export const optionsQuery = queryOptions({
  queryKey: [...HR_KEY, 'options'],
  queryFn: ({ signal }) => api<HrOptions>(`${HR_API}/options/`, { signal }),
  staleTime: 5 * 60_000,
});

/** Everyone working now; `all`: with the people who left. */
export const staffQuery = (all = false) =>
  queryOptions({
    queryKey: [...HR_KEY, 'staff', all],
    queryFn: ({ signal }) =>
      api<{ results: StaffRow[] }>(`${HR_API}/staff/${all ? '?all=1' : ''}`, { signal }),
  });

export const fileQuery = (id: number) =>
  queryOptions({
    queryKey: [...HR_KEY, 'file', id],
    queryFn: ({ signal }) => api<StaffRecord>(`${HR_API}/staff/${String(id)}/`, { signal }),
  });

export const movesQuery = queryOptions({
  queryKey: [...HR_KEY, 'moves'],
  queryFn: ({ signal }) => api<{ results: OpenMove[] }>(`${HR_API}/moves/`, { signal }),
});

/** A week (or any range up to 42 days) of my tasks and HR's days. */
export const calendarQuery = (week: Date) => {
  const from = toValue(week, false);
  const to = toValue(new Date(week.getFullYear(), week.getMonth(), week.getDate() + 6), false);
  return queryOptions({
    queryKey: [...HR_KEY, 'calendar', from],
    queryFn: ({ signal }) =>
      api<HrCalendar>(`${HR_API}/calendar/?from=${from}&to=${to}`, { signal }),
  });
};

export const staffPath = (id: number, rest = '') => `${HR_API}/staff/${String(id)}/${rest}`;

export const documentPath = (id: number) => staffPath(id, 'documents/');
