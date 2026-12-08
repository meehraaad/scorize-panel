import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Icon, type IconName } from '@/components/ui/Icon';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { PageColumns } from '@/components/ui/PageColumns';
import { SectionCard } from '@/components/ui/SectionCard';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import type { TeamReportData, TeamReportKind, TeamReportPerson } from '../api/teamReport';
import { useSetCapacity } from '../api/teamReportMutations';
import { CountryTable, MissedDeadlines } from '../components/ReportMain';
import { IdleCases } from '../components/ReportSide';
import { useDuration } from '../components/useDuration';
import { teamLabel } from '../contracts/load';
import { contractsLanePath, teamCasesPath, teamPersonPath } from '../paths';

/** A stage held longer than this (median days) is a bottleneck. */
const SLOW_STAGE_DAYS = 14;
const TICKETS = '/executive/tickets';
const DOCUMENTS_TO_REVIEW = '/executive/customers?scope=all&queue=review';

/** Today's picture: what is stuck, where services wait, each person, and the follow-ups. */
export function TeamReportOverview({ data }: { data: TeamReportData }) {
  const { t } = useTranslation('supervisor');
  return (
    <>
      <Alerts data={data} />
      <PageColumns
        asideLabel={t('manager.report.people.title')}
        main={
          <div className="flex flex-col gap-4 lg:gap-7">
            {data.stages && <Stages kinds={data.stages} />}
            <CountryTable
              countries={data.countries}
              subtitle={t('manager.report.countriesSubtitle')}
            />
            <MissedDeadlines missed={data.missed} />
          </div>
        }
        aside={
          <div className="flex flex-col gap-4 lg:gap-7">
            <People people={data.people} />
            <IdleCases idle={data.idle} />
          </div>
        }
      />
    </>
  );
}

