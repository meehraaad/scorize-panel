import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { SelectField, TogglePill } from '@/components/ui/Choices';
import { IconButton } from '@/components/ui/IconButton';
import { SectionCard } from '@/components/ui/SectionCard';
import { TextField } from '@/components/ui/TextField';
import { useFormat } from '@/lib/i18n/useFormat';
import type { ServiceKind } from '../../api';
import { insertAt, type StageRow } from './draft';

const EVERY_COUNTRY = 'all';

/**
 * «مرحله‌ها»: the stages as a pipeline with each one's open services, then one row per stage to
 * rename, give a country, mark final, move or remove (a stage with open services, or one the
 * system moves services to, stays). Edits go into the kind's draft; the page's bar saves them.
 */
export function StagesEditor({
  kind,
  name,
  rows,
  perCountry,
  countries,
  tried,
  onChange,
}: {
  kind: ServiceKind;
  /** The kind's name as it is being edited. */
  name: string;
  rows: StageRow[];
  perCountry: boolean;
  countries: { id: number; name: string }[];
  tried: boolean;
  onChange: (rows: StageRow[]) => void;
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const added = useRef(0);
  const countryName = (id: number | null) =>
    id === null ? null : (countries.find((country) => country.id === id)?.name ?? null);

  if (!kind.has_stages) {
    return (
      <SectionCard id="kind-stages" variant="panel" title={t('manager.kinds.stages.title')}>
        <p className="m-0 text-small text-text-2">{t('manager.kinds.stages.noStages', { name })}</p>
      </SectionCard>
    );
  }

  const change = (index: number, patch: Partial<StageRow>) =>
    onChange(rows.map((row, at) => (at === index ? { ...row, ...patch } : row)));
  const swap = (index: number, other: number) => {
    const next = [...rows];
    const [a, b] = [next[index], next[other]];
    if (!a || !b) return;
    next[index] = b;
    next[other] = a;
    onChange(next);
  };
  const add = () => {
    added.current += 1;
    const at = insertAt(rows);
    onChange([
      ...rows.slice(0, at),
      {
        row: `n${String(added.current)}`,
        name: t('manager.kinds.stages.newName'),
        country: null,
        final: false,
        services: 0,
        removable: true,
      },
      ...rows.slice(at),
    ]);
  };
  const count = (services: number) =>
    services ? t('manager.kinds.stages.count', { n: f.number(services) }) : null;

  return (
    <SectionCard
      id="kind-stages"
      variant="panel"
      title={t('manager.kinds.stages.title')}
      subtitle={
        kind.follows_case
          ? t('manager.kinds.stages.followsCase', { name })
          : t('manager.kinds.stages.note')
      }
      end={
        <Button variant="outline" className="h-11 text-sm" onClick={add}>
          {t('manager.kinds.stages.add')}
        </Button>
      }
    >
      {rows.length === 0 ? (
        <p className="m-0 rounded-2xl bg-warn-tint px-4 py-3 text-small font-semibold text-warn">
          {t('manager.kinds.stages.none')}
        </p>
      ) : (
        <ol
          aria-label={t('manager.kinds.stages.pipeline', { name })}
          className="m-0 flex list-none overflow-x-auto p-0 pt-1"
        >
          {rows.map((row, index) => {
            const country = countryName(row.country);
            return (
              <li
                key={row.row}
                className="relative flex min-w-[112px] flex-1 flex-col items-center gap-1.5 px-1 text-center"
              >
                {index < rows.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-4 h-0.5 w-full bg-line-2 ltr:left-1/2 rtl:right-1/2"
                  />
                )}
                <span
                  className={`relative flex size-8 items-center justify-center rounded-full text-small font-bold ${
                    row.final
                      ? 'bg-good text-on-primary'
                      : row.services
                        ? 'bg-primary text-on-primary'
                        : 'bg-track text-text-2'
                  }`}
                >
                  {f.number(index + 1)}
                </span>
                <span className="text-label font-semibold text-balance">
                  {country
                    ? t('manager.kinds.stages.inCountry', { name: row.name, country })
                    : row.name}
                </span>
                <span className="text-label text-text-2">{count(row.services) ?? '—'}</span>
              </li>
            );
          })}
        </ol>
      )}

      {rows.length > 0 && (
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
          {rows.map((row, index) => {
            const n = f.number(index + 1);
            const label = row.name || t('manager.kinds.stages.row', { n });
            const stays = row.services
              ? t('manager.kinds.stages.inUse', { n: f.number(row.services) })
              : row.removable
                ? undefined
                : t('manager.kinds.stages.builtIn');
            return (
              <li
                key={row.row}
                className={`flex flex-wrap items-center gap-2.5 rounded-2xl px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--line-2)] ${
                  row.final ? 'bg-good-tint' : 'bg-surface'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex size-7 flex-none items-center justify-center rounded-full text-label font-bold ${
                    row.final ? 'bg-good text-on-primary' : 'bg-tint text-primary-text'
                  }`}
                >
                  {n}
                </span>
                <div className="min-w-0 flex-[1_1_180px]">
                  <TextField
                    label={t('manager.kinds.stages.row', { n })}
                    hideLabel
                    value={row.name}
                    onChange={(event) => change(index, { name: event.target.value })}
                    error={tried && !row.name.trim() ? t('manager.kinds.nameRequired') : undefined}
                  />
                </div>
                {perCountry && (
                  <SelectField
                    label={t('manager.kinds.stages.country', { n })}
                    hideLabel
                    value={row.country === null ? EVERY_COUNTRY : String(row.country)}
                    onChange={(value) =>
                      change(index, { country: value === EVERY_COUNTRY ? null : Number(value) })
                    }
                    disabled={!row.removable && row.id !== undefined}
                    options={[
                      { value: EVERY_COUNTRY, label: t('manager.kinds.stages.everyCountry') },
                      ...countries.map((one) => ({
                        value: String(one.id),
                        label: t('manager.kinds.stages.onlyCountry', { name: one.name }),
                      })),
                    ]}
                  />
                )}
                <TogglePill
                  label={t('manager.kinds.stages.final')}
                  checked={row.final}
                  onChange={(final) => change(index, { final })}
                />
                <span className="min-w-16 text-center text-label text-text-2">
                  {count(row.services) ?? t('manager.kinds.stages.empty')}
                </span>
                <span className="flex gap-1">
                  <IconButton
                    icon="chevronDown"
                    className="rotate-180"
                    aria-label={t('manager.kinds.stages.up', { name: label })}
                    disabled={index === 0}
                    onClick={() => swap(index, index - 1)}
                  />
                  <IconButton
                    icon="chevronDown"
                    aria-label={t('manager.kinds.stages.down', { name: label })}
                    disabled={index === rows.length - 1}
                    onClick={() => swap(index, index + 1)}
                  />
                  <IconButton
                    icon="trash"
                    tone="danger"
                    aria-label={t('manager.kinds.stages.remove', { name: label })}
                    title={stays}
                    disabled={stays !== undefined}
                    onClick={() => onChange(rows.filter((_, at) => at !== index))}
                  />
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <p className="m-0 text-label text-text-2">{t('manager.kinds.stages.footnote')}</p>
    </SectionCard>
  );
}
