import { useQuery } from '@tanstack/react-query';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavigationType, useNavigationType, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Choices';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs, SearchField } from '@/components/ui/Filters';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pager } from '@/components/ui/Pager';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useFormat } from '@/lib/i18n/useFormat';
import {
  CONTRACT_LANES,
  contractsFilterOf,
  contractsQuery,
  type ContractLane,
  type ContractService,
} from '../api';
import { ContractCard } from './ContractCard';
import { OwnerDialog } from './OwnerDialog';

type LaneFilter = 'all' | ContractLane;

/** The hero's figures, each a shortcut to its lane. */
const HERO_LANES: { key: LaneFilter; tone: string }[] = [
  { key: 'new', tone: 'text-hero-current' },
  { key: 'unowned', tone: 'text-hero-danger' },
  { key: 'active', tone: 'text-on-hero' },
  { key: 'all', tone: 'text-on-hero' },
];
type View = 'customers' | 'people';

/**
 * «قراردادها»: every contract in one list (lang `api/supervisor/v1/contracts.py`). New ones are
 * started here with their supervisor and each service's owner; a started case's owners change one
 * at a time, a whole customer at once, or for the chosen services of several customers together.
 * «بر اساس کارشناس» lists one person's cases, to hand all their services over (leave, leaving).
 */
