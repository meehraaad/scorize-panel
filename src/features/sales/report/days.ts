export interface DayBucket<K extends string> {
  /** The first day of the bucket (a day, or a week of a long range). */
  day: string;
  last: string;
  values: Record<K, number>;
}

/** A range's days as columns: one per day up to 31 days, else one per week, so no bar is thinner than ~4px. */
export function buckets<K extends string>(
  rows: readonly ({ day: string } & Record<K, number>)[],
  keys: readonly K[],
): DayBucket<K>[] {
  const size = rows.length > 31 ? 7 : 1;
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