function Alerts({ data }: { data: TeamReportData }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const { alerts } = data;
  const items: {
    key: 'unowned' | 'waiting' | 'documents' | 'idle' | 'missed' | 'noSupervisor';
    value: number;
    icon: IconName;
    to: string;
    hash?: boolean;
  }[] = [
    ...(alerts.unowned_services === null
      ? []
      : [
          {
            key: 'unowned' as const,
            value: alerts.unowned_services,
            icon: 'userPlus' as const,
            to: contractsLanePath('unowned'),
          },
        ]),
    { key: 'waiting', value: alerts.waiting_over_day, icon: 'chat', to: TICKETS },
    {
      key: 'documents',
      value: alerts.documents_waiting,
      icon: 'document',
      to: DOCUMENTS_TO_REVIEW,
    },
    { key: 'idle', value: alerts.idle, icon: 'clock', to: '#report-idle', hash: true },
    { key: 'missed', value: alerts.missed, icon: 'calendar', to: '#report-missed', hash: true },
    { key: 'noSupervisor', value: alerts.no_supervisor, icon: 'users', to: teamCasesPath('none') },
  ];
  const tile =
    'flex min-h-row items-center gap-3 rounded-card-sm bg-surface px-4 py-3 text-text shadow-panel hover:bg-canvas';
  const body = (item: (typeof items)[number]) => (
    <>
      <span
        aria-hidden="true"
        className={`flex size-10 flex-none items-center justify-center rounded-xl ${
          item.value > 0 ? 'bg-danger-tint text-danger' : 'bg-neutral-tint text-neutral'
        }`}
      >
        <Icon name={item.icon} size={20} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-[22px] leading-8 font-bold tabular-nums">{f.number(item.value)}</span>
        <span className="text-[13px] leading-5 text-text-2">
          {t(`manager.report.alerts.${item.key}`)}
        </span>
      </span>
    </>
  );
  return (
    <section aria-label={t('manager.report.alerts.label')} className="flex flex-col gap-2.5">
      <h2 className="m-0 text-base font-bold">{t('manager.report.alerts.title')}</h2>
      <ul className="m-0 grid list-none grid-cols-2 gap-2.5 p-0 sm:grid-cols-3 xl:grid-cols-6">
        {items.map((item) => (
          <li key={item.key} className="flex">
            {item.hash ? (
              <a href={item.to} className={`${tile} flex-1`}>
                {body(item)}
              </a>
            ) : (
              <Link to={item.to} className={`${tile} flex-1`}>
                {body(item)}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The kinds' open services per stage: a bar each, a part per stage, slow stages in red. */
function Stages({ kinds }: { kinds: TeamReportKind[] }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const slowest = kinds
    .flatMap((kind) => kind.stages.map((stage) => ({ kind, stage })))
    .filter(({ stage }) => stage.name !== null && stage.median_days !== null)
    .sort((a, b) => (b.stage.median_days ?? 0) - (a.stage.median_days ?? 0))[0];
  return (
    <SectionCard
      variant="panel"
      size="lg"
      id="report-stages"
      title={
        slowest && (slowest.stage.median_days ?? 0) > SLOW_STAGE_DAYS
          ? t('manager.report.stages.bottleneck', {
              kind: slowest.kind.name,
              stage: slowest.stage.name,
              n: f.number(slowest.stage.median_days ?? 0),
            })
          : t('manager.report.stages.title')
      }
      subtitle={t('manager.report.stages.subtitle', { n: f.number(SLOW_STAGE_DAYS) })}
    >
      {kinds.length === 0 ? (
        <p className="m-0 text-sm leading-7 text-text-2">{t('manager.report.stages.none')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {kinds.map((kind) => (
            <li key={kind.key} className="flex flex-col gap-1.5">
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-[15px] font-semibold">{kind.name}</span>
                <span className="text-[13px] text-text-2">
                  {t('manager.report.stages.open', { n: f.number(kind.open) })}
                </span>
              </span>
              <span className="flex min-h-12 flex-wrap gap-1">
                {kind.stages.map((stage) => {
                  const slow = (stage.median_days ?? 0) > SLOW_STAGE_DAYS;
                  const name = stage.name ?? t('manager.report.stages.noStage');
                  return (
                    <span
                      key={name}
                      title={name}
                      className={`flex min-w-24 flex-col justify-center rounded-xl px-2.5 py-1.5 ${
                        slow ? 'bg-danger-tint text-danger' : 'bg-tint text-text'
                      }`}
                      style={{ flex: `${String(Math.max(stage.open, 1))} 1 0` }}
                    >
                      <span className="truncate text-[13px] font-semibold">
                        {t('manager.report.stages.stage', { name, n: f.number(stage.open) })}
                      </span>
                      <span className="text-xs text-text-2">
                        {stage.median_days === null
                          ? t('dash')
                          : t('reports.days', { n: f.number(stage.median_days) })}
                      </span>
                    </span>
                  );
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

type Health = 'full' | 'behind' | 'good';

function healthOf(person: TeamReportPerson): Health {
  const load = person.services ?? person.cases;
  if (person.capacity !== null && load > person.capacity) return 'full';
  return person.overdue >= 5 || person.waiting >= 4 ? 'behind' : 'good';
}

const HEALTH_TONE: Record<Health, string> = {
  full: 'bg-danger-tint text-danger',
  behind: 'bg-warn-tint text-warn',
  good: 'bg-good-tint text-good',
};

function People({ people }: { people: TeamReportPerson[] }) {
  const { t } = useTranslation('supervisor');
  return (
    <SectionCard variant="panel" id="report-people" title={t('manager.report.people.title')}>
      {people.length === 0 ? (
        <p className="m-0 text-sm leading-7 text-text-2">{t('manager.team.empty')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {people.map((person) => (
            <PersonCard key={person.id} person={person} />
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function PersonCard({ person }: { person: TeamReportPerson }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const duration = useDuration();
  const [editing, setEditing] = useState(false);
  const health = healthOf(person);
  const load = person.services ?? person.cases;
  const share = person.capacity ? Math.min(load / person.capacity, 1) : 0;
  const scope =
    person.scopes
      .map(
        (one) =>
          [one.kind, one.country].filter(Boolean).join(' · ') ||
          t('manager.report.people.everything'),
      )
      .join('، ') || person.countries.join('، ');
  const cell = (label: string, value: string, warn = false) => (
    <div className="flex flex-col">
      <dt className="text-xs text-text-2">{label}</dt>
      <dd className={`m-0 text-[15px] font-semibold tabular-nums ${warn ? 'text-danger' : ''}`}>
        {value}
      </dd>
    </div>
  );
  return (
    <li
      aria-label={person.name}
      className="flex flex-col gap-2 rounded-card-sm border border-hair px-3.5 py-3"
    >
      <span className="flex items-center gap-2">
        <span className="flex min-w-0 flex-1 flex-col">
          <Link
            to={teamPersonPath(person.id)}
            className="truncate text-[15px] font-semibold text-text hover:underline"
          >
            {person.name}
          </Link>
          <span className="truncate text-xs text-text-2">
            {[teamLabel(t, person.team), scope].filter(Boolean).join(' · ')}
          </span>
        </span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${HEALTH_TONE[health]}`}
        >
          {t(`manager.report.people.health.${health}`)}
        </span>
      </span>
      <span className="flex items-center gap-2 text-xs text-text-2">
        <span className="whitespace-nowrap">
          {person.capacity === null
            ? t('manager.report.people.loadNoCapacity', { n: f.number(load) })
            : t('manager.report.people.load', {
                n: f.number(load),
                capacity: f.number(person.capacity),
              })}
        </span>
        <span aria-hidden="true" className="flex h-2 flex-1 overflow-hidden rounded-full bg-track">
          <span
            className={`rounded-full ${health === 'full' ? 'bg-danger' : 'bg-primary'}`}
            style={{ width: `${String(Math.round(share * 100))}%` }}
          />
        </span>
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label={t('manager.report.capacity.edit', { name: person.name })}
          className="-my-2 inline-flex min-h-tap items-center px-1 font-semibold text-primary-text hover:underline"
        >
          {t('manager.report.capacity.button')}
        </button>
      </span>
      <dl className="m-0 grid grid-cols-4 gap-1.5">
        {cell(
          t('manager.report.people.reply'),
          person.now.median_minutes === null ? t('dash') : duration(person.now.median_minutes),
        )}
        {cell(t('manager.team.waiting'), f.number(person.waiting), person.waiting >= 4)}
        {cell(t('manager.team.overdue'), f.number(person.overdue), person.overdue >= 5)}
        {cell(t('manager.report.people.accepted'), f.number(person.now.accepted))}
      </dl>
      {editing && <CapacityDialog person={person} onClose={() => setEditing(false)} />}
    </li>
  );
}

function CapacityDialog({ person, onClose }: { person: TeamReportPerson; onClose: () => void }) {
  const { t } = useTranslation('supervisor');
  const [value, setValue] = useState(
    person.capacity ?? Math.max(person.services ?? person.cases, 10),
  );
  const save = useSetCapacity();
  const submit = (capacity: number | null) =>
    save.mutate(
      { person: person.id, capacity },
      {
        onSuccess: () => {
          toast.success(t('manager.report.capacity.saved'));
          onClose();
        },
        onError: () => toast.error(t('manager.report.capacity.failed')),
      },
    );
  return (
    <Dialog
      open
      size="center"
      onClose={onClose}
      title={t('manager.report.capacity.title', { name: person.name })}
      subtitle={t('manager.report.capacity.subtitle')}
      closeLabel={t('manager.report.capacity.close')}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button disabled={save.isPending} onClick={() => submit(value)}>
            {t('manager.report.capacity.save')}
          </Button>
          {person.capacity !== null && (
            <Button variant="outline" disabled={save.isPending} onClick={() => submit(null)}>
              {t('manager.report.capacity.clear')}
            </Button>
          )}
        </div>
      }
    >
      <NumberStepper
        label={t('manager.report.capacity.field')}
        value={value}
        onChange={setValue}
        min={1}
        max={500}
        unit={t('manager.report.capacity.unit')}
        decreaseLabel={t('manager.report.capacity.less')}
        increaseLabel={t('manager.report.capacity.more')}
      />
    </Dialog>
  );
}