export default function ContractsPage() {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const [params, setParams] = useSearchParams();
  const filter = contractsFilterOf(params);
  // The box's own text: the address follows it (deferred), and it follows the address only when
  // something else changed it (Back, a link), never mid-typing.
  const [search, setSearch] = useState(filter.search);
  const written = useRef(filter.search);
  const typed = useDeferredValue(search);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [picking, setPicking] = useState<readonly number[] | null>(null);
  const view: View = filter.owner ? 'people' : ((params.get('view') as View | null) ?? 'customers');
  const { data, isPending, isPlaceholderData } = useQuery(contractsQuery(filter));

  /** Every filter lives in the address; a change starts again from page 1 with nothing chosen. */
  const update = (patch: Record<string, string | null>, keepPage = false) => {
    setSelected(new Set());
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (!keepPage) next.delete('page');
        for (const [key, value] of Object.entries(patch)) {
          if (value === null || value === '') next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  };

  useEffect(() => {
    const next = typed.trim();
    if (next === written.current) return;
    written.current = next;
    update({ search: next || null });
    // Only the typed text writes the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);
  // Our own writes replace the entry and may land after more typing: only Back, Forward or a link
  // (pop, push) bring a search the box doesn't have.
  const navigation = useNavigationType();
  useEffect(() => {
    if (navigation === NavigationType.Replace || filter.search === written.current) return;
    written.current = filter.search;
    setSearch(filter.search);
  }, [filter.search, navigation]);

  // Every started service on the page (and, with a person, all of theirs on any page), to name
  // what is chosen and what the owner dialog changes.
  const services = useMemo(() => {
    const map = new Map<number, { service: ContractService; caseName: string; caseId: number }>();
    for (const row of data?.results ?? [])
      for (const service of row.services ?? [])
        map.set(service.id, { service, caseName: row.name, caseId: row.case });
    for (const item of data?.owned ?? [])
      if (!map.has(item.service.id))
        map.set(item.service.id, { service: item.service, caseName: item.name, caseId: item.case });
    return map;
  }, [data]);
  const chosenCases = new Set([...selected].map((id) => services.get(id)?.caseId));

  const toggle = (ids: readonly number[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const counts = data?.counts;
  const lane: LaneFilter = filter.lane ?? 'all';
  const pages = data ? Math.max(1, Math.ceil(data.count / data.page_size)) : 1;
  const person = data?.people.find((one) => one.id === filter.owner);
  const theirs = person ? (data?.owned ?? []).map((item) => item.service.id) : [];
  const supervisors = (data?.people ?? []).filter((one) => one.team === 'executive');

  return (
    <PageStack>
      <PageHeader title={t('contracts.title')} subtitle={t('contracts.subtitle')} />

      {counts && (
        <section
          aria-label={t('contracts.summary')}
          className="grid grid-cols-2 gap-2.5 rounded-card-sm bg-hero p-4 text-on-hero shadow-hero lg:grid-cols-4 lg:gap-3 lg:rounded-card lg:p-6"
        >
          {HERO_LANES.map(({ key, tone }) => (
            <button
              key={key}
              type="button"
              onClick={() => update({ lane: key === 'all' ? null : key })}
              className="flex min-h-tap flex-col items-start gap-1 rounded-2xl bg-hero-raised px-4 py-3 text-start hover:bg-hero-line"
            >
              <span className="text-label text-on-hero-2">{t(`contracts.lane.${key}`)}</span>
              <span className={`text-title leading-none font-extrabold tabular-nums ${tone}`}>
                {f.number(counts[key])}
              </span>
            </button>
          ))}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <FilterTabs<View>
          label={t('contracts.view.label')}
          look="pills"
          value={view}
          onChange={(value) =>
            update(value === 'customers' ? { view: null, owner: null } : { view: value })
          }
          options={[
            { value: 'customers', label: t('contracts.view.customers') },
            { value: 'people', label: t('contracts.view.people') },
          ]}
        />
        <SearchField
          label={t('contracts.search')}
          placeholder={t('contracts.search')}
          value={search}
          onChange={setSearch}
        />
        <div className="w-full sm:w-auto sm:min-w-[200px] sm:flex-[0_1_240px]">
          <SelectField
            label={t('contracts.supervisor.label')}
            hideLabel
            value={filter.supervisor === null ? '' : String(filter.supervisor)}
            onChange={(value) => update({ supervisor: value || null })}
            options={[
              { value: '', label: t('contracts.supervisor.all') },
              { value: 'none', label: t('contracts.supervisor.none') },
              ...supervisors.map((one) => ({
                value: String(one.id),
                label: t('contracts.supervisor.option', { name: one.name }),
              })),
            ]}
          />
        </div>
      </div>

      {view === 'people' && data && (
        <div className="flex flex-wrap items-end gap-3 rounded-card-sm bg-surface p-4 shadow-panel lg:p-5">
          <div className="min-w-[260px] flex-1">
            <SelectField
              label={t('contracts.people.label')}
              value={person ? String(person.id) : ''}
              onChange={(value) => update({ owner: value || null })}
              options={[
                { value: '', label: t('contracts.people.choose') },
                ...data.people.map((one) => ({
                  value: String(one.id),
                  label: t('contracts.people.option', {
                    name: one.name,
                    team: t(`contracts.team.${one.team ?? 'other'}`, {
                      defaultValue: t('contracts.team.other'),
                    }),
                    n: f.number(one.services),
                  }),
                })),
              ]}
            />
          </div>
          {person && (
            <Button
              disabled={theirs.length === 0}
              onClick={() => {
                toggle(theirs, true);
                setPicking(theirs);
              }}
            >
              {t('contracts.people.moveAll', { n: f.number(theirs.length) })}
            </Button>
          )}
          <p className="m-0 w-full text-small text-text-2">{t('contracts.people.hint')}</p>
        </div>
      )}

      {counts && (
        <FilterTabs<LaneFilter>
          label={t('contracts.lane.label')}
          value={lane}
          onChange={(value) => update({ lane: value === 'all' ? null : value })}
          options={(['all', ...CONTRACT_LANES] as const).map((key) => ({
            value: key,
            label: t(`contracts.lane.${key}`),
            count: f.number(counts[key]),
          }))}
        />
      )}

      {isPending || !data ? (
        <SkeletonRows rows={4} />
      ) : data.results.length === 0 ? (
        <EmptyState variant="card">{t('contracts.empty')}</EmptyState>
      ) : (
        <ul
          className={`m-0 flex list-none flex-col gap-3 p-0 transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}
        >
          {data.results.map((row) => (
            <li key={row.case}>
              <ContractCard
                row={row}
                people={data.people}
                selected={selected}
                onToggle={toggle}
                onPick={setPicking}
              />
            </li>
          ))}
        </ul>
      )}

      {data && pages > 1 && (
        <Pager
          page={filter.page}
          pages={pages}
          pending={isPlaceholderData}
          onPage={(next) => update({ page: next > 1 ? String(next) : null }, true)}
        />
      )}

      {selected.size > 0 && (
        <div className="sticky bottom-4 z-10 flex justify-center">
          <div
            role="region"
            aria-label={t('contracts.bulk.label')}
            className="flex flex-wrap items-center gap-2 rounded-2xl bg-hero p-2 ps-5 text-on-hero shadow-hero"
          >
            <span className="font-bold">
              {t('contracts.bulk.chosen', {
                n: f.number(selected.size),
                cases: f.number(chosenCases.size),
              })}
            </span>
            <Button onClick={() => setPicking([...selected])}>{t('contracts.bulk.assign')}</Button>
            <Button variant="onDark" onClick={() => setSelected(new Set())}>
              {t('contracts.bulk.clear')}
            </Button>
          </div>
        </div>
      )}

      {picking && data && (
        <OwnerDialog
          ids={picking}
          services={services}
          people={data.people}
          onClose={() => setPicking(null)}
          onDone={() => {
            setPicking(null);
            setSelected(new Set());
          }}
        />
      )}
    </PageStack>
  );
}
