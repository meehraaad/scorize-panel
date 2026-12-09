import { useQuery } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSearchParams } from '@/lib/router/searchParams';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { FilterTabs } from '@/components/ui/Filters';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { ProgressBar } from '@/components/ui/Progress';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useFormat } from '@/lib/i18n/useFormat';
import { managerTeamQuery, type TeamPerson } from '../api';
import { loadTone, scopeText, teamLabel } from '../contracts/load';
import { contractsLanePath, teamCasesPath } from '../paths';
import { MoveDialog } from './MoveDialog';

/** «شلوغ» from 85 % of their capacity; the bar turns amber at 65 % (Team.dc.html). */
const TEAM_BUSY = 0.85;
const TEAM_CAUTION = 0.65;
const SHOWS = ['busy', 'waiting', 'overdue'] as const;
type Show = (typeof SHOWS)[number];

const TILE =
  'flex min-h-tap flex-col items-start gap-1 rounded-2xl bg-hero-raised px-4 py-3 text-start hover:bg-hero-line aria-pressed:bg-hero-line aria-pressed:shadow-[inset_0_0_0_1.5px_currentColor]';

/** Open services against capacity; null without a capacity (or with client services off). */
const teamShare = (person: Pick<TeamPerson, 'services' | 'capacity'>, extra = 0) =>
  person.capacity && person.services !== null ? (person.services + extra) / person.capacity : null;

const isBusy = (person: TeamPerson) => (teamShare(person) ?? 0) >= TEAM_BUSY;

const SHOWN: Record<Show, (person: TeamPerson) => boolean> = {
  busy: isBusy,
  waiting: (person) => person.waiting > 0,
  overdue: (person) => person.overdue > 0,
};

/** The busiest first by load ÷ capacity; without a capacity after them, by their services. */
function byLoad(a: TeamPerson, b: TeamPerson) {
  const sa = teamShare(a);
  const sb = teamShare(b);
  if (sa !== null && sb !== null) return sb - sa || a.name.localeCompare(b.name);
  if (sa !== null) return -1;
  if (sb !== null) return 1;
  return (b.services ?? 0) - (a.services ?? 0) || a.name.localeCompare(b.name);
}

/**
 * «تیم» (Team.dc.html, `can_assign_supervisor`): each person's load against their capacity, their
 * cases, waiting customers and tasks, the busiest first. The tiles and team chips filter the list
 * (`?show=`, `?team=`); «انتقال کار» moves their work (`?person=` opens it). `?focus=` brings one
 * person's card into view and rings it («بارش در تیم» on «وضعیت خدمت‌ها» and the report).
 */
