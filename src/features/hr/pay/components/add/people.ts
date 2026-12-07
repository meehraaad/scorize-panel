import { useTranslation } from 'react-i18next';
import { useFormat } from '@/lib/i18n/useFormat';
import type { Team } from '../../../api';
import type { Scope } from '../../api';

/** Someone «افزودن» can reach: an active member of staff. */
export interface Person {
  id: number;
  name: string;
  position: { id: number; name: string } | null;
  team: Team | null;
}

/** «برای چه کسانی»: everyone, one or more positions, one or more teams, or some people. */
export interface WhoValue {
  scope: Scope;
  positions: number[];
  teams: Team[];
  staff: number[];
}

export const EVERYONE: WhoValue = { scope: 'all', positions: [], teams: [], staff: [] };

/** The people `who` reaches, each once (a person has one position and one team). */
export function peopleOf(who: WhoValue, people: Person[]): Person[] {
  switch (who.scope) {
    case 'all':
      return people;
    case 'position':
      return people.filter((row) => row.position && who.positions.includes(row.position.id));
    case 'team':
      return people.filter((row) => row.team && who.teams.includes(row.team));
    case 'person':
      return people.filter((row) => who.staff.includes(row.id));
  }
}

/** A plain name for `who`: «همه‌ی کارکنان», or the picked positions, teams or people. */
export function useWhoName() {
  const { t } = useTranslation('hr');
  const f = useFormat();
  return (who: WhoValue, people: Person[]) => {
    const names =
      who.scope === 'all'
        ? []
        : who.scope === 'position'
          ? [
              ...new Map(
                people.flatMap((row) => (row.position ? [[row.position.id, row.position]] : [])),
              ).values(),
            ]
              .filter((row) => who.positions.includes(row.id))
              .map((row) => row.name)
          : who.scope === 'team'
            ? who.teams.map((team) => t(`team.${team}`))
            : people.filter((row) => who.staff.includes(row.id)).map((row) => row.name);
    if (who.scope === 'all') return t('pay.add.scopes.all');
    return names.length ? f.list(names) : '…';
  };
}

/** A group's name as Django sends it in a 409 `exists` ('' is everyone, a team its key). */
export function useGroupName() {
  const { t } = useTranslation('hr');
  return (scope: Scope, label: string) =>
    label === ''
      ? t('pay.add.scopes.all')
      : scope === 'team'
        ? t(`team.${label as Team}`, { defaultValue: label })
        : label;
}
