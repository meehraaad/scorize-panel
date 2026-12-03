import type { MonthValue } from './boardApi';

/** A day in the middle of a Jalali month (`1405-09`), to print its name with the Persian calendar. */
export const middleOf = (value: MonthValue) => {
  const [year = 1400, month = 1] = value.split('-').map(Number);
  // 1 Farvardin is 20 or 21 March; the first six months have 31 days, the rest 30.
  const days = month <= 6 ? (month - 1) * 31 : 186 + (month - 7) * 30;
  return new Date(Date.UTC(year + 621, 2, 21 + days + 14, 12));
};

/** The Jalali month running now in Tehran (`1405-09`). */
export function thisMonth(now = new Date()): MonthValue {
  const parts = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value ?? '1400';
  const month = parts.find((part) => part.type === 'month')?.value ?? '1';
  return `${year.replace(/\D/g, '')}-${month.padStart(2, '0')}`;
}
