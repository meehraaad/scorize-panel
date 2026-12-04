export interface DayBucket<K extends string> {
  /** The first day of the bucket (a day, or a week of a long range). */
  day: string;
  last: string;
  values: Record<K, number>;
}

/** How many days a column holds: one up to 31 days, else a week, so no bar is thinner than ~4px. */
export const bucketSize = (days: number) => (days > 31 ? 7 : 1);

/** A range's days as columns of `size` days (another range's are cut as this one's, by position). */
export function buckets<K extends string>(
  rows: readonly ({ day: string } & Record<K, number>)[],
  keys: readonly K[],
  size = bucketSize(rows.length),
): DayBucket<K>[] {
  const out: DayBucket<K>[] = [];
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size);
    const first = chunk[0];
    const last = chunk.at(-1);
    if (!first || !last) continue;
    const values = Object.fromEntries(
      keys.map((key) => [key, chunk.reduce((sum, row) => sum + row[key], 0)]),
    ) as Record<K, number>;
    out.push({ day: first.day, last: last.day, values });
  }
  return out;
}
