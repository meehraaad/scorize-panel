import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { SUPERVISOR_API, SUPERVISOR_KEY } from './common';
import type { ContractScope } from './contracts';

/**
 * One person of the team (GET manager/team/): everyone who may own a service (the executive team
 * and every kind's team), with their load over their open cases.
 */
export interface TeamPerson {
  id: number;
  name: string;
  /** TeamType name in lower case: executive, visa, search, … */
  team: string;
  countries: string[];
  /** How many open services they should carry; null: not set. */
  capacity: number | null;
  /** Their domains («سرپرست‌ها و دامنه‌ها»). */
  scopes: ContractScope[];
  cases: number;
  /** Cases with a customer message nobody on the team has answered yet. */
  waiting: number;
  waiting_since: string | null;
  /** Open services they own; null while client services are off. */
  services: number | null;
  tasks: number;
  overdue: number;
}

export interface TeamData {
  people: TeamPerson[];
  totals: {
    cases: number;
    waiting: number;
    no_supervisor: number;
    unowned_services: number | null;
  };
}

/** The manager's team page (`can_assign_supervisor`); also the supervisor filter's people. */
export const managerTeamQuery = queryOptions({
  queryKey: [...SUPERVISOR_KEY, 'manager', 'team'],
  queryFn: ({ signal }) => api<TeamData>(`${SUPERVISOR_API}/manager/team/`, { signal }),
});

/** What a move did: cases that changed hands, the services that went along, and the unowned ones
 * the new supervisor got as the case's only supervisor. */
export interface MoveResult {
  cases: number;
  services: number;
  filled: number;
}

/** One of a person's open cases, to choose which to move (GET manager/team/<id>/cases/). */
export interface PersonCase {
  id: number;
  name: string;
  file_number: number | null;
  /** The open services the person owns there. */
  services: { kind_name: string; country: string | null }[];
  waiting_since: string | null;
  /** Services nobody owns that the new supervisor would get (the person is its only supervisor). */
  filled: number;
}

export interface PersonCasesData {
  count: number;
  page_size: number;
  /** Over all their open cases: what moving all of them moves. */
  summary: { cases: number; services: number; waiting: number; filled: number };
  results: PersonCase[];
}

export const personCasesQuery = (person: number, page: number, search: string) =>
  queryOptions({
    queryKey: [...SUPERVISOR_KEY, 'manager', 'team', person, 'cases', { page, search }],
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({ page: String(page) });
      if (search) query.set('search', search);
      return api<PersonCasesData>(`${SUPERVISOR_API}/manager/team/${person}/cases/?${query}`, {
        signal,
      });
    },
  });

/**
 * Moves a person's cases to another (POST manager/move/): the chosen ones, or with no `cases` all
 * their open ones. Their open services on those cases go along; the customer pages refresh too.
 */
export function useMoveCases() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { person: number; to: number; cases?: readonly number[] }) =>
      api<MoveResult>(`${SUPERVISOR_API}/manager/move/`, { method: 'POST', body }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: SUPERVISOR_KEY }),
        client.invalidateQueries({ queryKey: ['executive', 'customer-workspace'] }),
      ]),
  });
}
