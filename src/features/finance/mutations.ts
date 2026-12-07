import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ACCOUNT_KEY } from '@/lib/account/api';
import { ApiError, api } from '@/lib/api/client';
import { SALES_KEY } from '@/lib/sales/api';
import { TASKS_KEY } from '@/lib/tasks/api';
import {
  ACCOUNTS_KEY,
  CASH_KEY,
  DEVICES_KEY,
  FINANCE_API,
  FINANCE_KEY,
  FLOW_KEY,
  OUTGOING_KEY,
  setupKey,
  TEMPLATES_KEY,
  type Account,
  type BalanceGap,
  type CardTone,
  type AccountKind,
  type Currency,
  type DryRun,
  type Expense,
  type ExpenseCategory,
  type Handover,
  type Pairing,
  type SetupCheck,
  type SetupDirection,
  type SmsPart,
  type SmsSetup,
  type SmsTemplate,
  type SmsToken,
  type SmsUnit,
} from './api';
import { BOARD_KEY, type RecurringPayment } from './boardApi';

/**
 * The writes of `./api`, apart from its queries: the routes' page data imports those, so this code
 * comes with the pages that change something. Each write refreshes the lists it changes, without
 * waiting for them (the dialog closes at once); a refusal because the data moved on meanwhile
 * (gone, decided by someone else, not enough left) refreshes them too, so what the page says next
 * is true.
 */
type Keys = readonly (readonly unknown[])[];

const BELL: Keys = [TASKS_KEY, [...ACCOUNT_KEY, 'notifications']];
/** A payment decided: the finance lists, the bell, and the payment's state on the sales pages. */
const DECISION: Keys = [FINANCE_KEY, ...BELL, SALES_KEY];
/** Money out or moved: where it shows, the balances, and the asks it closes. */
const MONEY: Keys = [OUTGOING_KEY, FLOW_KEY, CASH_KEY, ACCOUNTS_KEY, BOARD_KEY, ...BELL];

function stale(error: unknown) {
  if (!(error instanceof ApiError)) return false;
  return (
    error.status === 404 ||
    error.status === 409 ||
    (error.body as { code?: unknown } | null)?.code === 'not_enough'
  );
}

function useWrite<V, T>(send: (value: V) => Promise<T>, keys: Keys = [FINANCE_KEY]) {
  const client = useQueryClient();
  const refresh = () => {
    for (const queryKey of keys) void client.invalidateQueries({ queryKey });
  };
  return useMutation({
    mutationFn: send,
    onSuccess: refresh,
    onError: (error) => {
      if (stale(error)) refresh();
    },
  });
}

const post = <T>(path: string, body: unknown = {}) =>
  api<T>(`${FINANCE_API}/${path}`, { method: 'POST', body });

// Receipts and deposits: confirm and decline go through Django's one settle path (`decide`).
export const useConfirmReceipt = () =>
  useWrite(
    ({ id, deposit }: { id: number; deposit?: number | undefined }) =>
      post(`receipts/${String(id)}/confirm/`, deposit === undefined ? {} : { deposit }),
    DECISION,
  );

export const useDeclineReceipt = () =>
  useWrite(
    ({ id, reason }: { id: number; reason: string }) =>
      post(`receipts/${String(id)}/decline/`, { reason }),
    DECISION,
  );

export const useLinkDeposit = () =>
  useWrite(
    ({ id, payment }: { id: number; payment: number }) =>
      post(`deposits/${String(id)}/link/`, { payment }),
    DECISION,
  );

export const useDismissDeposit = () =>
  useWrite(({ id, reason }: { id: number; reason: string }) =>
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
  description?: string;
  /** Its card's colour; '' goes back to its bank's. */
  color?: CardTone | '';
  /** The holder's staff id (managers of every account only); left out on a new one: whoever adds it. */
  manager?: number;
}

export const useNewAccount = () =>
  useWrite((body: AccountWrite) => post<Account>('accounts/', body));

