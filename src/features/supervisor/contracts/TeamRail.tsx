import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/Progress';
import { useFormat } from '@/lib/i18n/useFormat';
import type { ContractPerson, ContractService } from '../api';
import { fitOf, leads, loadPct, loadShare, loadText, loadTone, scopeText } from './load';

const teamOf = (t: ReturnType<typeof useTranslation<'supervisor'>>['t'], team: string | null) =>
  t(`contracts.team.${team ?? 'other'}`, { defaultValue: t('contracts.team.other') });

/** One person's load: name, team · domains, «۱۴ از ۲۴» and the bar. */
function PersonLoad({ person }: { person: ContractPerson }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const share = loadShare(person);
  return (
    <>
      <span className="flex items-center gap-2.5">
        <Avatar name={person.name} size="sm" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1 text-small font-semibold">
            {person.name}
            {leads(person.scopes) && (
              <>
                <Icon name="star" size={12} filled className="text-primary-text" />
                <span className="sr-only">{t('contracts.rail.lead')}</span>
              </>
            )}
          </span>
          <span className="truncate text-label text-text-2">
            {teamOf(t, person.team)} · {scopeText(t, f.list, person)}
          </span>
        </span>
        <span className="text-label whitespace-nowrap text-text-2 tabular-nums">
          {loadText(t, f.number, person)}
        </span>
      </span>
      <ProgressBar size="sm" value={loadPct(person)} tone={loadTone(share)} />
    </>
  );
}

/**
 * «بار تیم» (Main.dc.html): each person's open services against their capacity, beside the list.
 * With services chosen, each row hands them to that person («بسپار به …»), as many as are in
 * their team, and opens the review.
 */
export function TeamRail({
  people,
  chosen,
  onGive,
}: {
  people: ContractPerson[];
  chosen: readonly ContractService[];
  onGive: (person: ContractPerson) => void;
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  return (
    <aside
      aria-labelledby="team-rail"
      className="flex min-w-0 flex-col gap-3 rounded-card-sm bg-surface p-4 shadow-panel lg:p-5"
    >
      <div>
        <h2 id="team-rail" className="m-0 text-section font-bold">
          {t('contracts.rail.title')}
        </h2>
        <p className="m-0 text-small text-text-2">
          {chosen.length ? t('contracts.rail.hintChosen') : t('contracts.rail.hint')}
        </p>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {people.map((person) => {
          const { can } = fitOf(person, chosen);
          return (
            <li key={person.id} className="flex flex-col gap-1.5 rounded-2xl p-2">
              <PersonLoad person={person} />
              {chosen.length > 0 && (
                <button
                  type="button"
                  disabled={can === 0}
                  onClick={() => onGive(person)}
                  className="min-h-tap rounded-xl bg-tint px-3 text-small font-semibold text-primary-text disabled:bg-canvas disabled:text-text-2"
                >
                  {can === 0
                    ? t('contracts.rail.notTheirTeam')
                    : can < chosen.length
                      ? t('contracts.rail.giveSome', {
                          name: person.name,
                          n: f.number(can),
                          of: f.number(chosen.length),
                        })
                      : t('contracts.rail.give', { name: person.name })}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

/** «بر اساس کارشناس»: one card per person with their load; the chosen one's services list below. */
export function PeopleCards({
  people,
  current,
  onOpen,
}: {
  people: ContractPerson[];
  current: number | null;
  onOpen: (person: ContractPerson) => void;
}) {
  const { t } = useTranslation('supervisor');
  return (
    <ul
      aria-label={t('contracts.people.label')}
      className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3 p-0"
    >
      {people.map((person) => (
        <li key={person.id}>
          <button
            type="button"
            aria-pressed={person.id === current}
            onClick={() => onOpen(person)}
            className={`flex w-full flex-col gap-2 rounded-card-sm bg-surface p-4 text-start ${
              person.id === current
                ? 'shadow-[inset_0_0_0_2px_var(--primary)]'
                : 'shadow-panel hover:shadow-[inset_0_0_0_1px_var(--line-3)]'
            }`}
          >
            <PersonLoad person={person} />
          </button>
        </li>
      ))}
    </ul>
  );
}
