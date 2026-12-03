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
  const reserve = Math.floor((profit * reservePercent) / 100);
  const distributable = profit - reserve;
  const partners: Record<string, number> = {};
  for (const [id, percent] of entries)
    partners[id] = Math.floor((distributable * Number(percent)) / 100);
  const leftover = distributable - Object.values(partners).reduce((sum, value) => sum + value, 0);
  return { reserve: reserve + leftover, distributable: distributable - leftover, partners };
}
