import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDeferredValue, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, SelectField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { SearchField } from '@/components/ui/Filters';
import { Notice } from '@/components/ui/Notice';
import { Pager } from '@/components/ui/Pager';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import {
  managerTeamQuery,
  personCasesQuery,
  useMoveCases,
  type PersonCase,
  type TeamPerson,
} from '../api';

type Mode = 'pick' | 'all';

/** Who may take a person's work: their own team or the executive team (Team.dc.html; lang refuses others). */
const mayTake = (source: { team?: string | null }, person: TeamPerson) =>
  person.team === 'executive' || !source.team || person.team === source.team;

/**
 * «انتقال کار» (Team.dc.html): moves a person's cases to someone else, with their open services
 * there and each service's conversation. All their open cases, or the ones chosen from their list
 * (the default); with `cases` (the old team-cases page) those, without a list.
 */
export function MoveDialog({
  person,
  people: given,
  cases: fixed,
  open,
  onClose,
  onMoved,
}: {
  person: { id: number; name: string } & Partial<TeamPerson>;
  /** The team (else it is fetched). */
  people?: TeamPerson[];
  /** The chosen cases, from the old team-cases page. */
  cases?: readonly number[];
  open: boolean;
  onClose: () => void;
  onMoved?: () => void;
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const fetched = useQuery({ ...managerTeamQuery, enabled: open && !given }).data?.people;
  const people = given ?? fetched ?? [];
  const source = people.find((one) => one.id === person.id) ?? person;
  const [mode, setMode] = useState<Mode>('pick');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const typed = useDeferredValue(search.trim());
  const [picked, setPicked] = useState<ReadonlyMap<number, PersonCase>>(new Map());
  const [to, setTo] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const move = useMoveCases();
  const list = useQuery({
    ...personCasesQuery(person.id, page, typed),
    enabled: open && !fixed,
    placeholderData: keepPreviousData,
  });
  const summary = list.data?.summary;
  const target = people.find((one) => String(one.id) === to);

  const chosen = fixed
    ? { cases: fixed.length, services: null, filled: 0 }
    : mode === 'all'
      ? {
          cases: summary?.cases ?? source.cases ?? 0,
          services: summary?.services ?? null,
          filled: summary?.filled ?? 0,
        }
      : [...picked.values()].reduce<{
          cases: number;
          services: number | null;
          filled: number;
        }>(
          (sum, row) => ({
            cases: sum.cases + 1,
            services: (sum.services ?? 0) + row.services.length,
            filled: sum.filled + row.filled,
          }),
          { cases: 0, services: 0, filled: 0 },
        );
  const extra = (chosen.services ?? 0) + chosen.filled;

  const toggle = (row: PersonCase, on: boolean) =>
    setPicked((current) => {
      const next = new Map(current);
      if (on) next.set(row.id, row);
      else next.delete(row.id);
      return next;
    });

  const submit = () => {
    if (!target || chosen.cases === 0) return;
    setProblem(null);
    const cases = fixed ?? (mode === 'pick' ? [...picked.keys()] : undefined);
    move.mutate(
      { person: person.id, to: target.id, ...(cases && { cases }) },
      {
        onSuccess: (result) => {
          toast.success(
            [
              t('manager.move.done', {
                n: f.number(result.cases),
                name: target.name,
                services: f.number(result.services),
              }),
              result.filled ? t('manager.move.doneFilled', { n: f.number(result.filled) }) : '',
            ]
              .filter(Boolean)
              .join(' '),
          );
          onMoved?.();
          onClose();
        },
        onError: (error) => {
          const code =
            error instanceof ApiError ? (error.body as { code?: unknown } | null)?.code : null;
          setProblem(
            code === 'cannot_own'
              ? t('manager.move.cannotOwn', { name: target.name })
              : code === 'nothing_to_move'
                ? t('manager.move.nothingToMove')
                : error instanceof ApiError && error.status === 400
                  ? t('manager.move.wrongTeam')
                  : t('saveError'),
          );
        },
      },
    );
  };

  const pages = list.data ? Math.max(1, Math.ceil(list.data.count / list.data.page_size)) : 1;
  const effect =
    chosen.cases === 0
      ? t('manager.move.pickSome')
      : [
          chosen.services === null
            ? t('manager.move.effectCases', { n: f.number(chosen.cases), name: source.name })
            : t('manager.move.effect', {
                n: f.number(chosen.cases),
                services: f.number(chosen.services),
                name: source.name,
              }),
          t('manager.move.effectAfter'),
          chosen.filled ? t('manager.move.effectFilled', { n: f.number(chosen.filled) }) : '',
        ]
          .filter(Boolean)
          .join(' ');

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('manager.move.title', { name: source.name })}
      subtitle={
        source.cases === undefined
          ? undefined
          : t('manager.move.stats', {
              cases: f.number(source.cases),
              services: f.number(source.services ?? 0),
              waiting: f.number(source.waiting ?? 0),
            })
      }
      closeLabel={t('close')}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button disabled={move.isPending || !target || chosen.cases === 0} onClick={submit}>
            {target
              ? t('manager.move.confirmTo', { n: f.number(chosen.cases), name: target.name })
              : t('manager.move.confirm')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {!fixed && (
          <ChoiceGroup<Mode>
            legend={t('manager.move.what')}
            look="cards"
            value={mode}
            onChange={setMode}
            options={[
              {
                value: 'all',
                label: t('manager.move.modeAll', {
                  n: f.number(summary?.cases ?? source.cases ?? 0),
                }),
                hint: t('manager.move.modeAllHint'),
              },
              {
                value: 'pick',
                label: t('manager.move.modePick'),
                hint: t('manager.move.modePickHint'),
              },
            ]}
          />
        )}
        {!fixed && mode === 'pick' && (
          <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
            <legend className="mb-2 p-0 text-sm font-semibold text-text-2">
              {t('manager.move.casesLegend', { n: f.number(picked.size) })}
            </legend>
            {(list.data?.count ?? 0) > (list.data?.page_size ?? Infinity) || typed ? (
              <SearchField
                label={t('manager.move.search')}
                placeholder={t('manager.move.search')}
                value={search}
                onChange={(value) => {
                  setSearch(value);
                  setPage(1);
                }}
                className="w-full"
              />
            ) : null}
            {list.data ? (
              list.data.results.length ? (
                <ul className="m-0 flex list-none flex-col rounded-2xl p-0 shadow-[inset_0_0_0_1px_var(--hair)]">
                  {list.data.results.map((row) => (
                    <CaseRow
                      key={row.id}
                      row={row}
                      checked={picked.has(row.id)}
                      onToggle={(on) => toggle(row, on)}
                    />
                  ))}
                </ul>
              ) : (
                <p className="m-0 text-sm text-text-2">{t('manager.move.noCases')}</p>
              )
            ) : (
              <p className="m-0 text-sm text-text-2">{t('manager.move.loading')}</p>
            )}
            {pages > 1 && (
              <Pager page={page} pages={pages} onPage={setPage} pending={list.isPlaceholderData} />
            )}
          </fieldset>
        )}
        <SelectField
          label={t('manager.move.to')}
          value={to}
          onChange={(value) => {
            setTo(value);
            setProblem(null);
          }}
          options={[
            { value: '', label: t('manager.move.choose') },
            ...people
              .filter((one) => one.id !== person.id && mayTake(source, one))
              .map((one) => ({ value: String(one.id), label: targetLabel(one) })),
          ]}
        />
        <p className="m-0 rounded-xl bg-canvas px-3 py-2.5 text-sm leading-6 text-text-2">
          {effect}
        </p>
        {problem && <Notice tone="error">{problem}</Notice>}
      </div>
    </Dialog>
  );

  /** «name · 9 ← 14 از 24 (پر می‌شود)», or the cases without a load. */
  function targetLabel(one: TeamPerson) {
    if (one.services === null)
      return t('manager.move.person', { name: one.name, n: f.number(one.cases) });
    const after = one.services + extra;
    return [
      t('manager.move.personLoad', {
        name: one.name,
        now: f.number(one.services),
        after: f.number(after),
      }),
      one.capacity ? t('manager.move.ofCap', { cap: f.number(one.capacity) }) : '',
      one.capacity && after > one.capacity ? t('manager.move.full') : '',
    ]
      .filter(Boolean)
      .join(' ');
  }
}

function CaseRow({
  row,
  checked,
  onToggle,
}: {
  row: PersonCase;
  checked: boolean;
  onToggle: (on: boolean) => void;
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const kinds = [...new Set(row.services.map((one) => one.kind_name))];
  const countries = [...new Set(row.services.flatMap((one) => one.country ?? []))];
  const meta = [
    kinds.length ? f.list(kinds) : '',
    countries.length ? f.list(countries) : '',
    t('manager.move.caseServices', { n: f.number(row.services.length) }),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <li className="shadow-[inset_0_-1px_0_var(--hair)] last:shadow-none">
      <label className="flex min-h-tap cursor-pointer items-center gap-3 px-3 py-2">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onToggle(event.target.checked)}
          className="size-[18px] flex-none accent-primary"
        />
        <span className="min-w-0 flex-1">
          <span className="font-semibold">{row.name}</span>{' '}
          <span className="text-label text-text-2">· {meta}</span>
        </span>
        {row.waiting_since && (
          <span className="text-xs font-bold whitespace-nowrap text-warn">
            {t('manager.move.waiting')}
          </span>
        )}
      </label>
    </li>
  );
}
