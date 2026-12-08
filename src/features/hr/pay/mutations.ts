import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { HR_API, HR_KEY } from '../api';
import {
  PAY_KEY,
  type PayMonth,
  monthQuery,
  type Kpi,
  type KpiResults,
  type PaySettings,
  type PayRule,
  type Slip,
  type Payroll,
  type SlipDetail,
  type KpiInput,
  type ResultInput,
  type AnswerInput,
  type RuleInput,
  type Plan,
  type PlanInput,
  type HandKind,
  type WriterRate,
  type BulkSalaryInput,
  type BulkSalaryResult,
  type BulkLineInput,
  type BulkLineResult,
  type ComposeInput,
  type ComposeResult,
} from './api';

/**
 * The mutations of `./api`, apart from its queries: the routes' page data imports those, so
 * this code stays out of the first load and comes with the pages that change something.
 */
/** Every pay write can change the slips and scores: the whole section follows. */
function usePayMutation<V, T>(send: (value: V) => Promise<T>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () => client.invalidateQueries({ queryKey: PAY_KEY }),
  });
}

export const useSaveKpi = () =>
  usePayMutation(({ id, ...body }: KpiInput & { id?: number }) =>
    id === undefined
      ? api<Kpi>(`${HR_API}/kpis/`, { method: 'POST', body })
      : api<Kpi>(`${HR_API}/kpis/${String(id)}/`, { method: 'PUT', body }),
  );

export const useRemoveKpi = () =>
  usePayMutation((id: number) => api(`${HR_API}/kpis/${String(id)}/`, { method: 'DELETE' }));

export const useSaveResults = () =>
  usePayMutation((body: PayMonth & { results: ResultInput[] }) =>
    api<KpiResults>(`${HR_API}/kpi-results/`, { method: 'PUT', body }),
  );

export const useRefreshResults = () =>
  usePayMutation((body: PayMonth) =>
    api<KpiResults>(`${HR_API}/kpi-results/refresh/`, { method: 'POST', body }),
  );

export const useCloseMonth = () =>
  usePayMutation((body: PayMonth & { days: number }) =>
    api<KpiResults>(`${HR_API}/kpi-months/close/`, { method: 'POST', body }),
  );

export const useReopenMonth = () =>
  usePayMutation((month: PayMonth) =>
    api<KpiResults>(`${HR_API}/kpi-months/close/?${monthQuery(month)}`, { method: 'DELETE' }),
  );

export const useAnswerDispute = () =>
  usePayMutation(({ id, ...body }: AnswerInput) =>
    api<KpiResults>(`${HR_API}/kpi-disputes/${String(id)}/answer/`, { method: 'POST', body }),
  );

export const useSaveRule = () =>
  usePayMutation(({ id, ...body }: RuleInput & { id?: number }) =>
    id === undefined
      ? api<PayRule>(`${HR_API}/pay-rules/`, { method: 'POST', body })
      : api<PayRule>(`${HR_API}/pay-rules/${String(id)}/`, { method: 'PUT', body }),
  );

export const useRemoveRule = () =>
  usePayMutation((id: number) => api(`${HR_API}/pay-rules/${String(id)}/`, { method: 'DELETE' }));

export const useSavePaySettings = () =>
  usePayMutation((body: PaySettings) =>
    api<PaySettings>(`${HR_API}/pay-settings/`, { method: 'PUT', body }),
  );

export const useStartPayroll = () =>
  usePayMutation((body: PayMonth) => api<Payroll>(`${HR_API}/payroll/`, { method: 'POST', body }));

export const useFinalPayroll = () =>
  usePayMutation((id: number) =>
    api<Payroll>(`${HR_API}/payroll/${String(id)}/final/`, { method: 'POST' }),
  );

export const useEditSlip = (id: number) =>
  usePayMutation(
    (body: Partial<Pick<Slip, 'addition' | 'addition_note' | 'deduction' | 'deduction_note'>>) =>
      api<SlipDetail>(`${HR_API}/payslips/${String(id)}/`, { method: 'PATCH', body }),
  );

export const useSavePlan = () =>
  usePayMutation((body: PlanInput) => api<Plan>(`${HR_API}/kpi-plans/`, { method: 'PUT', body }));

export const useAddSlipLine = (slip: number) =>
  usePayMutation((body: { kind: HandKind; amount: number; note: string; label?: string }) =>
    api<SlipDetail>(`${HR_API}/payslips/${String(slip)}/lines/`, { method: 'POST', body }),
  );

export const useRemoveSlipLine = () =>
  usePayMutation((id: number) =>
    api<SlipDetail>(`${HR_API}/payslip-lines/${String(id)}/`, { method: 'DELETE' }),
  );

/** A paid month's slip is corrected on the person's slip of the month after. */
export const useCorrectSlip = (slip: number) =>
  usePayMutation((body: { amount: number; note: string }) =>
    api<SlipDetail>(`${HR_API}/payslips/${String(slip)}/correction/`, { method: 'POST', body }),
  );

/** Shows a month to staff: closes its values for objections and works its pay out. */
export const useShowMonth = () =>
  usePayMutation(async (month: PayMonth) => {
    await api<KpiResults>(`${HR_API}/kpi-months/close/`, { method: 'POST', body: month });
    return api<Payroll>(`${HR_API}/payroll/`, { method: 'POST', body: month });
  });

/** A rate changes what finance owes its writers too, so finance's numbers follow. */
function useRateMutation<V, T>(send: (value: V) => Promise<T>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: PAY_KEY }),
        client.invalidateQueries({ queryKey: ['finance'] }),
      ]),
  });
}

export const useNewWriterRate = () =>
  useRateMutation((body: { writer: number | null; kind: string; amount: number; starts: string }) =>
    api<WriterRate>(`${HR_API}/writer-rates/`, { method: 'POST', body }),
  );

export const useDeleteWriterRate = () =>
  useRateMutation((id: number) =>
    api(`${HR_API}/writer-rates/${String(id)}/`, { method: 'DELETE' }),
  );

/** Everything HR shows can follow a salary change (the file, its history, the month's pay). */
function useHrWrite<V, T>(send: (value: V) => Promise<T>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () => client.invalidateQueries({ queryKey: HR_KEY }),
  });
}

/** One person's salary in its two parts from a day on (`official` null: all of it official). */
export const useSaveSalary = (id: number) =>
  useHrWrite((body: { amount: number; official: number | null; effective: string; note: string }) =>
    api<unknown>(`${HR_API}/staff/${String(id)}/salary/`, { method: 'POST', body }),
  );

/** A salary change for many people (the «افزودن» form). */
export const useBulkSalary = () =>
  useHrWrite((body: Omit<BulkSalaryInput, 'dry_run'>) =>
    api<BulkSalaryResult>(`${HR_API}/salary-changes/`, {
      method: 'POST',
      body: { ...body, dry_run: false },
    }),
  );

/** One line by hand on many people's slips of a month (the «افزودن» form). */
export const useBulkLines = () =>
  usePayMutation((body: Omit<BulkLineInput, 'dry_run'>) =>
    api<BulkLineResult>(`${HR_API}/payslip-lines/bulk/`, {
      method: 'POST',
      body: { ...body, dry_run: false },
    }),
  );

/** A KPI, reward or penalty for one or more groups (the «افزودن» form); plans and slips follow. */
export const useCompose = () =>
  useHrWrite((body: Omit<ComposeInput, 'dry_run'>) =>
    api<ComposeResult>(`${HR_API}/kpi-plans/add/`, {
      method: 'POST',
      body: { ...body, dry_run: false },
    }),
  );
