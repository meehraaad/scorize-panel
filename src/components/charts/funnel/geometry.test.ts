import { describe, expect, it } from 'vitest';
import { H, W, branchLayout, branchingLayout, colX, linearLayout, placeX } from './geometry';

describe('funnel geometry', () => {
  it('places columns right to left and mirrors them for a left-to-right page', () => {
    expect([0, 1, 2, 3].map((i) => colX(i, 4))).toEqual([875, 625, 375, 125]);
    expect(placeX(875, true)).toBe(87.5);
    expect(placeX(875, false)).toBe(12.5);
  });

  it('lays out the lead path: rates, drops and the worst step', () => {
    const layout = linearLayout([1248, 1036, 384, 61]);
    expect(layout.columns).toHaveLength(4);
    expect(layout.pills.map((pill) => Math.round(pill.share * 100))).toEqual([83, 37, 16]);
    expect(layout.drops.map((drop) => drop.lost)).toEqual([212, 652, 323]);
    // The steepest fall: from the consultations to the contracts (84% didn't sign).
    expect(layout.worst?.to).toBe(3);
    expect(layout.paths.final).not.toBe('');
    expect(layout.paths.kept.match(/M/g)).toHaveLength(3);
    // Every drop stays inside the box.
    for (const drop of layout.drops) expect(drop.x).toBeGreaterThan(0);
    expect(layout.paths.drop).toContain(`,${String(H)} `);
  });

  it('never divides by zero', () => {
    const layout = linearLayout([0, 0, 0, 0]);
    expect(layout.pills.every((pill) => pill.share === 0)).toBe(true);
    expect(layout.worst).toBeNull();
    expect(layout.paths.bars).not.toContain('NaN');
    const split = branchLayout([
      { value: 0, end: 0 },
      { value: 0, end: 0 },
    ]);
    expect(JSON.stringify(split)).not.toContain('NaN');
    expect(JSON.stringify(branchLayout([]))).not.toContain('NaN');
  });

  it('splits a total into two branches', () => {
    const layout = branchLayout(
      [
        { value: 92, end: 27 },
        { value: 144, end: 19 },
      ],
      { pillOffset: (branch) => (branch === 0 ? -6 : -26) },
    );
    expect(layout.columns).toEqual([colX(0, 3), colX(1, 3), colX(2, 3)]);
    expect(layout.pills.map((pill) => [pill.branch, Math.round(pill.share * 100)])).toEqual([
      [0, 29],
      [1, 13],
    ]);
    expect(layout.drops[0]?.lost).toBe(65 + 125);
    expect(layout.paths.neutral).not.toBe('');
    expect(layout.columns.every((x) => x > 0 && x < W)).toBe(true);
  });

  it('splits a total into any number of branches, stacked in order', () => {
    const branches = [
      { value: 40, end: 10 },
      { value: 30, end: 3 },
      { value: 20, end: 8 },
      { value: 6, end: 0 },
      { value: 4, end: 1 },
    ];
    const layout = branchLayout(branches);
    expect(layout.paths.series).toHaveLength(5);
    expect(layout.paths.keptSeries).toHaveLength(5);
    // Each branch: its bar and its end's bar; two ribbons.
    for (const bars of layout.paths.series) expect(bars.match(/M/g)).toHaveLength(2);
    for (const kept of layout.paths.keptSeries) expect(kept.match(/M/g)).toHaveLength(2);
    expect(layout.pills.map((pill) => pill.branch)).toEqual([0, 1, 2, 3, 4]);
    // Top to bottom in branch order.
    const ys = layout.pills.map((pill) => pill.y);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    expect(layout.drops[0]?.lost).toBe(30 + 27 + 12 + 6 + 3);
    expect(layout.pills[3]?.share).toBe(0);
  });

  it('draws a one-series funnel in that series', () => {
    const layout = linearLayout([10, 4], 1);
    expect(layout.paths.bars).toBe('');
    expect(layout.paths.kept).toBe('');
    expect(layout.paths.series[1]).not.toBe('');
    expect(layout.paths.keptSeries[1]).not.toBe('');
  });

  it('branches the last step and merges the branches into one end (R2Branches)', () => {
    const branches = [
      { value: 384, end: 31 },
      { value: 96, end: 9 },
      { value: 318, end: 7 },
      { value: 14, end: 14 },
      { value: 224, end: 0 },
    ];
    const layout = branchingLayout([1248, 1036], branches);
    // The steps, the branches' column, the end far left.
    expect(layout.columns).toEqual([935, 735, 500, 70]);
    expect(layout.pills.map((pill) => Math.round(pill.share * 100))).toEqual([83]);
    expect(layout.drops.map((drop) => drop.lost)).toEqual([212]);
    expect(layout.paths.series.every((bar) => bar.startsWith('M'))).toBe(true);
    // A branch with nobody at the end has no ribbon into it.
    expect(layout.paths.endSeries.map((ribbon) => ribbon !== '')).toEqual([
      true,
      true,
      true,
      true,
      false,
    ]);
    // Labels never closer than their height, centred on the drawing as a group.
    const gaps = layout.labelY.slice(1).map((y, i) => y - (layout.labelY[i] ?? 0));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(60);
    expect(((layout.labelY[0] ?? 0) + (layout.labelY[4] ?? 0)) / 2).toBeCloseTo(120);
    expect(layout.labelX).toBeLessThan(500);
  });

  it('draws an empty branching funnel without dividing by zero', () => {
    const layout = branchingLayout(
      [0, 0],
      [
        { value: 0, end: 0 },
        { value: 0, end: 0 },
      ],
    );
    expect(
      `${layout.paths.bars}${layout.paths.series.join('')}${layout.paths.final}`,
    ).not.toContain('NaN');
    expect(layout.paths.endSeries).toEqual(['', '']);
  });
});
