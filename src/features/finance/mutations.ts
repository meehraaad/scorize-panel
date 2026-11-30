import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ACCOUNT_KEY } from '@/lib/account/api';
import { api } from '@/lib/api/client';
import { SALES_KEY } from '@/lib/sales/api';
import { TASKS_KEY } from '@/lib/tasks/api';
import {
  FINANCE_API,
  FINANCE_KEY,
  type Account,
  type BalanceGap,
  type AccountKind,
  type Currency,
  type DryRun,
  type Expense,
  type ExpenseCategory,
  type Handover,
  type Pairing,
  type SmsPart,
  type SmsTemplate,
  type SmsToken,
  type SmsUnit,
} from './api';

/**
 * The writes of `./api`, apart from its queries: the routes' page data imports those, so this code
 * comes with the pages that change something. Every write refreshes the finance lists.
 */
function useFinanceMutation<V, T>(send: (value: V) => Promise<T>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () => client.invalidateQueries({ queryKey: FINANCE_KEY }),
  });
}

/**
 * A decision on a payment: it also closes the reviewers' task (the bell and task counts) and changes
 * the payment's state on the sales pages.
 */
function useDecisionMutation<V, T>(send: (value: V) => Promise<T>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () =>
      Promise.all(
        [FINANCE_KEY, TASKS_KEY, [...ACCOUNT_KEY, 'notifications'], SALES_KEY].map((queryKey) =>
          client.invalidateQueries({ queryKey }),
        ),
      ),
  });
}

const post = <T>(path: string, body: unknown = {}) =>
  api<T>(`${FINANCE_API}/${path}`, { method: 'POST', body });

// Receipts and deposits: confirm and decline go through Django's one settle path (`decide`).
export const useConfirmReceipt = () =>
  useDecisionMutation(({ id, deposit }: { id: number; deposit?: number | undefined }) =>
    post(`receipts/${String(id)}/confirm/`, deposit === undefined ? {} : { deposit }),
  );

export const useDeclineReceipt = () =>
  useDecisionMutation(({ id, reason }: { id: number; reason: string }) =>
    post(`receipts/${String(id)}/decline/`, { reason }),
  );

export const useLinkDeposit = () =>
  useDecisionMutation(({ id, payment }: { id: number; payment: number }) =>
    post(`deposits/${String(id)}/link/`, { payment }),
  );

export const useDismissDeposit = () =>
  useFinanceMutation(({ id, reason }: { id: number; reason: string }) =>
    post(`deposits/${String(id)}/dismiss/`, { reason }),
  );

// Accounts and phones.
export interface AccountWrite {
  title?: string;
  kind?: AccountKind;
  holder_name?: string;
  card_number?: string | null;
  iban?: string | null;
  currency?: Currency;
  is_default?: boolean;
  is_active?: boolean;
  sellable?: boolean;
  auto_settle?: boolean;
  auto_settle_max?: number;
  sms_senders?: string[];
  description?: string;
}

export const useNewAccount = () =>
  useFinanceMutation((body: AccountWrite) => post<Account>('accounts/', body));

export const useEditAccount = () =>
  useFinanceMutation(({ id, ...body }: AccountWrite & { id: number }) =>
    api<Account>(`${FINANCE_API}/accounts/${String(id)}/`, { method: 'PATCH', body }),
  );

export const useDeactivateAccount = () =>
  useFinanceMutation(({ id, move_to }: { id: number; move_to?: number | undefined }) =>
    post<{ moved: number; kept: number; move_to: number | null }>(
      `accounts/${String(id)}/deactivate/`,
      move_to === undefined ? {} : { move_to },
    ),
  );

// The answer holds the one-time code, shown once: not kept in the mutation cache.
export const usePairing = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { wallets: number[] } | { device: number }) =>
      post<Pairing>('devices/pairings/', body),
    gcTime: 0,
    onSuccess: () => client.invalidateQueries({ queryKey: FINANCE_KEY }),
  });
};

export const useRevokeDevice = () =>
  useFinanceMutation((id: number) => post(`devices/${String(id)}/revoke/`));

