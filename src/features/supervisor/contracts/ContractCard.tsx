import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { SelectField } from '@/components/ui/Choices';
import { Icon } from '@/components/ui/Icon';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import {
  mayOwn,
  serviceTitle,
  useStartCase,
  type ContractPerson,
  type ContractRow,
  type ContractService,
  type PlannedService,
} from '../api';
import { CancelHandoffDialog } from '../components/CancelHandoffDialog';
import { customerDeskPath } from '../paths';
import { daysSince, loadText } from './load';
import { useOwnersSaving } from './saving';
import { kindTone } from './tones';

const PAYMENT_TONE: Record<string, ChipTone> = {
  unpaid: 'warn',
  review: 'info',
  declined: 'danger',
  paid: 'good',
};

const plannedKey = (service: PlannedService) =>
  `${service.kind}:${String(service.country?.id ?? '')}`;

/**
 * One contract on the contracts page: the customer, and each service with its owner. A started
 * case's owners change here one by one (the suggestion in one tap) or all together; a new
 * contract's owners are chosen before it starts, with its supervisor, and go with the start.
 */
export function ContractCard({
  row,
  people,
  selected,
  onToggle,
  onPick,
}: {
  row: ContractRow;
  people: ContractPerson[];
  selected: ReadonlySet<number>;
  onToggle: (ids: readonly number[], on: boolean) => void;
  onPick: (ids: readonly number[]) => void;
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const ids = (row.services ?? []).map((service) => service.id);
  const all = ids.length > 0 && ids.every((id) => selected.has(id));
  const unowned = (row.services ?? []).filter((service) => !service.owner).length;
  const titleId = `contract-${String(row.case)}`;
  const isNew = row.lane === 'new';
  const location = useLocation();

  return (
    <article
      aria-labelledby={titleId}
      className={`overflow-hidden rounded-card-sm bg-surface shadow-panel ${
        ids.some((id) => selected.has(id)) ? 'ring-2 ring-primary/40' : ''
      }`}
    >
      <header className="flex flex-wrap items-center gap-3 px-4 py-4 shadow-[inset_0_-1px_0_var(--hair)] lg:px-5">
        {ids.length > 0 && (
          <input
            type="checkbox"
            checked={all}
            onChange={(event) => onToggle(ids, event.target.checked)}
            aria-label={t('contracts.card.selectAll', { name: row.name })}
            className="size-[18px] accent-primary"
          />
        )}
        <Avatar name={row.name} shape="rounded" />
        <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={titleId} className="m-0 text-section font-bold">
              {/* The customer's desk; its back link returns to this filtered list. */}
              <Link
                to={customerDeskPath(row.user, `${location.pathname}${location.search}`)}
                className="text-text hover:underline"
              >
                {row.name}
              </Link>
            </h2>
            {row.file_number !== null && (
              <span className="text-label text-text-2">
                {t('contracts.card.file', { n: f.digits(String(row.file_number)) })}
              </span>
            )}
            {isNew && row.handoff && (
              <Chip tone={row.handoff.state === 'supervisor' ? 'good' : 'warn'} small>
                {t('contracts.card.newBadge', {
                  state:
                    row.handoff.state === 'payment' && row.handoff.prepayment
                      ? t(`handoffs.payment.${row.handoff.prepayment.status}`)
                      : t(`contracts.card.state.${row.handoff.state}`),
                })}
              </Chip>
            )}
            {unowned > 0 && (
              <Chip tone="warn" small>
                {t('contracts.card.unowned', { n: f.number(unowned) })}
              </Chip>
            )}
          </div>
          <span className="text-small text-text-2">
            {f.list([
              ...row.features.map((key) => t(`handoffs.feature.${key}`, { defaultValue: key })),
              ...row.countries,
            ])}
            {!isNew &&
              row.supervisors.length > 0 &&
              ` · ${t('contracts.card.supervisors', { names: f.list(row.supervisors.map((one) => one.name)) })}`}
          </span>
          {isNew && row.handoff && (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-text-2">
              <span>
                {t('contracts.card.seller', {
                  name: row.handoff.seller || t('handoffs.noSeller'),
                })}
              </span>
              {row.amount !== null && (
                <span>{t('handoffs.toman', { amount: f.number(row.amount) })}</span>
              )}
              {row.handoff.approved_at && (
                <span title={f.timeAgo(row.handoff.approved_at)}>
                  {t('contracts.card.approvedDays', {
                    n: f.number(daysSince(row.handoff.approved_at)),
                  })}
                </span>
              )}
            </span>
          )}
        </div>
        {!isNew && ids.length > 0 && (
          <Button
            variant="outline"
            onClick={() => {
              onToggle(ids, true);
              onPick(ids);
            }}
          >
            <Icon name="userPlus" size={18} />
            {t('contracts.card.allToOne')}
          </Button>
        )}
      </header>

      {isNew ? (
        <NewContract row={row} people={people} />
      ) : row.services === null ? null : row.services.length === 0 ? (
        <p className="m-0 px-5 py-4 text-small text-text-2">{t('services.empty')}</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {row.services.map((service) => (
            <ServiceRow
              key={service.id}
              service={service}
              caseName={row.name}
              people={people}
              selected={selected.has(service.id)}
              onToggle={(on) => onToggle([service.id], on)}
              onPick={() => onPick([service.id])}
            />
          ))}
        </ul>
      )}
    </article>
  );
}

function ServiceRow({
  service,
  caseName,
  people,
  selected,
  onToggle,
  onPick,
}: {
  service: ContractService;
  caseName: string;
  people: ContractPerson[];
  selected: boolean;
  onToggle: (on: boolean) => void;
  onPick: () => void;
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const saving = useOwnersSaving();
  const title = serviceTitle(service);
  const suggested = people.find((person) => person.id === service.suggested);

  // One tap: the board doesn't ask whether to tell them; the review does.
  const quick = () => {
    if (!suggested) return;
    saving.save({ items: [{ service: service.id, owner: suggested.id }] }, () =>
      t('services.dialog.done', { service: title, name: suggested.name }),
    );
  };

  return (
    <li
      className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 shadow-[inset_0_1px_0_var(--hair)] lg:px-5 ${
        selected ? 'bg-row-highlight' : ''
      }`}
    >
      <input
        type="checkbox"
        checked={selected}
        onChange={(event) => onToggle(event.target.checked)}
        aria-label={t('contracts.card.select', { service: title, name: caseName })}
        className="size-[18px] accent-primary"
      />
      <span className="flex min-w-0 flex-[1_1_180px] items-center gap-2">
        <Chip tone={kindTone(service.kind)} small>
          {service.name}
        </Chip>
        <span className="font-semibold">{service.country ?? t('contracts.card.wholeCase')}</span>
        {service.status === 'paused' && (
          <Chip tone="neutral" small>
            {t('services.paused')}
          </Chip>
        )}
      </span>
      <span className="flex-[0_1_160px] text-small text-text-2">{service.stage?.name ?? ''}</span>
      <span className="flex flex-[1_1_280px] flex-wrap items-center justify-end gap-2">
        {service.owner ? (
          <button
            type="button"
            onClick={onPick}
            aria-label={t('services.change', { service: title })}
            className="inline-flex min-h-tap items-center gap-2 rounded-full bg-surface ps-1.5 pe-3 shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)]"
          >
            <Avatar name={service.owner.name} size="xs" />
            <span className="text-small font-semibold">{service.owner.name}</span>
            <Icon name="chevronDown" size={14} className="text-text-2" />
          </button>
        ) : (
          <>
            {service.waiting_since && (
              <span className="text-label font-semibold text-warn">
                {t('contracts.card.waiting', {
                  n: f.number(daysSince(service.waiting_since)),
                })}
              </span>
            )}
            {suggested && (
              <Button
                variant="outline"
                disabled={saving.pending}
                onClick={quick}
                className="text-primary-text shadow-[inset_0_0_0_1px_var(--primary)]"
              >
                <Icon name="check" size={16} />
                {t('contracts.card.quick', { name: suggested.name })}
              </Button>
            )}
            <Button
              variant="quiet"
              onClick={onPick}
              aria-label={t('services.choose', { service: title })}
            >
              {suggested ? t('contracts.card.someoneElse') : t('services.unassigned.choose')}
            </Button>
          </>
        )}
      </span>
    </li>
  );
}

/**
 * A new contract's start: its supervisor and each service's owner (the suggestions until changed),
 * sent together when it is signed and prepaid. Owners can be chosen while it still waits.
 */
function NewContract({ row, people }: { row: ContractRow; people: ContractPerson[] }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const start = useStartCase();
  const handoff = row.handoff;
  const supervisors = people.filter((person) => person.team === 'executive');
  const [supervisor, setSupervisor] = useState(
    String(handoff?.suggested ?? supervisors[0]?.id ?? ''),
  );
  const [owners, setOwners] = useState<Record<string, string>>({});
  const [cancelling, setCancelling] = useState(false);
  if (!handoff) return null;
  const ready = handoff.state === 'supervisor';
  const money = handoff.prepayment?.status === 'paid' || handoff.prepayment?.status === 'review';
  const planned = row.planned ?? [];
  const ownerOf = (service: PlannedService) =>
    owners[plannedKey(service)] ?? String(service.suggested ?? supervisor);
  const chosen = supervisors.find((person) => String(person.id) === supervisor);

  const submit = () => {
    if (!chosen) return;
    start.mutate(
      {
        id: row.case,
        supervisor: chosen.id,
        owners: planned.map((service) => ({
          kind: service.kind,
          country: service.country?.id ?? null,
          owner: Number(ownerOf(service)),
        })),
      },
      {
        onSuccess: () =>
          toast.success(
            t('contracts.start.done', {
              name: row.name,
              supervisor: chosen.name,
              n: f.number(planned.length),
            }),
          ),
        onError: (error) =>
          toast.error(
            error instanceof ApiError && error.status === 409
              ? t('handoffs.notReady')
              : t('saveError'),
          ),
      },
    );
  };

  return (
    <>
      <div className="flex flex-wrap gap-2 px-4 pt-4 lg:px-5">
        <Chip tone={handoff.signed ? 'good' : 'warn'} small dot>
          {handoff.signed ? t('handoffs.signed') : t('handoffs.notSigned')}
        </Chip>
        {handoff.prepayment && (
          <Chip tone={PAYMENT_TONE[handoff.prepayment.status] ?? 'neutral'} small dot>
            {t(`handoffs.payment.${handoff.prepayment.status}`)}
          </Chip>
        )}
      </div>
      {planned.length > 0 && (
        <ul aria-label={t('contracts.start.planned')} className="m-0 list-none p-0 pt-2">
          {planned.map((service) => (
            <li
              key={plannedKey(service)}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 lg:px-5"
            >
              <span className="flex min-w-0 flex-[1_1_180px] items-center gap-2">
                <Chip tone={kindTone(service.kind)} small>
                  {service.name}
                </Chip>
                <span className="font-semibold">
                  {service.country?.name ?? t('contracts.card.wholeCase')}
                </span>
              </span>
              <span className="min-w-[240px] flex-[0_1_320px]">
                <SelectField
                  inline
                  hideLabel
                  label={t('contracts.start.ownerOf', {
                    service: serviceTitle({
                      name: service.name,
                      country: service.country?.name ?? null,
                    }),
                  })}
                  value={ownerOf(service)}
                  onChange={(value) =>
                    setOwners((current) => ({ ...current, [plannedKey(service)]: value }))
                  }
                  options={people
                    .filter((person) => mayOwn(person, service.team))
                    .map((person) => ({
                      value: String(person.id),
                      label: t('contracts.start.ownerOption', {
                        name: person.name,
                        load: loadText(t, f.number, person),
                        suggested:
                          person.id === service.suggested ? t('contracts.start.suggested') : '',
                      }),
                    }))}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
      <footer className="mt-2 flex flex-wrap items-end gap-3 bg-canvas px-4 py-4 lg:px-5">
        <div className="min-w-[240px] flex-[0_1_340px]">
          <SelectField
            label={t('handoffs.supervisor')}
            value={supervisor}
            onChange={setSupervisor}
            options={supervisors.map((person) => ({
              value: String(person.id),
              label: t('contracts.start.supervisorOption', {
                name: person.name,
                load: loadText(t, f.number, person),
                suggested: person.id === handoff.suggested ? t('contracts.start.suggested') : '',
              }),
            }))}
          />
        </div>
        <Button disabled={!ready || !chosen || start.isPending} onClick={submit}>
          {planned.length
            ? t('contracts.start.button', { n: f.number(planned.length) })
            : t('handoffs.assign')}
        </Button>
        <span className="min-w-[200px] flex-1 text-label text-text-2">
          {t(`contracts.start.note.${handoff.state}`)}
        </span>
        <Button
          variant="danger"
          disabled={money}
          title={money ? t('handoffs.cancel.paid') : undefined}
          onClick={() => setCancelling(true)}
        >
          {t('contracts.start.cancel')}
        </Button>
      </footer>
      <CancelHandoffDialog
        item={{ case: row.case, name: row.name }}
        open={cancelling}
        onClose={() => setCancelling(false)}
      />
    </>
  );
}