export const useEditAccount = () =>
  useWrite(({ id, ...body }: AccountWrite & { id: number }) =>
    api<Account>(`${FINANCE_API}/accounts/${String(id)}/`, { method: 'PATCH', body }),
  );

export const useDeactivateAccount = () =>
  useWrite(({ id, move_to }: { id: number; move_to?: number | undefined }) =>
    post<{ moved: number; kept: number; move_to: number | null }>(
      `accounts/${String(id)}/deactivate/`,
      move_to === undefined ? {} : { move_to },
    ),
  );

// The answer holds the one-time code, shown once: not kept in the mutation cache.
export const usePairing = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (
      body: { wallets: number[]; setup?: number } | { device: number; setup?: number },
    ) => post<Pairing>('devices/pairings/', body),
    gcTime: 0,
    onSuccess: () => client.invalidateQueries({ queryKey: DEVICES_KEY }),
  });
};

// The popup's own writes answer the whole state: it replaces the cached one.
const setupPath = (account: number, tail = '') =>
  `${FINANCE_API}/accounts/${String(account)}/sms/setup/${tail}`;

function useSetupWrite<V>(account: number, send: (value: V) => Promise<SmsSetup>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: (state) => {
      client.setQueryData(setupKey(account), state);
      void client.invalidateQueries({ queryKey: DEVICES_KEY });
      void client.invalidateQueries({ queryKey: TEMPLATES_KEY });
    },
    onError: (error) => {
      if (stale(error)) void client.invalidateQueries({ queryKey: setupKey(account) });
    },
  });
}

/** The pasted deposit and withdrawal; '' clears one. */
export const useSetupSamples = (account: number) =>
  useSetupWrite(account, (body: { version: number; in?: string; out?: string }) =>
    api<SmsSetup>(setupPath(account), { method: 'PATCH', body }),
  );

export const useSetupPhone = (account: number) =>
  useSetupWrite(account, (device: number) =>
    api<SmsSetup>(setupPath(account, 'phone/'), { method: 'POST', body: { device } }),
  );

export const useSetupActivate = (account: number) =>
  useSetupWrite(
    account,
    (
      body:
        | { version: number; template: number }
        | { version: number; parts: SmsPart[]; unit: SmsUnit; name: string },
    ) => api<SmsSetup>(setupPath(account, 'activate/'), { method: 'POST', body }),
  );

export const useSetupTokenise = (account: number) =>
  useMutation({
    mutationFn: (direction: SetupDirection) =>
      api<{ tokens: SmsToken[] }>(setupPath(account, 'tokenise/'), {
        method: 'POST',
        body: { direction },
      }),
  });

export const useSetupCheck = (account: number) =>
  useMutation({
    mutationFn: (body: { parts: SmsPart[]; unit: SmsUnit }) =>
      api<SetupCheck>(setupPath(account, 'check/'), { method: 'POST', body }),
  });

export const useRevokeDevice = () =>
  useWrite((id: number) => post(`devices/${String(id)}/revoke/`), [DEVICES_KEY]);

