import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { EXECUTIVE_API, EXECUTIVE_KEY } from '@/features/executive/api';
import type { CustomerInfo, InfoSource } from '@/features/sales/api/info';
import { caseKey, type CaseData } from '@/features/supervisor/api/case';
import { SUPERVISOR_KEY } from '@/features/supervisor/api/common';
import type { CaseService } from '@/features/supervisor/api/services';
import { ApiError, api } from '@/lib/api/client';
import type { Page } from '@/lib/api/page';
import type { WritingDepartment } from '@/lib/tickets/api';
import type { WritingState } from '@/features/executive/api';
import { TASKS_KEY, type TaskSummary } from '@/lib/tasks/api';

export const CONTRACT_STATUSES = [
  'pending',
  'accepted',
  'rejected',
  'terminated',
  'on_hold',
  'finished',
  'end_of_contract',
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export interface ContractState {
  status: ContractStatus;
  termination_reason: string | null;
}

/** The sales customer page's task row, plus what the executive panel adds. */
export interface CustomerTask extends TaskSummary {
  done_at: string | null;
  can_complete: boolean;
}

export interface CustomerWorkspace {
  id: number;
  name: string;
  case: CaseData | null;
  services: CaseService[];
  service_tabs: number[];
  writing: {
    id: number;
    kind: WritingDepartment;
    state: WritingState;
  }[];
  next_task: CustomerTask | null;
  open_tasks: number;
  contract_state: ContractState | null;
  can_change_contract: boolean;
  can_edit_information: boolean;
}

export interface CustomerPayment {
  id: number;
  amount: number;
  status: string;
  at: string;
  receipt: string | null;
  items: string[];
}

export const workspaceKey = (id: number) => [...EXECUTIVE_KEY, 'customer-workspace', id] as const;
const customerApi = (id: number) => `${EXECUTIVE_API}/customers/${String(id)}`;

export const workspaceQuery = (id: number) =>
  queryOptions({
    queryKey: workspaceKey(id),
    queryFn: async ({ signal }): Promise<CustomerWorkspace | null> => {
      try {
        return await api<CustomerWorkspace>(`${customerApi(id)}/workspace/`, { signal });
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  });

export const financeQuery = (id: number) =>
  queryOptions({
    queryKey: [...workspaceKey(id), 'finance'],
    queryFn: ({ signal }) =>
      api<{ payments: CustomerPayment[]; purchases: CustomerPayment[] }>(
        `${customerApi(id)}/finance/`,
        { signal },
      ),
  });

export const workspaceInfoSource = (id: number): InfoSource => ({
  endpoint: `${customerApi(id)}/information/`,
  queryKey: [...workspaceKey(id), 'information'],
});

export const workspaceInfoQuery = (id: number) => {
  const { endpoint, queryKey } = workspaceInfoSource(id);
  return queryOptions({
    queryKey,
    queryFn: ({ signal }) => api<CustomerInfo>(endpoint, { signal }),
  });
};

export type TaskState = 'open' | 'completed';

export const customerTasksQuery = (id: number, state: TaskState, page: number) =>
  queryOptions({
    queryKey: [...TASKS_KEY, 'executive-customer', id, state, page],
    queryFn: ({ signal }) =>
      api<Page<CustomerTask> & { open: number; completed: number }>(
        `${customerApi(id)}/tasks/?state=${state}&page=${String(page)}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  });

export function useChangeContractStatus(id: number) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (state: ContractState) =>
      api<ContractState>(`${customerApi(id)}/contract-status/`, {
        method: 'PATCH',
        body: state,
      }),
    onSuccess: (contract_state) => {
      cache.setQueryData(
        workspaceQuery(id).queryKey,
        (previous) => previous && { ...previous, contract_state },
      );
      void cache.invalidateQueries({ queryKey: EXECUTIVE_KEY });
      void cache.invalidateQueries({ queryKey: SUPERVISOR_KEY });
    },
  });
}

export function useRefreshCustomerWorkspace(id: number, caseId?: number) {
  const cache = useQueryClient();
  return () => {
    void cache.invalidateQueries({ queryKey: workspaceKey(id) });
    if (caseId) void cache.invalidateQueries({ queryKey: caseKey(caseId) });
  };
}

export const REPORT_PERIODS = ['all', 'month', 'quarter'] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export interface ReportService {
  id: number;
  kind: string;
  name: string;
  owner: string | null;
  stage: string | null;
  progress: number | null;
  /** 1-based; null: no stage yet. */
  step: number | null;
  steps: number;
  /** When it reached its stage; null: not known. */
  since: string | null;
  closed: boolean;
}

export type ReportAlertKind =
  'no_owner' | 'stuck' | 'documents_overdue' | 'documents_review' | 'messages_waiting' | 'behind';

export type ReportEventKind =
  | 'applied'
  | 'accepted'
  | 'rejected'
  | 'document_approved'
  | 'document_returned'
  | 'writing_version'
  | 'writing_approved'
  | 'stage'
  | 'service_closed';

export type ReportEventGroup = 'admission' | 'documents' | 'writing' | 'services';

export interface CustomerReport {
  services: ReportService[];
  writing: { id: number; kind: string; writer: string | null; state: string; progress: number }[];
  /** Mean progress of the services and writing orders. */
  work_done: number | null;
  contract: {
    started_at: string | null;
    ends_at: string | null;
    time_used: number | null;
    days_left: number | null;
  };
  admissions: {
    suggested: number;
    applied: number;
    accepted: number;
    waiting: number;
    countries: {
      country: string;
      suggested: number;
      applied: number;
      accepted: number;
      rejected: number;
    }[];
  };
  emails: { sent: number; answered: number; failed: number; total: number };
  documents: { required: number; ready: number; review: number; returned: number; overdue: number };
  alerts: {
    kind: ReportAlertKind;
    service: number | null;
    subject: string | null;
    count: number | null;
  }[];
  events: {
    kind: ReportEventKind;
    group: ReportEventGroup;
    at: string;
    /** A name; for writing events the order's kind (sop, cv, …). */
    subject: string;
    /** A writing version's number. */
    number: number | null;
    by: string | null;
    internal: boolean;
  }[];
  answered: number;
  waiting: number;
  slow: number;
  median_minutes: number | null;
}

export const customerReportQuery = (id: number, period: ReportPeriod = 'all') =>
  queryOptions({
    queryKey: [...workspaceKey(id), 'report', period],
    queryFn: ({ signal }) =>
      api<CustomerReport>(`${customerApi(id)}/report/?period=${period}`, { signal }),
    placeholderData: keepPreviousData,
  });
