import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { SUPERVISOR_API, SUPERVISOR_KEY } from './common';
import { useSupervisorMutation } from './case';
import type { CaseService } from './services';

/**
 * The executive manager's contracts page («قراردادها», lang `api/supervisor/v1/contracts.py`): every
 * contract in one list, so the new ones, the started ones with a service nobody owns and the rest
 * are chosen for in one place. Managers only (`can_assign_supervisor`). Mock: src/mocks/contracts.ts.
 */

export const CONTRACT_LANES = ['new', 'unowned', 'active'] as const;
export type ContractLane = (typeof CONTRACT_LANES)[number];

export interface ContractHandoff {
  seller: string;
  approved_at: string | null;
  /** supervisor: signed and prepaid, ready to start. */
  state: 'signing' | 'payment' | 'supervisor';
  signed: boolean;
  prepayment: {
    payment_id: number;
    amount: number;
    status: 'unpaid' | 'review' | 'declined' | 'paid';
  } | null;
  /** The suggested supervisor (the contract's countries, fewest active cases). */
  suggested: number | null;
}

/** A service a new contract gets when it starts, as Django's sync will make it. */
export interface PlannedService {
  kind: string;
  name: string;
  /** The kind's team (TeamType in lower case): who besides the executive team may own it. */
  team: string | null;
  country: { id: number; name: string } | null;
  suggested: number | null;
}

export interface ContractService extends CaseService {
  team: string | null;
  /** For one nobody owns: the board's suggestion (domain, team, load ÷ capacity). */
  suggested: number | null;
  /** For one nobody owns: since when. */
  waiting_since: string | null;
}

export interface ContractRow {
  case: number;
  name: string;
  file_number: number | null;
  lane: ContractLane;
  countries: string[];
  features: string[];
  /** Toman. */
  amount: number | null;
  /** The customer's user id: their page (`/executive/customers/<user>`). */
  user: number;
  supervisors: { id: number; name: string }[];
  /** A new contract: its signature and prepayment. */
  handoff: ContractHandoff | null;
  /** A started case's open and paused services; null while client services are off. */
  services: ContractService[] | null;
  /** A new contract's services-to-be; null while client services are off. */
  planned: PlannedService[] | null;
}

/** One domain of a person: a kind (null: every kind) in a country (null: every country). */
export interface ContractScope {
  kind: string | null;
  kind_name: string | null;
  country: string | null;
  leads: boolean;
}

export interface ContractPerson {
  id: number;
  name: string;
  team: string | null;
  /** Their load: open and paused services on live cases (the same number on every page). */
  services: number;
  /** Live cases they supervise. */
  cases: number;
  /** How many open services they should carry; null: not set. */
  capacity: number | null;
  countries: string[];
  scopes: ContractScope[];
}

/** The board's tiles, over the filtered contracts. */
export interface ContractStats {
  unowned_services: number;
  oldest_unowned_since: string | null;
  ready: number;
}

export interface ContractsPage {
  count: number;
  page_size: number;
  counts: Record<'all' | ContractLane, number>;
  /** Client services are on (owners, planned services). */
  enabled: boolean;
  stats: ContractStats;
  /** The active service kinds: the page's chips. */
  kinds: { key: string; name: string }[];
  results: ContractRow[];
  people: ContractPerson[];
  /** With `owner`: every service of theirs in the filtered cases, on any page (at most 500). */
  owned: ContractOwned[] | null;
  owned_truncated: boolean;
}

/** One of the chosen person's services, from any page. */
export interface ContractOwned {
  case: number;
  name: string;
  service: ContractService;
}

/** A supervisor's id, or `none`: started cases without one. */
export type ContractSupervisor = number | 'none';

export interface ContractsFilter {
  lane: ContractLane | null;
  search: string;
  owner: number | null;
  supervisor: ContractSupervisor | null;
  /** A service kind's key: cases with such a service, showing only those. */
  kind: string | null;
  page: number;
}

/** The filter the page reads from its address. */
export function contractsFilterOf(params: URLSearchParams): ContractsFilter {
  const lane = params.get('lane');
  const owner = Number(params.get('owner'));
  const supervisor = params.get('supervisor');
  const supervisorId = Number(supervisor);
  return {
    lane: (CONTRACT_LANES as readonly string[]).includes(lane ?? '')
      ? (lane as ContractLane)
      : null,
    search: params.get('search') ?? '',
    owner: Number.isInteger(owner) && owner > 0 ? owner : null,
    supervisor:
      supervisor === 'none'
        ? 'none'
        : Number.isInteger(supervisorId) && supervisorId > 0
          ? supervisorId
          : null,
    kind: params.get('kind') || null,
    page: Math.max(1, Number(params.get('page')) || 1),
  };
}

export const contractsQuery = (filter: ContractsFilter) => {
  const query = new URLSearchParams();
  if (filter.lane) query.set('lane', filter.lane);
  if (filter.search.trim()) query.set('search', filter.search.trim());
  if (filter.owner) query.set('owner', String(filter.owner));
  if (filter.supervisor !== null) query.set('supervisor', String(filter.supervisor));
  if (filter.kind) query.set('kind', filter.kind);
  if (filter.page > 1) query.set('page', String(filter.page));
  const search = query.toString();
  return queryOptions({
    queryKey: [...SUPERVISOR_KEY, 'contracts', filter],
    queryFn: ({ signal }) =>
      api<ContractsPage>(`${SUPERVISOR_API}/manager/contracts/${search ? `?${search}` : ''}`, {
        signal,
      }),
    placeholderData: keepPreviousData,
  });
};

/** Who may own a service of a kind of `team`: that team and the executive team (Django's rule). */
export function mayOwn(person: Pick<ContractPerson, 'team'>, team: string | null) {
  return person.team === 'executive' || (team !== null && person.team === team);
}

export interface OwnerChange {
  service: number;
  owner: number;
}

/** What `services/owners/undo/` takes to put a change back (by the same person, within 10 minutes). */
export interface OwnersUndo {
  items: { service: number; owner: number | null }[];
  added: { case: number; staff: number }[];
  removed: { case: number; staff: number }[];
}

export interface OwnersResult {
  changed: number;
  removed: number;
  undo: OwnersUndo;
}

/** Several owners in one go, all or nothing (`services/owners/`); `notify` tells each new owner. */
export function useBulkOwners() {
  return useSupervisorMutation(
    ({
      items,
      removePrevious,
      notify = false,
    }: {
      items: OwnerChange[];
      removePrevious: boolean;
      notify?: boolean;
    }) =>
      api<OwnersResult>(`${SUPERVISOR_API}/services/owners/`, {
        method: 'POST',
        body: { items, remove_previous: removePrevious, notify },
      }),
  );
}

/** Puts a change back (409 `changed_since` once someone changed them again, or after 10 minutes). */
export function useUndoOwners() {
  return useSupervisorMutation((undo: OwnersUndo) =>
    api(`${SUPERVISOR_API}/services/owners/undo/`, { method: 'POST', body: undo }),
  );
}

export interface PlannedOwner {
  kind: string;
  country: number | null;
  owner: number;
}

/** Starts a new contract's case with its supervisor and the owners chosen for its services. */
export function useStartCase() {
  return useSupervisorMutation(
    ({ id, supervisor, owners }: { id: number; supervisor: number; owners: PlannedOwner[] }) =>
      api(`${SUPERVISOR_API}/handoffs/${String(id)}/`, {
        method: 'POST',
        body: { supervisor, owners },
      }),
  );
}
