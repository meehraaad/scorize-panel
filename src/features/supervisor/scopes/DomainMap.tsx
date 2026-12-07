import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { SelectField, TogglePill } from '@/components/ui/Choices';
import { ConfirmIconButton } from '@/components/ui/ConfirmIconButton';
import { SectionCard } from '@/components/ui/SectionCard';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import {
  useAddScope,
  useRemoveScope,
  useSetScopeLead,
  type Scope,
  type ScopeKind,
  type ScopesData,
} from '../api';

/** A column of the map: a country, or `null` for kinds that aren't per country. */
type Column = { id: number | null; name: string };
type Cell = { kind: ScopeKind; column: Column };

const covers = (scope: Scope, cell: Cell) =>
  (scope.kind === null || scope.kind.key === cell.kind.key) &&
  (scope.country === null || cell.column.id === null || scope.country.id === cell.column.id);
const exact = (scope: Scope, cell: Cell) =>
  scope.kind?.key === cell.kind.key && (scope.country?.id ?? null) === cell.column.id;

/**
 * «نقشه‌ی دامنه‌ها»: each kind of service × country with its open services, those nobody owns, and
 * who covers it (their own scope, or a wider one). A cell opens its people: make one the lead, take
 * them off, or add someone to exactly that domain (the same `scopes/` writes as the lists below).
 */
