import { http, HttpResponse } from 'msw';
import type {
  ContractPerson,
  ContractRow,
  ContractService,
  ContractsPage,
  OwnerChange,
  PlannedService,
} from '@/features/supervisor/api';
import { pendingHandoffs } from './handoff';
import { forbidden } from './session';
import { recordOwner, SERVICE_STAFF, startedCases } from './supervisor';

/**
 * Fake contracts page (lang `api/supervisor/v1/contracts.py`) and the bulk owner change
 * (`services/owners/`), built from the supervisor mock's cases and the handoff mock's new contracts.
 */

const API = '/api/supervisor/v1';
const PAGE_SIZE = 20;
/** The kind's team, as Django's `ServiceType.team` (lower-cased TeamType). */
const TEAM: Record<string, string> = { admission: 'executive', visa: 'visa' };
const KIND_NAMES: Record<string, string> = { admission: 'پذیرش', visa: 'ویزا' };
const COUNTRY_IDS: Record<string, number> = { آلمان: 1, ایتالیا: 2, کانادا: 3 };

const mayOwn = (team: string | null, person: { team: string | null }) =>
  person.team === 'executive' || (team !== null && person.team === team);

/** Django's `suggest_owner`: the least busy of the kind's team who covers the country. */
function suggest(team: string | null, country: string | null) {
  const own = SERVICE_STAFF.filter((person) => team !== null && person.team === team);
  const pool = own.length ? own : SERVICE_STAFF.filter((person) => mayOwn(team, person));
  const covering = pool.filter((person) => !country || person.countries.includes(country));
  return (
    [...(covering.length ? covering : pool)].sort((a, b) => a.services - b.services)[0]?.id ?? null
  );
}

function rows(): ContractRow[] | Response {
  const started = startedCases();
  if (started instanceof Response) return started;
  const fresh: ContractRow[] = pendingHandoffs().map(({ contract, customer, row }) => {
    const planned: PlannedService[] = row.features.flatMap((kind) =>
      row.countries.map((country) => ({
        kind,
        name: KIND_NAMES[kind] ?? kind,
        team: TEAM[kind] ?? null,
        country: { id: COUNTRY_IDS[country] ?? 0, name: country },
        suggested: suggest(TEAM[kind] ?? null, country),
      })),
    );
    return {
      case: contract.case,
      user: customer,
      name: row.name,
      file_number: null,
      lane: 'new',
      countries: row.countries,
      features: row.features,
      amount: row.amount,
      supervisors: [],
      handoff: {
        seller: row.seller,
        approved_at: row.approved_at,
        state: contract.state as 'signing' | 'payment' | 'supervisor',
        signed: contract.scans.length > 0,
        prepayment: contract.prepayment,
        suggested: row.suggested,
      },
      services: null,
      planned,
    };
  });
  const old: ContractRow[] = started.map(({ data, services }) => {
    const open: ContractService[] = services
      .filter((service) => service.status !== 'closed')
      .map((service) => {
        const team = TEAM[service.kind] ?? null;
        return {
          ...service,
          team,
          suggested: service.owner ? null : suggest(team, service.country),
        };
      });
    return {
      case: data.id,
      user: data.user,
      name: data.name,
      file_number: data.file_number,
      lane: open.some((service) => !service.owner) ? 'unowned' : 'active',
      countries: data.contract.countries,
      features: [],
      amount: null,
      // A supervisor on the staff list keeps their id (the «سرپرست» filter); others get a made-up one.
      supervisors: data.supervisors.map((name, index) => ({
        id: SERVICE_STAFF.find((person) => person.name === name)?.id ?? 900 + index,
        name,
      })),
      handoff: null,
      services: open,
      planned: null,
    };
  });
  return [...fresh, ...old];
}

function people(all: ContractRow[]): ContractPerson[] {
  return SERVICE_STAFF.map((person) => ({
    id: person.id,
    name: person.name,
    team: person.team,
    services: all.reduce(
      (sum, row) =>
        sum + (row.services ?? []).filter((service) => service.owner?.id === person.id).length,
      0,
    ),
    cases: person.services,
    countries: person.countries,
  }));
}

export const contractsHandlers = [
  http.get(`${API}/manager/contracts/`, ({ request }) => {
    const all = rows();
    if (all instanceof Response) return all;
    const url = new URL(request.url);
    const lane = url.searchParams.get('lane');
    const search = (url.searchParams.get('search') ?? '').trim();
    const owner = Number(url.searchParams.get('owner')) || null;
    const supervisor = url.searchParams.get('supervisor');
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
    // As Django: `none` is the started cases with nobody (a new contract has none until it starts).
    const supervised = (row: ContractRow) =>
      supervisor === 'none'
        ? row.lane !== 'new' && row.supervisors.length === 0
        : !Number(supervisor) || row.supervisors.some((one) => one.id === Number(supervisor));
    const filtered = all.filter(
      (row) =>
        (!search || row.name.includes(search) || String(row.file_number ?? '') === search) &&
        supervised(row),
    );
    const searched = filtered.filter(
      (row) => !owner || (row.services ?? []).some((service) => service.owner?.id === owner),
    );
    const counts = {
      all: searched.length,
      new: searched.filter((row) => row.lane === 'new').length,
      unowned: searched.filter((row) => row.lane === 'unowned').length,
      active: searched.filter((row) => row.lane === 'active').length,
    };
    const listed = lane ? searched.filter((row) => row.lane === lane) : searched;
    const body: ContractsPage = {
      count: listed.length,
      page_size: PAGE_SIZE,
      counts,
      enabled: true,
      results: listed.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      people: people(all),
      // Every service of the person on any page or lane, within the same search and supervisor.
      owned: owner
        ? filtered.flatMap((row) =>
            (row.services ?? [])
              .filter((service) => service.owner?.id === owner)
              .map((service) => ({ case: row.case, name: row.name, service })),
          )
        : null,
      owned_truncated: false,
    };
    return HttpResponse.json(body);
  }),

  http.post(`${API}/services/owners/`, async ({ request }) => {
    const started = startedCases();
    if (started instanceof Response) return forbidden();
    const { items } = (await request.json()) as { items: OwnerChange[]; remove_previous: boolean };
    if (!items.length) return HttpResponse.json({ items: ['required'] }, { status: 400 });
    const found = items.map((item) => {
      for (const { data, services } of started) {
        const service = services.find((entry) => entry.id === item.service);
        if (service) return { item, service, caseId: data.id };
      }
      return null;
    });
    const errors: Record<number, Record<string, string[]>> = {};
    found.forEach((entry, index) => {
      if (!entry) errors[index] = { service: ['invalid'] };
      else if (
        !SERVICE_STAFF.some(
          (p) => p.id === entry.item.owner && mayOwn(TEAM[entry.service.kind] ?? null, p),
        )
      )
        errors[index] = { owner: ["Choose an active person of the service's team."] };
    });
    if (Object.keys(errors).length) return HttpResponse.json({ items: errors }, { status: 400 });
    if (found.some((entry) => entry?.service.status === 'closed'))
      return HttpResponse.json({ detail: 'This service is closed.' }, { status: 409 });
    let changed = 0;
    for (const entry of found) {
      if (!entry) continue;
      const person = SERVICE_STAFF.find((p) => p.id === entry.item.owner);
      if (!person || entry.service.owner?.id === person.id) continue;
      entry.service.owner = { id: person.id, name: person.name };
      recordOwner(entry.caseId, `مسئول خدمت ${entry.service.name}: ${person.name}`);
      changed += 1;
    }
    return HttpResponse.json({ changed, removed: 0 });
  }),
];
