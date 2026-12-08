import type { TFunction } from 'i18next';
import type { ContractPerson, ContractService, ContractScope } from '../api';
import { mayOwn } from '../api';

/**
 * A person's load against their capacity, as the board draws it (Main.dc.html): the bar turns
 * amber at 75 % and red at 90 %; «کارشناس پربار» is 90 % or more. Without a capacity there is no
 * share, only the number.
 */
export const BUSY_SHARE = 0.9;
const CAUTION_SHARE = 0.75;

export const loadShare = (person: Pick<ContractPerson, 'services' | 'capacity'>, extra = 0) =>
  person.capacity ? (person.services + extra) / person.capacity : null;

export const loadPct = (person: Pick<ContractPerson, 'services' | 'capacity'>, extra = 0) =>
  Math.min(100, Math.round((loadShare(person, extra) ?? 0) * 100));

/** The bar's colour; «تیم» (Team.dc.html) draws it green, amber at 65 % and red at 85 %. */
interface ToneSteps {
  caution?: number;
  busy?: number;
  /** Below `caution`. */
  calm?: 'primary' | 'good';
}

export function loadTone(
  share: number | null,
  { caution = CAUTION_SHARE, busy = BUSY_SHARE, calm = 'primary' }: ToneSteps = {},
): 'primary' | 'good' | 'caution' | 'danger' {
  if (share === null) return calm;
  return share >= busy ? 'danger' : share >= caution ? 'caution' : calm;
}

/** A team's name («ویزا», «سرچ»), or «بدون تیم». */
export const teamLabel = (t: TFunction<'supervisor'>, team: string | null) =>
  t(`contracts.team.${team ?? 'other'}`, { defaultValue: t('contracts.team.other') });

export const isBusy = (person: ContractPerson) => (loadShare(person) ?? 0) >= BUSY_SHARE;

/** «۱۴ از ۲۴», or the number alone without a capacity. */
export function loadText(
  t: TFunction<'supervisor'>,
  number: (n: number) => string,
  person: Pick<ContractPerson, 'services' | 'capacity'>,
  extra = 0,
) {
  const now = number(person.services + extra);
  return person.capacity
    ? t('contracts.load.of', { n: now, cap: number(person.capacity) })
    : t('contracts.load.noCap', { n: now });
}

/** «پذیرش و مکاتبه · آلمان», «ویزا · همه‌ی کشورها»; their countries while they have no domains. */
export function scopeText(
  t: TFunction<'supervisor'>,
  list: (items: string[]) => string,
  person: Pick<ContractPerson, 'scopes' | 'countries'>,
) {
  if (!person.scopes.length)
    return person.countries.length ? list(person.countries) : t('contracts.scope.none');
  const byCountry = new Map<string, string[]>();
  for (const scope of person.scopes) {
    const country = scope.country ?? t('contracts.scope.everyCountry');
    const kinds = byCountry.get(country) ?? [];
    kinds.push(scope.kind_name ?? t('contracts.scope.everyKind'));
    byCountry.set(country, kinds);
  }
  return [...byCountry.entries()]
    .map(([country, kinds]) => t('contracts.scope.item', { kinds: list(kinds), country }))
    .join('؛ ');
}

export const leads = (scopes: readonly ContractScope[]) => scopes.some((scope) => scope.leads);

/** How many of `services` a person may own, and how many of those would move to them. */
export function fitOf(person: ContractPerson, services: readonly ContractService[]) {
  const can = services.filter((service) => mayOwn(person, service.team));
  return {
    can: can.length,
    moving: can.filter((service) => service.owner?.id !== person.id).length,
  };
}

const DAY_MS = 86_400_000;
/** Whole days since `when` (a wait, an approval). */
export const daysSince = (when: string, now = Date.now()) =>
  Math.max(0, Math.floor((now - new Date(when).getTime()) / DAY_MS));
