import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SelectField, TogglePill } from '@/components/ui/Choices';
import { ConfirmIconButton } from '@/components/ui/ConfirmIconButton';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { useAddScope, useRemoveScope, useSetScopeLead, type Scope, type ScopesData } from '../api';
import { teamLabel } from '../contracts/load';
import { cellOf, domainName, isExact, isWider, totals, type DomainCell } from './domains';

const NOBODY = '';

/**
 * One domain beside the map: its numbers, the warning when nobody leads it, the people exactly in
 * it (lead on or off, take off), those who see it from a wider domain, and adding a person to
 * exactly this domain (a «همه‌ی …» cell makes a wider scope).
 */
export function DomainDetail({
  data,
  cell,
  ref,
}: {
  data: ScopesData;
  cell: DomainCell;
  ref?: Ref<HTMLElement>;
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const add = useAddScope();
  const remove = useRemoveScope();
  const lead = useSetScopeLead();
  const [staff, setStaff] = useState(NOBODY);
  const title = domainName(t, data, cell);
  const own = data.scopes.filter((scope) => isExact(scope, cell));
  const wider = data.scopes.filter((scope) => isWider(scope, cell));
  const { open, unowned } = totals(data, cell);
  const seeing = new Set([...own, ...wider].map((scope) => scope.staff)).size;
  const hasLead = [...own, ...wider].some((scope) => scope.leads);
  const outside = data.people.filter((person) => !own.some((scope) => scope.staff === person.id));
  const personOf = (id: number) => data.people.find((person) => person.id === id);
  const name = (id: number) => personOf(id)?.name ?? '';
  const team = (id: number) => teamLabel(t, personOf(id)?.team ?? null);

  const join = () => {
    const person = outside.find((entry) => String(entry.id) === staff);
    if (!person) return;
    add.mutate(
      { staff: person.id, kind: cell.kind, country: cell.country, leads: false },
      {
        onSuccess: () => {
          setStaff(NOBODY);
          toast.success(t('scopes.add.done', { name: person.name, scope: title }));
        },
        onError: (error) =>
          toast.error(
            error instanceof ApiError && error.status === 409
              ? t('scopes.add.exists')
              : t('saveError'),
          ),
      },
    );
  };

  const setLead = (scope: Scope, leads: boolean) =>
    lead.mutate(
      { id: scope.id, leads },
      {
        onSuccess: () =>
          toast.success(
            t(leads ? 'scopes.people.leadOn' : 'scopes.people.leadOff', {
              name: name(scope.staff),
              scope: title,
            }),
          ),
        onError: () => toast.error(t('saveError')),
      },
    );

  return (
    <Card
      ref={ref}
      aria-labelledby="scope-domain"
      className="flex min-w-0 flex-[1_1_340px] scroll-mt-24 flex-col gap-4 p-5"
    >
      <div className="flex flex-col">
        <span className="text-label text-text-2">{t('scopes.map.domain')}</span>
        <h2 id="scope-domain" className="m-0 font-display text-xl font-extrabold">
          {title}
        </h2>
        <span className="text-small text-text-2">
          {t('scopes.map.stats', {
            open: f.number(open),
            unowned: f.number(unowned),
            people: f.number(seeing),
          })}
        </span>
      </div>
      {!hasLead && (
        <p className="m-0 rounded-2xl bg-warn-tint px-3.5 py-2.5 text-small font-semibold text-warn">
          {unowned ? t('scopes.map.noLeadCount', { n: f.number(unowned) }) : t('scopes.map.noLead')}
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <span className="text-small font-bold">{t('scopes.map.members')}</span>
        {own.length === 0 ? (
          <p className="m-0 rounded-2xl border border-dashed border-line-3 p-3.5 text-center text-small text-text-2">
            {t('scopes.map.nobody')}
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {own.map((scope) => {
              const who = name(scope.staff);
              return (
                <li
                  key={scope.id}
                  className={`flex flex-wrap items-center gap-2.5 rounded-2xl p-2 ${scope.leads ? 'bg-warn-tint/60' : ''}`}
                >
                  <Avatar name={who} size="sm" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-semibold">{who}</span>
                    <span className="text-label text-text-2">{team(scope.staff)}</span>
                  </span>
                  <TogglePill
                    label={t('scopes.people.lead')}
                    checked={scope.leads}
                    disabled={lead.isPending}
                    onChange={(leads) => setLead(scope, leads)}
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
        <div className="flex flex-col gap-1.5">
          <span className="text-small font-bold">{t('scopes.map.wider')}</span>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {wider.map((scope) => (
              <li key={scope.id} className="flex items-center gap-2.5 px-2 py-1 text-small">
                <Avatar name={name(scope.staff)} size="xs" />
                <span className="flex-1 text-text-2">
                  <span className="font-semibold text-text">{name(scope.staff)}</span> ·{' '}
                  {t('scopes.map.from', { scope: domainName(t, data, cellOf(scope)) })}
                </span>
                {scope.leads && (
                  <span className="text-label font-bold text-warn">
                    {t('scopes.map.leadShort')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {outside.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[160px] flex-1">
            <SelectField
              label={t('scopes.add.label')}
              hideLabel
              value={staff}
              onChange={setStaff}
              options={[
                { value: NOBODY, label: t('scopes.add.pick') },
                ...outside.map((person) => ({
                  value: String(person.id),
                  label: `${person.name} · ${teamLabel(t, person.team)}`,
                })),
              ]}
            />
          </div>
          <Button disabled={!staff || add.isPending} onClick={join}>
            {t('scopes.add.save')}
          </Button>
        </div>
      )}
      <p className="m-0 text-label text-text-2">{t('scopes.map.footnote')}</p>
    </Card>
  );
}
