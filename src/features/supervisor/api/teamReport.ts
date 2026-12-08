import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { SUPERVISOR_API, SUPERVISOR_KEY, type CaseStage } from './common';
import type { TeamPerson } from './manager';

export const TEAM_REPORT_PERIODS = ['month', 'last_month', 'quarter'] as const;
export type TeamReportPeriod = (typeof TEAM_REPORT_PERIODS)[number];
export const TEAM_REPORT_AGAINST = ['previous', 'year'] as const;
export type TeamReportAgainst = (typeof TEAM_REPORT_AGAINST)[number];

/** One period's numbers for the whole team (GET manager/report/ → `numbers`, `against`). */
export interface TeamReportNumbers {
  submitted: number;
  results: number;
  accepted: number;
  /** Visas granted and refused. */
  granted: number;
  refused: number;
  /** Percent of customer messages answered the same day; null: none answered. */
  same_day: number | null;
  median_minutes: number | null;
  answered: number;
  /** Percent of due tasks done on time; null: none due. */
  on_time: number | null;
}

export interface TeamReportPersonNumbers {
  accepted: number;
  median_minutes: number | null;
  answered: number;
  on_time: number | null;
}

export interface TeamReportPerson extends TeamPerson {
  /** Open services this person should carry; null: not set. */
  capacity: number | null;
  scopes: { kind: string | null; country: string | null; leads: boolean }[];
  now: TeamReportPersonNumbers;
  against: TeamReportPersonNumbers;
}

export interface TeamReportStage {
  /** Null: services with no stage. */
  name: string | null;
  open: number;
  median_days: number | null;
}

export interface TeamReportKind {
  key: string;
  name: string;
  open: number;
  stages: TeamReportStage[];
}

/** The executive manager's report on the whole executive and visa team (lang team_report.py). */
export interface TeamReportData {
  period: { start: string; end: string };
  compared: { start: string; end: string; against: TeamReportAgainst };
  numbers: TeamReportNumbers;
  against: TeamReportNumbers;
  goals: { same_day: number; on_time: number };
  alerts: {
    unowned_services: number | null;
    waiting_over_day: number;
    documents_waiting: number;
    documents_oldest_at: string | null;
    idle: number;
    missed: number;
    no_supervisor: number;
    visas_waiting: number;
  };
  months: { month: string; submitted: number; accepted: number; visas: number }[];
  /** Null while client services are off. */
  stages: TeamReportKind[] | null;
  people: TeamReportPerson[];
  countries: {
    country: string;
    submitted: number;
    accepted: number;
    rejected: number;
    waiting: number;
  }[];
  idle: {
    id: number;
    user: number;
    name: string;
    stage: CaseStage;
    days: number;
    supervisors: string[];
  }[];
  missed: {
    application: number;
    applicant: { id: number; user: number; name: string };
    university: string;
    deadline: string;
    reason: string | null;
  }[];
}

export interface TeamReportFilter {
  period: TeamReportPeriod;
  against: TeamReportAgainst;
}

const oneOf = <T extends string>(options: readonly T[], value: string | null, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

/** The report's period and compared period, from the address (`?period=`, `?against=`). */
export function teamReportFilterOf(params: URLSearchParams): TeamReportFilter {
  return {
    period: oneOf(TEAM_REPORT_PERIODS, params.get('period'), 'month'),
    against: oneOf(TEAM_REPORT_AGAINST, params.get('against'), 'previous'),
  };
}

export const TEAM_REPORT_KEY = [...SUPERVISOR_KEY, 'manager', 'report'] as const;

export const teamReportQuery = (filter: TeamReportFilter) =>
  queryOptions({
    queryKey: [...TEAM_REPORT_KEY, filter.period, filter.against],
    queryFn: ({ signal }) =>
      api<TeamReportData>(
        `${SUPERVISOR_API}/manager/report/?period=${filter.period}&against=${filter.against}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  });

/** This period's number less the other period's; null when either is missing. */
export function changeOf(now: number | null, before: number | null) {
  return now === null || before === null ? null : now - before;
}
