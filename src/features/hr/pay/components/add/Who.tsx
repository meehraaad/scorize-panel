import { useTranslation } from 'react-i18next';
import { ChoiceGroup, TogglePill } from '@/components/ui/Choices';
import { useFormat } from '@/lib/i18n/useFormat';
import type { Scope } from '../../api';
import { EVERYONE, type Person, type WhoValue } from './people';

const SCOPES: readonly Scope[] = ['all', 'position', 'team', 'person'];

export function Who({
  value,
  onChange,
  people,
}: {
  value: WhoValue;
  onChange: (value: WhoValue) => void;
  people: Person[];
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const positions = [
    ...new Map(
      people.flatMap((row) => (row.position ? [[row.position.id, row.position]] : [])),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name));
  const teams = [...new Set(people.flatMap((row) => (row.team ? [row.team] : [])))];
  const options =
    value.scope === 'position'
      ? positions.map((row) => ({
          key: `p${String(row.id)}`,
          label: row.name,
          count: people.filter((person) => person.position?.id === row.id).length,
          on: value.positions.includes(row.id),
          toggle: (on: boolean) =>
            onChange({ ...value, positions: flip(value.positions, row.id, on) }),
        }))
      : value.scope === 'team'
        ? teams.map((team) => ({
            key: `t${team}`,
            label: t(`team.${team}`),
            count: people.filter((person) => person.team === team).length,
            on: value.teams.includes(team),
            toggle: (on: boolean) => onChange({ ...value, teams: flip(value.teams, team, on) }),
          }))
        : value.scope === 'person'
          ? people.map((row) => ({
              key: `s${String(row.id)}`,
              label: row.name,
              count: null,
              on: value.staff.includes(row.id),
              toggle: (on: boolean) => onChange({ ...value, staff: flip(value.staff, row.id, on) }),
            }))
          : [];
  return (
    <section className="flex flex-col gap-3" aria-labelledby="add-who">
      <h3 id="add-who" className="m-0 text-[15px] font-bold">
        {t('pay.add.step.who')}
      </h3>
      <ChoiceGroup
        legend={t('pay.add.step.who')}
        hideLegend
        look="pills"
        options={SCOPES.map((scope) => ({ value: scope, label: t(`pay.add.scopes.${scope}`) }))}
        value={value.scope}
        onChange={(scope) => onChange({ ...EVERYONE, scope })}
      />
      {options.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-hair pt-3">
          {options.map((option) => (
            <TogglePill
              key={option.key}
              label={option.label}
              badge={option.count === null ? undefined : f.number(option.count)}
              checked={option.on}
              onChange={option.toggle}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function flip<T>(list: T[], item: T, on: boolean): T[] {
  return on ? (list.includes(item) ? list : [...list, item]) : list.filter((row) => row !== item);
}
