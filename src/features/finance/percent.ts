import { toLatinNumber } from '@/lib/text';

/** Parse a percentage from 0 to 100 as an integer number of hundredths. */
export function parsePercent(input: string): number | null {
  const value = toLatinNumber(input.trim());
  const parts = /^(\d*)(?:\.(\d{1,2}))?$/.exec(value);
  if (!value || !parts) return null;
  const hundredths = Number(parts[1]) * 100 + Number((parts[2] ?? '').padEnd(2, '0'));
  return hundredths <= 10_000 ? hundredths : null;
}
