import type { Instalment } from './api';

/** The first instalment of a suggested schedule is this share of the total. */
const FIRST_SHARE = 0.4;

/**
 * How finely amounts are rounded in a contract's money: toman to 100,000 for the suggested
 * prepayment and 1,000 for a split part; a foreign currency (euro, dollar…) to 10 and 1.
 */
export const roundingOf = (currency = 'IRT') =>
  currency === 'IRT' ? { first: 100_000, part: 1000 } : { first: 10, part: 1 };

/** The ISO date (yyyy-mm-dd) `months` after `start`. */
function monthsAfter(start: string, months: number) {
  const from = new Date(start);
  const date = new Date(from.getFullYear(), from.getMonth() + months, from.getDate());
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * A starting point the seller changes to what the customer agrees in the session (S47): the
 * prepayment at signing, then one a month after the start date.
 */
export function suggestedSchedule(
  total: number,
  count: number,
  start: string,
  currency = 'IRT',
): Instalment[] {
  if (count <= 1) return [{ amount: total, when: 'signing', date: null }];
  const step = roundingOf(currency);
  const first = Math.round((total * FIRST_SHARE) / step.first) * step.first;
  const rest = splitEvenly(total - first, count - 1, step.part);
  return [
    { amount: first, when: 'signing', date: null },
    ...rest.map((amount, index) => ({
      amount,
      when: 'date' as const,
      date: monthsAfter(start, index + 1),
    })),
  ];
}

/** `total` in `count` parts rounded down to `step`; the last takes what rounding leaves. */
function splitEvenly(total: number, count: number, step: number) {
  const part = Math.floor(total / count / step) * step;
  return Array.from({ length: count }, (_, index) =>
    index === count - 1 ? total - part * (count - 1) : part,
  );
}

/**
 * The rows the seller typed (`fixed`) stay; what is left of `total` is spread evenly over the
 * others, rounded in the contract's money, the last of them taking the rounding's remainder. Each
 * row keeps its due date or step. Nothing moves while the rows already add up, and nothing is
 * spread when every row is typed (`scheduleProblem` names it) or the typed ones pass the total
 * (the others get 0).
 */
export function rebalance(schedule: Instalment[], total: number, currency = 'IRT'): Instalment[] {
  if (scheduleTotal(schedule) === total) return schedule;
  const open = schedule.flatMap((row, index) => (row.fixed ? [] : [index]));
  if (open.length === 0) return schedule;
  const typed = schedule.reduce((sum, row) => sum + (row.fixed ? row.amount : 0), 0);
  const parts = splitEvenly(Math.max(total - typed, 0), open.length, roundingOf(currency).part);
  return schedule.map((row, index) =>
    row.fixed ? row : { ...row, amount: parts[open.indexOf(index)] ?? 0 },
  );
}

/**
 * Why the typed amounts can't make the price: they pass it (`over`), or every row is typed and
 * they don't add up (`mismatch`). Null when the schedule can be completed.
 */
export function scheduleProblem(
  schedule: Instalment[],
  total: number,
): { kind: 'over' | 'mismatch'; gap: number } | null {
  const typed = schedule.reduce((sum, row) => sum + (row.fixed ? row.amount : 0), 0);
  if (typed > total) return { kind: 'over', gap: typed - total };
  const sum = scheduleTotal(schedule);
  if (schedule.length > 0 && schedule.every((row) => row.fixed) && sum !== total)
    return { kind: 'mismatch', gap: total - sum };
  return null;
}

export function scheduleTotal(schedule: Instalment[]) {
  return schedule.reduce((sum, row) => sum + row.amount, 0);
}

/** Every row has an amount, and a dated row has its date. */
export const scheduleComplete = (schedule: Instalment[]) =>
  schedule.length > 0 &&
  schedule.every((row) => row.amount > 0 && (row.when !== 'date' || Boolean(row.date)));