export default function TeamPage() {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const { data } = useQuery(managerTeamQuery);
  const [params, setParams] = useSearchParams();
  const show = SHOWS.find((key) => key === params.get('show')) ?? null;
  const team = params.get('team');
  const personId = Number(params.get('person'));
  const moving = data?.people.find((one) => one.id === personId) ?? null;
  const focusId = Number(params.get('focus')) || null;

  const update = (patch: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(patch)) {
          if (value === null) next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace: true, preventScrollReset: true },
    );

  // An address naming someone not on the team opens nothing; drop it.
  useEffect(() => {
    if (data && params.has('person') && !moving) update({ person: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, moving]);

  // Once the list is there, the focused person's card scrolls into view.
  useEffect(() => {
    if (!data || !focusId) return;
    document
      .getElementById(`person-${String(focusId)}`)
      ?.closest('li')
      ?.scrollIntoView({ block: 'center' });
  }, [data, focusId]);

  if (!data)
    return (
      <PageStack>
        <PageHeader title={t('manager.team.title')} subtitle={t('manager.team.subtitle')} />
        <SkeletonRows rows={6} />
      </PageStack>
    );

  const teams = [...new Set(data.people.map((person) => person.team))];
  const list = data.people
    .filter((person) => !team || person.team === team)
    .filter((person) => !show || SHOWN[show](person))
    .sort(byLoad);
  const tiles: { key: Show | null; label: string; value: number; tone: string }[] = [
    {
      key: null,
      label: t('manager.team.totals.cases'),
      value: data.totals.cases,
      tone: 'text-on-hero',
    },
    {
      key: 'busy',
      label: t('manager.team.totals.busy'),
      value: data.people.filter(isBusy).length,
      tone: 'text-hero-current',
    },
    {
      key: 'waiting',
      label: t('manager.team.totals.waiting'),
      value: data.totals.waiting,
      tone: 'text-hero-danger',
    },
    {
      key: 'overdue',
      label: t('manager.team.totals.overdue'),
      value: data.people.reduce((sum, person) => sum + person.overdue, 0),
      tone: 'text-hero-danger',
    },
  ];
  const unowned = data.totals.unowned_services ?? 0;

  return (
    <PageStack>
      <PageHeader title={t('manager.team.title')} subtitle={t('manager.team.subtitle')} />
      <section
        aria-label={t('manager.team.totals.label')}
        className="grid grid-cols-2 gap-2.5 rounded-card-sm bg-hero p-4 text-on-hero shadow-hero lg:grid-cols-4 lg:gap-3 lg:rounded-card lg:p-6"
      >
        {tiles.map(({ key, label, value, tone }) => (
          <button
            key={key ?? 'all'}
            type="button"
            aria-pressed={show === key}
            onClick={() => update({ show: key === null || show === key ? null : key })}
            className={TILE}
          >
            <span className="text-label text-on-hero-2">{label}</span>
            <span className={`text-title leading-none font-extrabold tabular-nums ${tone}`}>
              {f.number(value)}
            </span>
          </button>
        ))}
      </section>
      {(data.totals.no_supervisor > 0 || unowned > 0) && (
        <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {data.totals.no_supervisor > 0 && (
            <Link to={teamCasesPath('none')} className="text-primary-text hover:underline">
              {t('manager.team.openNoSupervisor', { n: f.number(data.totals.no_supervisor) })}
            </Link>
          )}
          {unowned > 0 && (
            <Link to={contractsLanePath('unowned')} className="text-primary-text hover:underline">
              {t('manager.team.openUnowned', { n: f.number(unowned) })}
            </Link>
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {teams.length > 1 && (
          <FilterTabs<string>
            label={t('manager.team.teams')}
            look="pills"
            value={team ?? ''}
            onChange={(value) => update({ team: value || null })}
            options={[
              { value: '', label: t('manager.team.allTeams') },
              ...teams.map((one) => ({ value: one, label: teamLabel(t, one) })),
            ]}
          />
        )}
        <span className="ms-auto text-small text-text-2">
          {t('manager.team.sortNote', { n: f.number(list.length) })}
        </span>
      </div>
      {list.length === 0 ? (
        <p className="m-0 rounded-card-sm bg-surface p-5 text-[15px] text-text-2 shadow-panel">
          {data.people.length ? t('manager.team.noneShown') : t('manager.team.empty')}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {list.map((person) => (
            <PersonCard
              key={person.id}
              person={person}
              current={moving?.id === person.id}
              focused={focusId === person.id}
              onMove={() => update({ person: String(person.id) })}
            />
          ))}
        </ul>
      )}
      {moving && (
        <MoveDialog
          person={moving}
          people={data.people}
          open
          onClose={() => update({ person: null })}
        />
      )}
    </PageStack>
  );
}

function PersonCard({
  person,
  current,
  focused,
  onMove,
}: {
  person: TeamPerson;
  current: boolean;
  focused: boolean;
  onMove: () => void;
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const share = teamShare(person);
  const pct = Math.min(100, Math.round((share ?? 0) * 100));
  const cell = (label: string, value: number, note: ReactNode = null, warn = false) => (
    <div className="flex flex-col rounded-xl bg-canvas px-3 py-2">
      <dt className="text-label text-text-2">{label}</dt>
      <dd
        className={`m-0 text-[18px] font-extrabold tabular-nums ${warn && value > 0 ? 'text-danger' : ''}`}
      >
        {f.number(value)}
      </dd>
      {note && <dd className="m-0 text-xs text-text-2">{note}</dd>}
    </div>
  );
  return (
    <li
      aria-labelledby={`person-${person.id}`}
      className={`flex flex-col gap-3 rounded-card-sm bg-surface p-4 shadow-panel lg:p-5 ${
        current || focused
          ? 'outline-[1.5px] -outline-offset-[1.5px] outline-primary outline-solid'
          : ''
      }`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Avatar name={person.name} size="md" />
        <div className="flex min-w-0 flex-[1_1_200px] flex-col">
          <span className="flex flex-wrap items-center gap-2">
            <h2 id={`person-${person.id}`} className="m-0 text-[16px] font-bold">
              {person.name}
            </h2>
            <span className="text-label text-text-2">{teamLabel(t, person.team)}</span>
            {share !== null && share >= TEAM_BUSY && (
              <Chip tone="warn" small>
                {t('manager.team.busy')}
              </Chip>
            )}
          </span>
          <span className="text-label text-text-2">
            {t('manager.team.domains', { list: scopeText(t, f.list, person) })}
          </span>
        </div>
        <Link
          to={teamCasesPath(person.id)}
          className="inline-flex min-h-tap items-center rounded-xl px-3 text-small font-semibold text-primary-text hover:underline"
        >
          {t('manager.team.theirCases')}
        </Link>
        <Button
          variant={current ? 'primary' : 'outline'}
          className="h-11 text-sm"
          disabled={person.cases === 0}
          onClick={onMove}
        >
          {t('manager.move.open')}
        </Button>
      </div>
      {person.services !== null && (
        <div className="flex items-center gap-2.5">
          <ProgressBar
            className="flex-1"
            value={pct}
            tone={loadTone(share, { caution: TEAM_CAUTION, busy: TEAM_BUSY, calm: 'good' })}
            label={
              share === null
                ? t('manager.team.noCapacity')
                : t('manager.team.loadAria', { n: f.number(pct) })
            }
          />
          <span className="text-label whitespace-nowrap text-text-2 tabular-nums">
            {person.capacity
              ? t('manager.team.loadOf', {
                  n: f.number(person.services),
                  cap: f.number(person.capacity),
                })
              : t('manager.team.loadNoCap', { n: f.number(person.services) })}
          </span>
        </div>
      )}
      <dl className="m-0 grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(120px,1fr))]">
        {cell(t('manager.team.cases'), person.cases, t('manager.team.casesNote'))}
        {cell(
          t('manager.team.waiting'),
          person.waiting,
          person.waiting_since
            ? t('manager.team.waitingSince', { since: f.timeAgo(person.waiting_since) })
            : t('manager.team.allAnswered'),
          true,
        )}
        {person.services !== null &&
          cell(t('manager.team.services'), person.services, t('manager.team.servicesNote'))}
        {cell(t('manager.team.tasks'), person.tasks)}
        {cell(t('manager.team.overdue'), person.overdue, null, true)}
      </dl>
    </li>
  );
}
