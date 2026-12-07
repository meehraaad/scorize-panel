import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { Switch } from '@/components/ui/Switch';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import {
  mayOwn,
  serviceTitle,
  useBulkOwners,
  type ContractPerson,
  type ContractService,
  type OwnerChange,
} from '../api';
import { kindTone } from './tones';

type Entry = { service: ContractService; caseName: string; caseId: number };

/** Who each service would go to: one person for all (those they may own), or each suggestion. */
type Plan = { to: number | null }[];

/**
 * Chooses the owner of one service or of many (a whole customer, the chosen ones, one person's on
 * leave): first who (each person says how many of them they may own and their load after), then
 * every change from → to before it is saved in one request (`services/owners/`).
 */
export function OwnerDialog({
  ids,
  services,
  people,
  onClose,
  onDone,
}: {
  ids: readonly number[];
  services: ReadonlyMap<number, Entry>;
  people: ContractPerson[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const bulk = useBulkOwners();
  const entries = ids.flatMap((id) => services.get(id) ?? []);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [removePrevious, setRemovePrevious] = useState(false);
  const cases = new Set(entries.map((entry) => entry.caseId));
  const byId = new Map(people.map((person) => [person.id, person]));

  // The suggestion most of them share leads the list.
  const votes = new Map<number, number>();
  for (const { service } of entries)
    if (service.suggested) votes.set(service.suggested, (votes.get(service.suggested) ?? 0) + 1);
  const top = [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const candidates = people
    .map((person) => {
      const can = entries.filter((entry) => mayOwn(person, entry.service.team));
      const moving = can.filter((entry) => entry.service.owner?.id !== person.id).length;
      return { person, can: can.length, after: person.services + moving };
    })
    .sort(
      (a, b) =>
        Number(b.person.id === top) - Number(a.person.id === top) ||
        b.can - a.can ||
        a.person.services - b.person.services,
    );

  const single = entries.length === 1 ? entries[0] : undefined;
  const title = single
    ? t('contracts.owner.titleOne', { service: serviceTitle(single.service) })
    : t('contracts.owner.titleMany', { n: f.number(entries.length) });
  const subtitle = single
    ? single.caseName
    : t('contracts.owner.fromCases', { n: f.number(cases.size) });

  const oneFor = (person: ContractPerson): Plan =>
    entries.map((entry) => ({ to: mayOwn(person, entry.service.team) ? person.id : null }));
  const suggestions = (): Plan =>
    entries.map((entry) => ({
      to: entry.service.owner ? entry.service.owner.id : entry.service.suggested,
    }));

  const changes: OwnerChange[] = plan
    ? entries.flatMap((entry, index) => {
        const to = plan[index]?.to;
        return to && to !== entry.service.owner?.id
          ? [{ service: entry.service.id, owner: to }]
          : [];
      })
    : [];
  const targets = new Set(changes.map((change) => change.owner));
  const onlyTarget = targets.size === 1 ? byId.get([...targets][0] ?? 0) : undefined;

  const save = () =>
    bulk.mutate(
      { items: changes, removePrevious },
      {
        onSuccess: (result) => {
          toast.success(
            onlyTarget
              ? t('contracts.owner.doneOne', {
                  n: f.number(result.changed),
                  name: onlyTarget.name,
                })
              : t('contracts.owner.doneMany', {
                  n: f.number(result.changed),
                  people: f.number(targets.size),
                }),
          );
          onDone();
        },
        onError: (error) =>
          toast.error(
            error instanceof ApiError && error.status === 409
              ? t('services.dialog.closed')
              : t('saveError'),
          ),
      },
    );

  return (
    <Dialog
      open
      onClose={onClose}
      title={plan ? t('contracts.owner.reviewTitle', { n: f.number(changes.length) }) : title}
      subtitle={plan ? t('contracts.owner.reviewText') : subtitle}
      closeLabel={t('close')}
      footer={
        plan ? (
          <div className="flex flex-wrap gap-2">
            <Button disabled={changes.length === 0 || bulk.isPending} onClick={save}>
              {t('contracts.owner.save', { n: f.number(changes.length) })}
            </Button>
            <Button variant="outline" onClick={() => setPlan(null)}>
              {t('contracts.owner.back')}
            </Button>
          </div>
        ) : undefined
      }
    >
      {plan ? (
        <div className="flex flex-col gap-4">
          <ul className="m-0 list-none overflow-hidden rounded-2xl p-0 shadow-[inset_0_0_0_1px_var(--hair)]">
            {entries.map((entry, index) => {
              const to = plan[index]?.to ?? null;
              const target = to ? byId.get(to) : undefined;
              const same = to !== null && to === entry.service.owner?.id;
              return (
                <li
                  key={entry.service.id}
                  className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 not-first:shadow-[inset_0_1px_0_var(--hair)] ${
                    !target || same ? 'opacity-60' : ''
                  }`}
                >
                  <span className="flex min-w-0 flex-[1_1_200px] flex-col">
                    <span className="text-label text-text-2">{entry.caseName}</span>
                    <span className="flex items-center gap-2">
                      <Chip tone={kindTone(entry.service.kind)} small>
                        {entry.service.name}
                      </Chip>
                      <span className="font-semibold">
                        {entry.service.country ?? t('contracts.card.wholeCase')}
                      </span>
                    </span>
                  </span>
                  <span className="flex items-center gap-2 text-small">
                    <span className="text-text-2">
                      {entry.service.owner?.name ?? t('services.noOwner')}
                    </span>
                    <Icon name="chevronEnd" size={16} className="text-primary-text" />
                    <span className="font-bold">
                      {!target
                        ? t('contracts.owner.notTheirTeam')
                        : same
                          ? t('contracts.owner.same')
                          : target.name}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="rounded-2xl bg-canvas px-4 py-1">
            <Switch
              label={t('contracts.owner.removePrevious')}
              description={t('contracts.owner.removePreviousHint')}
              checked={removePrevious}
              onChange={setRemovePrevious}
            />
          </div>
          <p className="m-0 text-small text-text-2">{t('services.dialog.oldSite')}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {entries.length > 1 && (
            <button
              type="button"
              onClick={() => setPlan(suggestions())}
              className="flex min-h-row items-center gap-3 rounded-2xl bg-tint px-4 py-3 text-start shadow-[inset_0_0_0_1px_var(--line-2)]"
            >
              <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-primary text-on-primary">
                <Icon name="users" size={18} />
              </span>
              <span className="flex flex-col">
                <span className="font-bold">{t('contracts.owner.eachSuggested')}</span>
                <span className="text-label text-text-2">
                  {t('contracts.owner.eachSuggestedHint')}
                </span>
              </span>
            </button>
          )}
          {entries.length > 1 && (
            <span className="text-label font-semibold text-text-2">
              {t('contracts.owner.orOne')}
            </span>
          )}
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {candidates.map(({ person, can, after }) => (
              <li key={person.id}>
                <button
                  type="button"
                  disabled={can === 0}
                  onClick={() => setPlan(oneFor(person))}
                  className={`flex min-h-row w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-start disabled:cursor-not-allowed disabled:opacity-50 ${
                    person.id === top
                      ? 'shadow-[inset_0_0_0_2px_var(--primary)]'
                      : 'shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)]'
                  }`}
                >
                  <Avatar name={person.name} size="sm" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{person.name}</span>
                      <span className="text-label text-text-2">
                        {t(`contracts.team.${person.team ?? 'other'}`, {
                          defaultValue: t('contracts.team.other'),
                        })}
                      </span>
                      {person.id === top && (
                        <Chip tone="primary" small>
                          {t('contracts.start.suggestedChip')}
                        </Chip>
                      )}
                    </span>
                    <span
                      className={`text-label ${can === entries.length ? 'text-good' : can === 0 ? 'text-danger' : 'text-warn'}`}
                    >
                      {can === entries.length
                        ? t('contracts.owner.canAll', { n: f.number(can) })
                        : can === 0
                          ? t('contracts.owner.canNone')
                          : t('contracts.owner.canSome', {
                              n: f.number(can),
                              of: f.number(entries.length),
                            })}
                    </span>
                  </span>
                  <span className="text-label whitespace-nowrap text-text-2">
                    {t('contracts.owner.load', {
                      now: f.number(person.services),
                      after: f.number(after),
                    })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
