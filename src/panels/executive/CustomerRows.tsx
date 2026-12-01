import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { Chip, StatusText, type ChipTone } from '@/components/ui/Chip';
import { StageChip } from '@/features/supervisor/components/Chips';
import { useFormat } from '@/lib/i18n/useFormat';
import { CustomerName } from './CustomerName';
import type { CustomerCase, EmailState } from './customersApi';

const EMAIL_TONE: Record<EmailState, ChipTone> = { on: 'good', off: 'danger', waiting: 'warn' };
const DUE_TONE = { today: 'text-warn', late: 'text-danger' };

const CELL = 'px-3 py-3 align-middle first:ps-5 last:pe-5';

type Service = CustomerCase['services'][number];
type Owner = Service['owner'];

function ownerTone(owner: Owner) {
  return owner?.mine
    ? 'bg-hero text-on-hero'
    : owner
      ? 'bg-neutral-tint text-neutral'
      : 'bg-warn-tint text-warn';
}

function useOwnerLabel() {
  const { t } = useTranslation('executive');
  return (owner: Owner) =>
    owner?.mine ? t('customers.you') : (owner?.name ?? t('customers.unassigned'));
}

const PILL = 'inline-flex items-baseline gap-1.5 rounded-full px-2.5 py-1 text-caption';

function ServicePill({ name, owner }: { name: string; owner: Owner }) {
  const ownerLabel = useOwnerLabel();
  return (
    <span className={`${PILL} ${ownerTone(owner)}`}>
      <span className="font-semibold">{name}</span>
      <span>{ownerLabel(owner)}</span>
    </span>
  );
}

/** «پذیرش · کانادا» → kind «پذیرش», country «کانادا» (Django joins them with « · »). */
function splitName(name: string) {
  const at = name.lastIndexOf(' · ');
  return at < 0
    ? { kind: name, country: '' }
    : { kind: name.slice(0, at), country: name.slice(at + 3) };
}

/** One line per kind: «پذیرش · کانادا، آلمان، ایتالیا». */
function kindLines(services: Service[], join: string) {
  const kinds = new Map<string, string[]>();
  for (const service of services) {
    const { kind, country } = splitName(service.name);
    const countries = kinds.get(kind) ?? [];
    if (country) countries.push(country);
    kinds.set(kind, countries);
  }
  return [...kinds].map(([kind, countries]) => ({ kind, countries: countries.join(join) }));
}

function ownerKey(owner: Owner) {
  return owner?.mine ? 'mine' : owner ? `staff:${owner.name}` : 'none';
}

/** Services grouped by owner: mine first, then colleagues, then the ones nobody owns. */
function byOwner(services: Service[]) {
  const groups = new Map<string, Service[]>();
  for (const service of services) {
    const key = ownerKey(service.owner);
    groups.set(key, [...(groups.get(key) ?? []), service]);
  }
  const rank = (key: string) => (key === 'mine' ? 0 : key === 'none' ? 2 : 1);
  return [...groups].sort(([a], [b]) => rank(a) - rank(b));
}

