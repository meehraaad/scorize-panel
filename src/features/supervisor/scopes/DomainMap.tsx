import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { useFormat } from '@/lib/i18n/useFormat';
import type { ScopesData } from '../api';
import { kindTone } from '../contracts/tones';
import {
  applies,
  domainName,
  isExact,
  isWider,
  mapCountries,
  sameCell,
  totals,
  type DomainCell,
} from './domains';

/** A kind's colour dot in the column head (the board's swatches). */
const DOT = {
  primary: 'bg-primary',
  info: 'bg-info',
  warn: 'bg-warn',
  good: 'bg-good',
  danger: 'bg-danger',
  neutral: 'bg-text-3',
} as const;

/**
 * «نقشه‌ی دامنه‌ها»: countries down, kinds across, each with a «همه‌ی …» row and column whose
 * cells add up the services under them. A cell shows its open and unowned services, the faces of
 * the people exactly in it (a gold ring for a lead) and «+n» for those who see it from a wider
 * domain. Amber: unowned services and no lead. Dimmed: a kind with no country in one country.
 */
export function DomainMap({
  data,
  picked,
  onPick,
}: {
  data: ScopesData;
  picked: DomainCell;
  onPick: (cell: DomainCell) => void;
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const kinds: (string | null)[] = [...data.kinds.map((kind) => kind.key), null];
  const countries = mapCountries(data);
  const person = (id: number) => data.people.find((one) => one.id === id)?.name ?? '';
  const countryName = (id: number | null) =>
    id === null
      ? t('scopes.everyCountry')
      : (data.countries.find((one) => one.id === id)?.name ?? '');

  return (
    <Card
      aria-labelledby="scope-map"
      className="flex min-w-0 flex-[999_1_640px] flex-col gap-3 p-4 lg:p-5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="scope-map" className="m-0 flex-1 text-base font-bold">
          {t('scopes.map.title')}
        </h2>
        <span className="flex items-center gap-1.5 text-label text-text-2">
          <span
            aria-hidden="true"
            className="size-3.5 rounded-full bg-surface shadow-[0_0_0_2px_var(--luxe-gold)]"
          />
          {t('scopes.map.leadLegend')}
        </span>
        <span className="flex items-center gap-1.5 text-label text-text-2">
          <span aria-hidden="true" className="size-2 rounded-full bg-warn" />
          {t('scopes.map.unownedLegend')}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1">
          <thead>
            <tr>
              <td />
              {kinds.map((kind) => (
                <th
                  key={kind ?? 'every'}
                  scope="col"
                  className="px-2 text-start text-small font-bold whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className={`size-2.5 rounded-[3px] ${kind === null ? DOT.neutral : DOT[kindTone(kind)]}`}
                    />
                    {kind === null
                      ? t('scopes.everyKind')
                      : data.kinds.find((one) => one.key === kind)?.name}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {countries.map((country) => (
              <tr key={country ?? 'every'}>
                <th scope="row" className="pe-1 text-start text-small font-bold">
                  {countryName(country)}
                </th>
                {kinds.map((kind) => {
                  const cell = { kind, country };
                  const name = domainName(t, data, cell);
                  const on = sameCell(cell, picked);
                  if (!applies(data, cell)) {
                    return (
                      <td key={kind ?? 'every'} className="min-w-[100px] p-0 align-top">
                        <span
                          aria-hidden="true"
                          title={t('scopes.map.notApplicable', { scope: name })}
                          className="flex min-h-[88px] rounded-2xl border border-dashed border-line-2 bg-canvas opacity-60"
                        />
                      </td>
                    );
                  }
                  const { open, unowned } = totals(data, cell);
                  const own = data.scopes.filter((scope) => isExact(scope, cell));
                  const wider = data.scopes.filter((scope) => isWider(scope, cell));
                  const hasLead = [...own, ...wider].some((scope) => scope.leads);
                  const people = new Set([...own, ...wider].map((scope) => scope.staff)).size;
                  return (
                    <td key={kind ?? 'every'} className="min-w-[100px] p-0 align-top">
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={t('scopes.map.cell', {
                          scope: name,
                          open: f.number(open),
                          unowned: f.number(unowned),
                          people: f.number(people),
                        })}
                        onClick={() => onPick(cell)}
                        className={`flex min-h-[88px] w-full flex-col justify-between gap-2 rounded-2xl p-2.5 text-start ${
                          on
                            ? 'bg-tint shadow-[inset_0_0_0_1.5px_var(--primary)]'
                            : own.length === 0
                              ? 'border border-dashed border-line-3 bg-surface hover:bg-canvas'
                              : unowned > 0 && !hasLead
                                ? 'bg-warn-tint shadow-[inset_0_0_0_1px_var(--warn)]'
                                : 'bg-surface shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)]'
                        }`}
                      >
                        <span className="flex w-full items-center justify-between gap-1.5">
                          <span className="text-label text-text-2">
                            {open ? t('scopes.map.open', { n: f.number(open) }) : ''}
                          </span>
                          {unowned > 0 && (
                            <span className="inline-flex items-center gap-1 text-label font-bold text-warn">
                              <span
                                aria-hidden="true"
                                className="size-1.5 rounded-full bg-current"
                              />
                              {f.number(unowned)}
                            </span>
                          )}
                        </span>
                        <span className="flex flex-wrap items-center gap-0.5">
                          {own.slice(0, 3).map((scope) => (
                            <span
                              key={scope.id}
                              className={`rounded-full ${scope.leads ? 'shadow-[0_0_0_2px_var(--luxe-gold)]' : ''}`}
                            >
                              <Avatar name={person(scope.staff)} size="xs" />
                            </span>
                          ))}
                          <span className="ps-1 text-label text-text-2">
                            {wider.length
                              ? t('scopes.map.inherit', { n: f.number(wider.length) })
                              : own.length === 0
                                ? t('scopes.map.empty')
                                : ''}
                          </span>
                        </span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