export function DomainMap({ data }: { data: ScopesData }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const domains = data.domains ?? [];
  // Only the countries with services or scopes, so the map stays readable.
  const used = new Set<number>([
    ...domains.flatMap((cell) => (cell.country === null ? [] : [cell.country])),
    ...data.scopes.flatMap((scope) => (scope.country ? [scope.country.id] : [])),
  ]);
  const columns: Column[] = [
    ...data.countries.filter((country) => used.has(country.id)),
    ...(domains.some((cell) => cell.country === null)
      ? [{ id: null, name: t('scopes.map.wholeCase') }]
      : []),
  ];
  const [picked, setPicked] = useState<Cell | null>(null);
  const numbers = (cell: Cell) =>
    domains.find((entry) => entry.kind === cell.kind.key && entry.country === cell.column.id) ?? {
      open: 0,
      unowned: 0,
    };
  const name = (id: number) => data.people.find((person) => person.id === id)?.name ?? '';

  if (columns.length === 0 || data.kinds.length === 0) return null;

  return (
    <SectionCard
      id="scope-map"
      title={t('scopes.map.title')}
      end={<span className="text-label text-text-2">{t('scopes.map.legend')}</span>}
    >
      <div className="overflow-x-auto px-5 pb-5 lg:px-8">
        <table className="w-full border-separate border-spacing-1.5">
          <thead>
            <tr>
              <td />
              {columns.map((column) => (
                <th
                  key={column.id ?? 'case'}
                  scope="col"
                  className="px-2 text-start text-label font-semibold text-text-2"
                >
                  {column.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.kinds.map((kind) => (
              <tr key={kind.key}>
                <th scope="row" className="pe-2 text-start text-small font-bold whitespace-nowrap">
                  {kind.name}
                </th>
                {columns.map((column) => {
                  const cell = { kind, column };
                  const { open, unowned } = numbers(cell);
                  const people = data.scopes.filter((scope) => covers(scope, cell));
                  const faces = [...new Set(people.map((scope) => scope.staff))];
                  const on = picked?.kind.key === kind.key && picked.column.id === column.id;
                  const label = t('scopes.map.cell', {
                    kind: kind.name,
                    country: column.name,
                    open: f.number(open),
                    unowned: f.number(unowned),
                    people: f.number(faces.length),
                  });
                  return (
                    <td key={column.id ?? 'case'} className="min-w-[132px] p-0 align-top">
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={label}
                        onClick={() => setPicked(on ? null : cell)}
                        className={`flex min-h-[76px] w-full flex-col justify-between gap-2 rounded-2xl p-3 text-start ${
                          on
                            ? 'bg-tint shadow-[inset_0_0_0_2px_var(--primary)]'
                            : faces.length === 0
                              ? 'bg-canvas shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)]'
                              : 'bg-surface shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)]'
                        }`}
                      >
                        <span className="flex items-center gap-2 text-small">
                          <span className="font-bold tabular-nums">
                            {t('scopes.map.open', { n: f.number(open) })}
                          </span>
                          {unowned > 0 && (
                            <span className="inline-flex items-center gap-1 text-label font-semibold text-warn">
                              <span
                                aria-hidden="true"
                                className="size-1.5 rounded-full bg-current"
                              />
                              {f.number(unowned)}
                            </span>
                          )}
                        </span>
                        <span className="flex items-center -space-x-1.5 rtl:space-x-reverse">
                          {faces.length === 0 ? (
                            <span className="text-label text-danger">{t('scopes.map.nobody')}</span>
                          ) : (
                            faces
                              .slice(0, 3)
                              .map((id) => <Avatar key={id} name={name(id)} size="xs" stacked />)
                          )}
                          {faces.length > 3 && (
                            <span className="ps-2.5 text-label text-text-2">
                              +{f.number(faces.length - 3)}
                            </span>
                          )}
                        </span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {picked && (
        <Domain
          key={`${picked.kind.key}-${String(picked.column.id)}`}
          cell={picked}
          data={data}
          numbers={numbers(picked)}
        />
      )}
    </SectionCard>
  );
}

function Domain({
  cell,
  data,
  numbers,
}: {
  cell: Cell;
  data: ScopesData;
  numbers: { open: number; unowned: number };
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const add = useAddScope();
  const remove = useRemoveScope();
  const lead = useSetScopeLead();
  const title = t('scopes.map.domain', { kind: cell.kind.name, country: cell.column.name });
  const own = data.scopes.filter((scope) => exact(scope, cell));
  const wider = data.scopes.filter((scope) => covers(scope, cell) && !exact(scope, cell));
  const outside = data.people.filter((person) => !own.some((scope) => scope.staff === person.id));
  const [staff, setStaff] = useState(String(outside[0]?.id ?? ''));
  const name = (id: number) => data.people.find((person) => person.id === id)?.name ?? '';
  const scopeName = (scope: Scope) =>
    `${scope.kind?.name ?? t('scopes.everyKind')} · ${scope.country?.name ?? t('scopes.everyCountry')}`;
  const hasLead = [...own, ...wider].some((scope) => scope.leads);

  const join = () => {
    const person = outside.find((entry) => String(entry.id) === staff);
    if (!person) return;
    add.mutate(
      { staff: person.id, kind: cell.kind.key, country: cell.column.id, leads: false },
      {
        onSuccess: () => toast.success(t('scopes.add.done', { name: person.name, scope: title })),
        onError: (error) =>
          toast.error(
            error instanceof ApiError && error.status === 409
              ? t('scopes.add.exists')
              : t('saveError'),
          ),
      },
    );
  };

  return (
    <section
      aria-label={title}
      className="mx-5 mb-5 flex flex-col gap-4 rounded-2xl bg-canvas p-4 lg:mx-8 lg:p-5"
    >
      <div className="flex flex-col gap-0.5">
        <h3 className="m-0 text-section font-bold">{title}</h3>
        <span className="text-small text-text-2">
          {t('scopes.map.stats', {
            open: f.number(numbers.open),
            unowned: f.number(numbers.unowned),
          })}
        </span>
      </div>
      {numbers.unowned > 0 && !hasLead && (
        <p className="m-0 rounded-2xl bg-warn-tint px-4 py-2.5 text-small text-warn">
          {t('scopes.map.noLead')}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <span className="text-label font-semibold text-text-2">{t('scopes.map.members')}</span>
        {own.length === 0 ? (
          <span className="text-small text-text-2">{t('scopes.map.empty')}</span>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {own.map((scope) => {
              const who = name(scope.staff);
              return (
                <li
                  key={scope.id}
                  className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface px-3 py-2"
                >
                  <Avatar name={who} size="sm" />
                  <span className="flex-1 font-semibold">{who}</span>
                  <TogglePill
                    label={t('scopes.people.lead')}
                    checked={scope.leads}
                    disabled={lead.isPending}
                    onChange={(leads) =>
                      lead.mutate(
                        { id: scope.id, leads },
                        {
                          onSuccess: () =>
                            toast.success(
                              t(leads ? 'scopes.people.leadOn' : 'scopes.people.leadOff', {
                                name: who,
                                scope: title,
                              }),
                            ),
                          onError: () => toast.error(t('saveError')),
                        },
                      )
                    }
                  />
                  <ConfirmIconButton
                    aria-label={t('scopes.people.remove', { name: who, scope: title })}
                    disabled={remove.isPending}
                    onConfirm={() =>
                      remove.mutate(scope.id, {
                        onSuccess: () =>
                          toast.success(t('scopes.people.removed', { name: who, scope: title })),
                        onError: () => toast.error(t('saveError')),
                      })
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {wider.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-label font-semibold text-text-2">{t('scopes.map.wider')}</span>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {wider.map((scope) => (
              <li
                key={scope.id}
                className="inline-flex items-center gap-2 rounded-full bg-surface py-1 ps-1 pe-3 text-small"
              >
                <Avatar name={name(scope.staff)} size="xs" />
                {t('scopes.map.from', { name: name(scope.staff), scope: scopeName(scope) })}
                {scope.leads && (
                  <span className="font-semibold text-primary-text">{t('scopes.people.lead')}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {outside.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[220px] flex-1">
            <SelectField
              label={t('scopes.map.addPerson')}
              value={staff}
              onChange={setStaff}
              options={outside.map((person) => ({ value: String(person.id), label: person.name }))}
            />
          </div>
          <Button variant="outline" disabled={!staff || add.isPending} onClick={join}>
            {t('scopes.map.add')}
          </Button>
        </div>
      )}
    </section>
  );
}
