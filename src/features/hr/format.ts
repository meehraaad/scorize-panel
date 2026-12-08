import type { ChipTone } from '@/components/ui/Chip';
import { toLatinDigits } from '@/lib/text';
import type { ContractKind, HrEventKind, StaffState } from './api';

export const STATE_TONE: Record<StaffState, ChipTone> = {
  active: 'good',
  trial: 'info',
  joining: 'primary',
  leaving: 'warn',
  inactive: 'neutral',
};

export const CONTRACT_TONE: Record<ContractKind, ChipTone> = {
  trial: 'info',
  fixed: 'primary',
  permanent: 'good',
  project: 'neutral',
};

/** HR's days on the calendar, each in its own colour. */
export const EVENT_COLOR: Record<HrEventKind, string> = {
  entry: 'var(--cal-2)',
  exit: 'var(--cal-6)',
  trial_end: 'var(--cal-1)',
  contract_end: 'var(--cal-4)',
  birthday: 'var(--cal-3)',
};

export { parseAmount } from '@/lib/text';

export { fieldErrors } from '@/lib/api/fieldErrors';

/**
 * A file still named by its phone: HR made it with the mobile only and the hire's form (which
 * brings their names) isn't approved yet.
 */
export const isPhoneName = (name: string) => /^09\d{9}$/.test(toLatinDigits(name.trim()));

/** The hire still has their form to fill (sent, or back for a fix): the file waits for it. */
/** Words before a name that are not the name («دکتر سارا احمدی» is Sara). */
const TITLES = new Set([
  'دکتر',
  'دكتر',
  'مهندس',
  'آقای',
  'آقا',
  'خانم',
  'سرکار',
  'جناب',
  'استاد',
  'dr',
  'dr.',
  'mr',
  'mr.',
  'mrs',
  'mrs.',
  'ms',
  'ms.',
  'eng.',
]);

/** The name a page calls someone by: the first word that isn't a title; a file still named by its
 *  phone number keeps it whole. */
export function firstName(name: string): string {
  const clean = name.trim();
  if (!clean || isPhoneName(clean)) return clean;
  const words = clean.split(/\s+/);
  return words.find((word) => !TITLES.has(word.toLowerCase())) ?? clean;
}

export const waitsForForm = (name: string, form: { status: string } | null | undefined) =>
  isPhoneName(name) || form?.status === 'draft' || form?.status === 'returned';

/** Today's local `YYYY-MM-DD`. */
export function todayValue() {
  const now = new Date();
  return `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Whole days from today to a `YYYY-MM-DD` (negative: past). */
export function daysUntil(day: string) {
  const [year, month, date] = day.split('-').map(Number);
  const target = new Date(year ?? 0, (month ?? 1) - 1, date ?? 1);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

/** A `YYYY-MM-DD` as a local date (not UTC midnight, which is the day before west of Greenwich). */
export function dayOf(value: string) {
  const [year, month, date] = value.split('-').map(Number);
  return new Date(year ?? 0, (month ?? 1) - 1, date ?? 1);
}

/** Whole months from one `YYYY-MM-DD` to another (or today). */
export function monthsBetween(from: string, to: string | null) {
  const start = dayOf(from);
  const end = to ? dayOf(to) : new Date();
  const months = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth();
  return Math.max(end.getDate() < start.getDate() ? months - 1 : months, 0);
}

/** Days to the next birthday (0: today), from a `YYYY-MM-DD` birth date. */
export function daysToBirthday(birth: string) {
  const [, month, date] = birth.split('-').map(Number);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(now.getFullYear(), (month ?? 1) - 1, date ?? 1);
  if (next < today) next = new Date(now.getFullYear() + 1, (month ?? 1) - 1, date ?? 1);
  return Math.round((next.getTime() - today.getTime()) / 86_400_000);
}

/** An IBAN as the file shows it (owner decision 2): the country and its last four digits only. */
export function maskIban(iban: string) {
  const plain = iban.replace(/\s+/g, '').toUpperCase();
  if (!plain) return '';
  const last = plain.slice(-4);
  return `${plain.startsWith('IR') ? 'IR' : ''}•• •••• •••• ${last}`;
}
