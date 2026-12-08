import type { TFunction } from 'i18next';
import type { Scope, ScopesData } from '../api';

/** A domain: a kind (null: every kind) in a country (null: every country), as a scope is. */
export interface DomainCell {
  kind: string | null;
  country: number | null;
}

export const sameCell = (a: DomainCell, b: DomainCell) =>
  a.kind === b.kind && a.country === b.country;

export const cellOf = (scope: Scope): DomainCell => ({
  kind: scope.kind?.key ?? null,
  country: scope.country?.id ?? null,
});

/** The scope is exactly this domain. */
export const isExact = (scope: Scope, cell: DomainCell) => sameCell(cellOf(scope), cell);

/** The scope is wider and takes this domain in (every kind, or every country). */
export const isWider = (scope: Scope, cell: DomainCell) =>
  !isExact(scope, cell) &&
  (scope.kind === null || scope.kind.key === cell.kind) &&
  (scope.country === null || scope.country.id === cell.country);

/**
 * Whether the domain has services at all: a kind that isn't per country has one service per case,
 * so only its «همه‌ی کشورها» cell means anything.
 */
export function applies(data: ScopesData, cell: DomainCell): boolean {
  if (cell.kind === null || cell.country === null) return true;
  return data.kinds.find((kind) => kind.key === cell.kind)?.needs_country ?? true;
}

/** The domain's open and unowned services, summed from Django's per kind × country numbers. */
export function totals(data: ScopesData, cell: DomainCell) {
  let open = 0;
  let unowned = 0;
  for (const domain of data.domains ?? []) {
    if (cell.kind !== null && domain.kind !== cell.kind) continue;
    if (cell.country !== null && domain.country !== cell.country) continue;
    open += domain.open;
    unowned += domain.unowned;
  }
  return { open, unowned };
}

/** «ویزا · آلمان», «همه‌ی خدمت‌ها · کانادا», «همه‌ی خدمت‌ها در همه‌ی کشورها». */
export function domainName(t: TFunction<'supervisor'>, data: ScopesData, cell: DomainCell) {
  if (cell.kind === null && cell.country === null) return t('scopes.everything');
  const kind =
    cell.kind === null
      ? t('scopes.everyKind')
      : (data.kinds.find((one) => one.key === cell.kind)?.name ?? cell.kind);
  const country =
    cell.country === null
      ? t('scopes.everyCountry')
      : (data.countries.find((one) => one.id === cell.country)?.name ?? '');
  return `${kind} · ${country}`;
}

/** The map's countries: those with services or scopes (so it stays readable), then «همه‌ی کشورها». */
export function mapCountries(data: ScopesData): (number | null)[] {
  const used = new Set<number>([
    ...(data.domains ?? []).flatMap((domain) => (domain.country === null ? [] : [domain.country])),
    ...data.scopes.flatMap((scope) => (scope.country ? [scope.country.id] : [])),
  ]);
  return [...data.countries.filter((country) => used.has(country.id)).map((one) => one.id), null];
}