// Bank-SMS templates. Tokenise and the dry run store nothing, so they refresh no list.
export interface TemplateWrite {
  name: string;
  unit: SmsUnit;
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
  useWrite(
    ({ id, ...body }: TemplateWrite & { id?: number | undefined }) =>
      id === undefined
        ? post<SmsTemplate>('sms-templates/', body)
        : api<SmsTemplate>(`${FINANCE_API}/sms-templates/${String(id)}/`, {
            method: 'PATCH',
            body,
          }),
    [TEMPLATES_KEY],
  );

/** Adds the banks' starting templates that are missing, as shared drafts. */
export const useAddPresets = () =>
  useWrite(
    () => post<{ added: string[]; missing: string[] }>('sms-templates/presets/'),
    [TEMPLATES_KEY],
  );

export const useActivateTemplate = () =>
  useWrite(
    (id: number) => post<SmsTemplate>(`sms-templates/${String(id)}/activate/`),
    [TEMPLATES_KEY],
  );

export const useArchiveTemplate = () =>
  useWrite(
    (id: number) => post<SmsTemplate>(`sms-templates/${String(id)}/archive/`),
    [TEMPLATES_KEY],
  );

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
  useWrite(
    ({ id, ...answer }: { id: number } & (ExpenseFields | { expense: number })) =>
      post<Expense>(`outgoing/${String(id)}/explain/`, bodyOf(answer)),
    MONEY,
  );

export interface ExpenseWrite extends ExpenseFields {
  amount: number;
  account: number;
  at: string;
  /** The withdrawal SMS it is («همان برداشت است»). */
  withdrawal?: number | undefined;
  /** Not the withdrawal Django offered. */
  separate?: boolean | undefined;
  /** The recurring payment it pays, and for which Persian month (`1405-09`): once a month. */
  recurring?: number | undefined;
  /** The writer whose month's delivered orders it pays (with `period`): once a month. */
  writer?: number | undefined;
  period?: string | undefined;
}

export const useSaveExpense = () =>
  useWrite(
    ({ id, ...body }: Partial<ExpenseWrite> & { id?: number | undefined }) =>
      id === undefined
        ? post<Expense>('expenses/', bodyOf({ ...body }))
        : api<Expense>(`${FINANCE_API}/expenses/${String(id)}/`, {
            method: 'PATCH',
            body: bodyOf({ ...body }),
          }),
    MONEY,
  );

export const useDeleteExpense = () =>
  useWrite(
    (id: number) => api(`${FINANCE_API}/expenses/${String(id)}/`, { method: 'DELETE' }),
    MONEY,
  );

/** A balance gap's reason: it closes the gap and its task (the bell). */
export const useExplainGap = () =>
  useWrite(
    ({ id, note }: { id: number; note: string }) =>
      post<BalanceGap>(`gaps/${String(id)}/explain/`, { note }),
    [FLOW_KEY, ...BELL],
  );

export interface HandoverWrite {
  from: number;
  to: number;
  amount: number;
  /** Between two currencies: what arrived, in the receiver's unit. */
  received?: number | undefined;
  rate?: number | undefined;
  note?: string | undefined;
}

/** A handover, waiting for its receiver: nothing moves until they accept (it opens their task). */
export const useGiveCash = () =>
  useWrite((body: HandoverWrite) => post<Handover>('handovers/', bodyOf({ ...body })), MONEY);

/** The receiver got the money: both boxes move, and the task closes. */
export const useAcceptHandover = () =>
  useWrite((id: number) => post<Handover>(`handovers/${String(id)}/accept/`), MONEY);

/** Called off while it waits («نگرفتم», or recorded wrong). */
export const useCancelHandover = () =>
  useWrite(
    ({ id, reason }: { id: number; reason?: string | undefined }) =>
      post<Handover>(`handovers/${String(id)}/cancel/`, reason ? { reason } : {}),
    MONEY,
  );

export type RecurringWrite = Omit<RecurringPayment, 'id'>;

/** A recurring payment added or changed (a manager of all expenses). */
export const useSaveRecurring = () =>
  useWrite(
    ({ id, ...body }: Partial<RecurringWrite> & { id?: number | undefined }) =>
      id === undefined
        ? post<RecurringPayment>('recurring/', body)
        : api<RecurringPayment>(`${FINANCE_API}/recurring/${String(id)}/`, {
            method: 'PATCH',
            body,
          }),
    [BOARD_KEY],
  );

/** A task for an instalment's seller to follow it up (once a day). */
export const useRemindInstalment = () =>
  useWrite(
    (id: number) => post<{ to: string | null }>(`obligations/receivables/${String(id)}/remind/`),
    [BOARD_KEY, ...BELL],
  );
