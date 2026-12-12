import { toLatinNumber } from '@/lib/text';

export function parseReserve(input: string) {
  const value = toLatinNumber(input.trim());
  return /^\d+(?:\.\d{1,2})?$/.test(value) && Number(value) <= 100 ? Number(value) : null;
}

/** Django stores percentages with two decimal places. Floor only after exact integer multiplication. */
export function wholeShare(amount: number, percent: number) {
  const basisPoints = BigInt(Math.round(percent * 100));
  return Number((BigInt(amount) * basisPoints) / 10_000n);
}

/** The board's split: the reserve first, then each share of what is left, in whole units; what
 * rounding leaves goes to the reserve (the same as lang `closing.split`). */
export function splitProfit(
  profit: number,
  reservePercent: number,
  shares: Record<string, string>,
) {
  const entries = Object.entries(shares);
  if (profit <= 0 || entries.length === 0)
    return {
      reserve: Math.max(profit, 0),
      distributable: 0,
      partners: {} as Record<string, number>,
    };
  const reserve = wholeShare(profit, reservePercent);
  const distributable = profit - reserve;
  const partners: Record<string, number> = {};
  for (const [id, percent] of entries) partners[id] = wholeShare(distributable, Number(percent));
  const leftover = distributable - Object.values(partners).reduce((sum, value) => sum + value, 0);
  return { reserve: reserve + leftover, distributable: distributable - leftover, partners };
}