/** Several services of one owner in one pill; opens to show each kind with its countries. */
function OwnerPill({ services }: { services: Service[] }) {
  const { t } = useTranslation('executive');
  const f = useFormat();
  const ownerLabel = useOwnerLabel();
  const [open, setOpen] = useState(false);
  const owner = services[0]?.owner ?? null;
  const lines = kindLines(services, t('customers.countryJoin'));
  const tone = ownerTone(owner);
  return (
    <div className={open ? 'w-full' : 'contents'}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={t('customers.ownerGroup', {
          owner: ownerLabel(owner),
          n: f.number(services.length),
          kinds: lines.map((line) => line.kind).join(t('customers.countryJoin')),
        })}
        onClick={() => setOpen((value) => !value)}
        className={`${PILL} relative cursor-pointer text-start after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] ${tone}`}
      >
        <span className="font-semibold">{ownerLabel(owner)}</span>
        <span>{lines.map((line) => line.kind).join(t('customers.countryJoin'))}</span>
        <span className="rounded-full bg-surface/20 px-1.5 font-semibold tabular-nums">
          {f.number(services.length)}
        </span>
        <Icon
          name="chevronDown"
          size={14}
          className={`self-center transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <ul className="m-0 mt-1.5 flex list-none flex-col gap-1 rounded-xl bg-canvas p-2.5 text-caption">
          {lines.map((line) => (
            <li key={line.kind} className="flex flex-wrap gap-x-1.5">
              <span className="font-semibold">{line.kind}</span>
              {line.countries && <span className="text-text-2">{line.countries}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ServicePills({ services }: { services: Service[] }) {
  return (
    <div className="flex flex-wrap items-start gap-1">
      {byOwner(services).map(([key, group]) => {
        const [first] = group;
        if (!first) return null;
        return group.length === 1 ? (
          <ServicePill key={first.id} name={first.name} owner={first.owner} />
        ) : (
          <OwnerPill key={key} services={group} />
        );
      })}
    </div>
  );
}

interface Row {
  id: number;
  name: ReactNode;
  services: ReactNode;
  status?: ReactNode;
  next?: ReactNode;
  docs?: ReactNode;
  email?: ReactNode;
  activity?: ReactNode;
}

export function CustomerRows({ rows }: { rows: CustomerCase[] }) {
  const { t } = useTranslation(['executive', 'supervisor']);
  const f = useFormat();
  const dash = t('supervisor:dash');

  return (
    <ResponsiveList
      expanded
      rows={rows.map((row) => ({
        id: row.id,
        name: (
          <CustomerName
            name={row.name}
            detail={[
              row.file_number === null
                ? ''
                : t('customers.fileNumber', { n: f.digits(String(row.file_number)) }),
              row.contract,
            ]
              .filter(Boolean)
              .join(' · ')}
            id={row.id}
          />
        ),
        services: row.services.length ? <ServicePills services={row.services} /> : dash,
        status:
          row.stage === 'emailing' ? (
            <Chip tone="info" small>
              {t('customers.emailing')}
            </Chip>
          ) : row.stage ? (
            <StageChip stage={row.stage} small />
          ) : (
            dash
          ),
        next: (
          <div className="text-small">
            <div className="font-semibold">{row.next_task?.title ?? t('customers.noTask')}</div>
            {row.next_task?.due_at && (
              <time
                dateTime={row.next_task.due_at}
                className={`text-label ${row.next_task.urgency ? DUE_TONE[row.next_task.urgency] : 'text-text-2'}`}
              >
                {f.dateTime(row.next_task.due_at)}
              </time>
            )}
          </div>
        ),
        docs: row.docs ? (
          <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
            {t('customers.docsCount', {
              uploaded: f.number(row.docs.uploaded),
              required: f.number(row.docs.required),
            })}
            {row.docs.review > 0 && (
              <Chip tone="primary" small>
                {t('customers.reviewCount', { n: f.number(row.docs.review) })}
              </Chip>
            )}
          </div>
        ) : (
          dash
        ),
        email: row.email ? (
          <StatusText tone={EMAIL_TONE[row.email]}>
            {t(`customers.emailState.${row.email}`)}
          </StatusText>
        ) : (
          dash
        ),
        activity: row.last_activity ? (
          <time dateTime={row.last_activity} className="whitespace-nowrap">
            {f.timeAgo(row.last_activity)}
          </time>
        ) : (
          dash
        ),
      }))}
    />
  );
}

const COLUMNS = ['name', 'services', 'status', 'next', 'docs', 'email', 'activity'] as const;

const MOBILE_META = ['docs', 'email', 'activity'] as const;

function ResponsiveList({ rows, expanded = false }: { rows: Row[]; expanded?: boolean }) {
  const { t } = useTranslation('executive');
  const columns = expanded ? COLUMNS : COLUMNS.slice(0, 2);
  return (
    <>
      <div className="hidden overflow-x-auto lg:block">
        <table
          className={`w-full border-collapse text-start text-small ${expanded ? 'min-w-[960px]' : ''}`}
        >
          <thead className="bg-canvas text-label text-text-2">
            <tr>
              {columns.map((column) => (
                <th
                  key={column}
                  scope="col"
                  className={`${CELL} text-start font-medium whitespace-nowrap`}
                >
                  {t(`customers.column.${column}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="customer-row border-t border-hair">
                <th scope="row" className={`${CELL} min-w-40 text-start`}>
                  {row.name}
                </th>
                {columns.slice(1).map((column) => (
                  <td key={column} className={CELL}>
                    {row[column]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="m-0 list-none divide-y divide-hair p-0 lg:hidden">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-col gap-2.5 px-5 py-4">
            <div className="flex items-center justify-between gap-2">
              {row.name}
              {expanded && <span className="shrink-0">{row.status}</span>}
            </div>
            {expanded && <div className="rounded-xl bg-canvas px-3 py-2">{row.next}</div>}
            {row.services}
            {expanded && (
              <dl className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-label text-text-2">
                {MOBILE_META.map((column) => (
                  <div key={column} className="flex flex-wrap items-center gap-1.5">
                    <dt>{t(`customers.column.${column}`)}</dt>
                    <dd>{row[column]}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