// Bank-SMS templates. Tokenise and the dry run store nothing, so they refresh no list.
export interface TemplateWrite {
  name: string;
  unit: SmsUnit;
  senders: string[];
  parts: SmsPart[];
  samples: string[];
}

export const useTokenise = () =>
  useMutation({
    mutationFn: (text: string) => post<{ tokens: SmsToken[] }>('sms-templates/tokenise/', { text }),
  });

export const useDryRun = () =>
  useMutation({
    mutationFn: (body: Omit<TemplateWrite, 'name'> & { template?: number | undefined }) =>
      post<DryRun>('sms-templates/dry-run/', body),
  });

export const useSaveTemplate = () =>
  useFinanceMutation(({ id, ...body }: TemplateWrite & { id?: number | undefined }) =>
    id === undefined
      ? post<SmsTemplate>('sms-templates/', body)
      : api<SmsTemplate>(`${FINANCE_API}/sms-templates/${String(id)}/`, {
          method: 'PATCH',
          body,
        }),
  );

export const useActivateTemplate = () =>
  useFinanceMutation((id: number) => post<SmsTemplate>(`sms-templates/${String(id)}/activate/`));

export const useArchiveTemplate = () =>
  useFinanceMutation((id: number) => post<SmsTemplate>(`sms-templates/${String(id)}/archive/`));

// Money out. A file goes as multipart, else JSON. Explaining closes a task (the bell, the tasks).
export interface ExpenseFields {
  title: string;
  category: ExpenseCategory;
  note?: string;
  file?: File | null | undefined;
}

function bodyOf(fields: Record<string, unknown>): FormData | Record<string, unknown> {
  const plain = Object.fromEntries(Object.entries(fields).filter(([, value]) => value != null));
  if (!(plain.file instanceof File)) return plain;
  const form = new FormData();
  for (const [key, value] of Object.entries(plain))
    form.append(key, value instanceof File ? value : String(value));
  return form;
}

export const useExplain = () =>
  useDecisionMutation(({ id, ...answer }: { id: number } & (ExpenseFields | { expense: number })) =>
    post<Expense>(`outgoing/${String(id)}/explain/`, bodyOf(answer)),
  );

export interface ExpenseWrite extends ExpenseFields {
  amount: number;
  account: number;
  at: string;
  /** The withdrawal SMS it is («همان برداشت است»). */
  withdrawal?: number | undefined;
  /** Not the withdrawal Django offered. */
  separate?: boolean | undefined;
}

export const useSaveExpense = () =>
  useDecisionMutation(({ id, ...body }: Partial<ExpenseWrite> & { id?: number | undefined }) =>
    id === undefined
      ? post<Expense>('expenses/', bodyOf({ ...body }))
      : api<Expense>(`${FINANCE_API}/expenses/${String(id)}/`, {
          method: 'PATCH',
          body: bodyOf({ ...body }),
        }),
  );

export const useDeleteExpense = () =>
  useDecisionMutation((id: number) =>
    api(`${FINANCE_API}/expenses/${String(id)}/`, { method: 'DELETE' }),
  );

/** A balance gap's reason: it closes the gap and its task (the bell). */
export const useExplainGap = () =>
  useDecisionMutation(({ id, note }: { id: number; note: string }) =>
    post<BalanceGap>(`gaps/${String(id)}/explain/`, { note }),
  );

export interface HandoverWrite {
  from: number;
  to: number;
  amount: number;
  rate?: number | undefined;
  note?: string | undefined;
}

/** A handover, waiting for its receiver: nothing moves until they accept (it opens their task). */
export const useGiveCash = () =>
  useDecisionMutation((body: HandoverWrite) => post<Handover>('handovers/', bodyOf({ ...body })));

/** The receiver got the money: both boxes move, and the task closes. */
export const useAcceptHandover = () =>
  useDecisionMutation((id: number) => post<Handover>(`handovers/${String(id)}/accept/`));

/** Called off while it waits («نگرفتم», or recorded wrong). */
export const useCancelHandover = () =>
  useDecisionMutation(({ id, reason }: { id: number; reason?: string | undefined }) =>
    post<Handover>(`handovers/${String(id)}/cancel/`, reason ? { reason } : {}),
  );
