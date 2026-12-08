import { http, HttpResponse } from 'msw';
import type {
  ContractPerson,
  ContractRow,
  ContractScope,
  ContractService,
  ContractsPage,
  OwnerChange,
  OwnersUndo,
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
const DAY = 86_400_000;
/** Each person's capacity and domains (lang: `SupportStaff.service_capacity`, `SupervisorScope`). */
const CAPACITY: Record<number, number | null> = { 7: 20, 11: 24, 21: 22 };
const SCOPES: Record<number, ContractScope[]> = {
  7: [{ kind: 'admission', kind_name: 'پذیرش', country: 'کانادا', leads: false }],
  21: [{ kind: 'visa', kind_name: 'ویزا', country: null, leads: true }],
};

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
          waiting_since: service.owner
            ? null
            : new Date(Date.now() - ((service.id % 5) + 1) * DAY).toISOString(),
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
    capacity: CAPACITY[person.id] ?? null,
    countries: person.countries,
    scopes: SCOPES[person.id] ?? [],
  }));
}

/** The services a row shows under a kind filter (a new contract: its planned ones). */
function ofKind(row: ContractRow, kind: string | null): ContractRow | null {
  if (!kind) return row;
  const services = row.services?.filter((service) => service.kind === kind) ?? null;
  const planned = row.planned?.filter((service) => service.kind === kind) ?? null;
  if (!(services?.length ?? 0) && !(planned?.length ?? 0)) return null;
  return { ...row, services, planned };
}

/** What each change replaced, for `services/owners/undo/` (one undo, by whoever made it). */
let lastUndo: string | null = null;

export const contractsHandlers = [
  http.get(`${API}/manager/contracts/`, ({ request }) => {
    const all = rows();
    if (all instanceof Response) return all;
    const url = new URL(request.url);
    const lane = url.searchParams.get('lane');
    const search = (url.searchParams.get('search') ?? '').trim();
    const owner = Number(url.searchParams.get('owner')) || null;
    const supervisor = url.searchParams.get('supervisor');
    const kind = url.searchParams.get('kind');
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
    // As Django: `none` is the started cases with nobody (a new contract has none until it starts).
    const supervised = (row: ContractRow) =>
      supervisor === 'none'
        ? row.lane !== 'new' && row.supervisors.length === 0
        : !Number(supervisor) || row.supervisors.some((one) => one.id === Number(supervisor));
    const filtered = all
      .filter(
        (row) =>
          (!search || row.name.includes(search) || String(row.file_number ?? '') === search) &&
          supervised(row),
      )
      .flatMap((row) => ofKind(row, kind) ?? []);
    const searched = filtered.filter(
      (row) => !owner || (row.services ?? []).some((service) => service.owner?.id === owner),
    );
    const counts = {
      all: searched.length,
      new: searched.filter((row) => row.lane === 'new').length,
      unowned: searched.filter((row) => row.lane === 'unowned').length,
      active: searched.filter((row) => row.lane === 'active').length,
    };
    const ready = (row: ContractRow) => row.handoff?.state === 'supervisor';
    // The board's order: new and ready, unowned, new and waiting, active.
    const rank = (row: ContractRow) =>
      row.lane === 'new' ? (ready(row) ? 0 : 2) : row.lane === 'unowned' ? 1 : 3;
    const listed = (lane ? searched.filter((row) => row.lane === lane) : searched)
      .map((row, index) => ({ row, index }))
      .sort((a, b) => rank(a.row) - rank(b.row) || a.index - b.index)
      .map(({ row }) => row);
    const unowned = searched
      .filter((row) => row.lane !== 'new')
      .flatMap((row) => (row.services ?? []).filter((service) => !service.owner));
    const body: ContractsPage = {
      count: listed.length,
      page_size: PAGE_SIZE,
      counts,
      enabled: true,
      stats: {
        unowned_services: unowned.length,
        oldest_unowned_since:
          unowned.map((service) => service.waiting_since ?? '').sort()[0] || null,
        ready: searched.filter(ready).length,
      },
      kinds: Object.entries(KIND_NAMES).map(([key, name]) => ({ key, name })),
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
    const undo: OwnersUndo = { items: [], added: [], removed: [] };
    for (const entry of found) {
      if (!entry) continue;
      const person = SERVICE_STAFF.find((p) => p.id === entry.item.owner);
      if (!person || entry.service.owner?.id === person.id) continue;
      undo.items.push({ service: entry.service.id, owner: entry.service.owner?.id ?? null });
      entry.service.owner = { id: person.id, name: person.name };
      recordOwner(entry.caseId, `مسئول خدمت ${entry.service.name}: ${person.name}`);
      changed += 1;
    }
    lastUndo = JSON.stringify(undo);
    return HttpResponse.json({ changed, removed: 0, undo });
  }),

  // As Django: only the last change, once (409 `changed_since` otherwise).
  http.post(`${API}/services/owners/undo/`, async ({ request }) => {
    const started = startedCases();
    if (started instanceof Response) return forbidden();
    const body = (await request.json()) as OwnersUndo;
    if (JSON.stringify(body) !== lastUndo)
      return HttpResponse.json(
        { detail: 'These services changed since.', code: 'changed_since' },
        { status: 409 },
      );
    lastUndo = null;
    for (const item of body.items)
      for (const { services } of started) {
        const service = services.find((entry) => entry.id === item.service);
        if (!service) continue;
        const person = SERVICE_STAFF.find((p) => p.id === item.owner);
        service.owner = person ? { id: person.id, name: person.name } : null;
      }
    return new HttpResponse(null, { status: 204 });
  }),
];
