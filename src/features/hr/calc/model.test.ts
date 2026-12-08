import { describe, expect, it } from 'vitest';
import type { PayRule } from '../pay/api';
import { workOut } from './model';

type Month = Parameters<typeof workOut>[0];

const rule = (id: number, name: string, effect: 'reward' | 'penalty') =>
  ({ id, name, effect, trial: false, month_amount: null }) as unknown as PayRule & {
    month_amount: number | null;
  };

const month = (over: Partial<Month>): Month =>
  ({
    kpis: [],
    score: null,
    lines: [],
    rules: [],
    slip: null,
    ...over,
  }) as unknown as Month;

describe('workOut', () => {
  it('matches a slip line to its rule by id when two rules share a name', () => {
    const calc = workOut(
      month({
        rules: [rule(1, 'Bonus', 'reward'), rule(2, 'Bonus', 'reward')],
        lines: [
          { kind: 'rule', label: 'Bonus', amount: 200, detail: 'b', trial: false, rule: 2 },
          { kind: 'rule', label: 'Bonus', amount: 100, detail: 'a', trial: false, rule: 1 },
        ],
      }),
    );
    expect(calc.rewards.map((row) => [row.rule?.id, row.amount])).toEqual([
      [1, 100],
      [2, 200],
    ]);
  });

  it('counts the penalty cap’s refund against the penalties, as the staff list does', () => {
    // base 10,000; reward 1,000; penalties 3,000 capped at 2,000 (refund 1,000): gross 9,000
    const calc = workOut(
      month({
        rules: [rule(1, 'High score', 'reward'), rule(2, 'Late', 'penalty')],
        lines: [
          { kind: 'rule', label: 'High score', amount: 1000, detail: '', trial: false, rule: 1 },
          { kind: 'rule', label: 'Late', amount: -3000, detail: '', trial: false, rule: 2 },
          { kind: 'rule', label: 'Cap', amount: 1000, detail: '', trial: false, rule: null },
        ],
        slip: {
          base: 10000,
          kpi_bonus: 0,
          gross: 9000,
          insurance: 0,
          tax: 0,
          after_tax: 0,
          deduction: 0,
          net: 9000,
        } as Month['slip'],
      }),
    );
    expect(calc.totals?.plus).toBe(1000); // Django's rewards_total
    expect(calc.totals?.minus).toBe(2000); // what the penalties took after the cap
    expect(calc.penalties.map((row) => row.amount)).toEqual([-3000, 1000]);
    expect(calc.rewards.map((row) => row.amount)).toEqual([1000]);
  });
});
