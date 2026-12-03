import { describe, expect, it } from 'vitest';
import { H, W, colX, linearLayout, placeX, splitLayout } from './funnelGeometry';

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
    const split = splitLayout({ held: 0, won: 0 }, { held: 0, won: 0 });
    expect(JSON.stringify(split)).not.toContain('NaN');
  });

  it('splits consultations into the two kinds', () => {
    const layout = splitLayout({ held: 92, won: 27 }, { held: 144, won: 19 });
    expect(layout.columns).toEqual([colX(0, 3), colX(1, 3), colX(2, 3)]);
    expect(layout.pills.map((pill) => [pill.kind, Math.round(pill.share * 100)])).toEqual([
      ['in_person', 29],
      ['online', 13],
    ]);
    expect(layout.drops[0]?.lost).toBe(65 + 125);
    expect(layout.paths.neutral).not.toBe('');
    expect(layout.columns.every((x) => x > 0 && x < W)).toBe(true);
  });
});
