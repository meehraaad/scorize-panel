/*
 * The funnel's flow chart as pure geometry (the approved mockup, `Report.dc.html`): bars are stages,
 * ribbons carry who went on, red streams peel down for who dropped. Coordinates are in a
 * 1000 × 290 box laid out right to left (the first stage at the right); a left-to-right page
 * mirrors the drawing and the labels (`placeX`).
 */

export const W = 1000;
export const H = 290;
const MID = 120;
const MAXH = 200;
export const BW = 12;
const MIN_BAR = 5;
const SPLIT_GAP = 12;

const r1 = (value: number) => Math.round(value * 10) / 10;

/** A bar with rounded corners. */
export function rr(x: number, y: number, w: number, h: number, radius: number) {
  const r = Math.min(radius, w / 2, h / 2);
  return (
    `M${r1(x + r)},${r1(y)} H${r1(x + w - r)} Q${r1(x + w)},${r1(y)} ${r1(x + w)},${r1(y + r)} ` +
    `V${r1(y + h - r)} Q${r1(x + w)},${r1(y + h)} ${r1(x + w - r)},${r1(y + h)} H${r1(x + r)} ` +
    `Q${r1(x)},${r1(y + h)} ${r1(x)},${r1(y + h - r)} V${r1(y + r)} Q${r1(x)},${r1(y)} ${r1(x + r)},${r1(y)} Z `
  );
}

/** A band from the edge [t0, b0] at x1 to [t1, b1] at x2. */
export function ribbon(x1: number, t0: number, b0: number, x2: number, t1: number, b1: number) {
  const xm = (x1 + x2) / 2;
  return (
    `M${r1(x1)},${r1(t0)} C${r1(xm)},${r1(t0)} ${r1(xm)},${r1(t1)} ${r1(x2)},${r1(t1)} ` +
    `L${r1(x2)},${r1(b1)} C${r1(xm)},${r1(b1)} ${r1(xm)},${r1(b0)} ${r1(x1)},${r1(b0)} Z `
  );
}

/** Who dropped between a and b at x1, falling to the bottom of the box. */
export function dropPath(x1: number, a: number, b: number) {
  const w = Math.max((b - a) * 0.5, 3);
  const xd = x1 - 34;
  return (
    `M${r1(x1)},${r1(a)} C${r1(x1 - 18)},${r1(a)} ${r1(xd - w)},${r1(a + 30)} ${r1(xd - w)},${H} ` +
    `L${r1(xd)},${H} C${r1(xd)},${r1(b + 24)} ${r1(x1 - 8)},${r1(b)} ${r1(x1)},${r1(b)} Z `
  );
}

/** The centre of column i of n, the first at the right. */
export const colX = (i: number, n: number) => W * (1 - (2 * i + 1) / (2 * n));

/** Where a point of the drawing sits across the box, in percent from the left. */
export const placeX = (x: number, rtl: boolean) => (rtl ? x : W - x) / 10;

export interface Pill {
  x: number;
  y: number;
  /** Of those at the stage before, the share who reached this one (0–1). */
  share: number;
  /** The split funnel: which kind's ribbon it sits on. */
  kind?: 'in_person' | 'online';
}

export interface Drop {
  x: number;
  /** The stage they didn't reach. */
  to: number;
  lost: number;
}

export interface FunnelPaths {
  /** Bars by fill: the stages (`bars`), the contracts (`final`), the split's kinds and its total. */
  bars: string;
  final: string;
  neutral: string;
  series1: string;
  series2: string;
  /** Ribbons: the lead path's, and each kind's. */
  kept: string;
  kept1: string;
  kept2: string;
  drop: string;
}

export interface FunnelLayout {
  paths: FunnelPaths;
  /** The x of each column's centre. */
  columns: number[];
  pills: Pill[];
  drops: Drop[];
  /** The step with the largest drop (index of the stage not reached), null with one stage. */
  worst: { to: number; share: number } | null;
}

const emptyPaths = (): FunnelPaths => ({
  bars: '',
  final: '',
  neutral: '',
  series1: '',
  series2: '',
  kept: '',
  kept1: '',
  kept2: '',
  drop: '',
});

/**
 * Stages one after another (the lead path, or one kind of consultation): each bar's height is its
 * share of the first. `series`: the bars' and ribbons' fill (`bars`/`kept` for the lead path).
 * The last stage is the contracts.
 */
export function linearLayout(values: readonly number[], series: 0 | 1 | 2 = 0): FunnelLayout {
  const paths = emptyPaths();
  const n = values.length;
  const first = values[0] ?? 0;
  const heights = values.map((value) =>
    first > 0 ? Math.max((MAXH * value) / first, MIN_BAR) : MIN_BAR,
  );
  const columns = values.map((_, i) => colX(i, n));
  const pills: Pill[] = [];
  const drops: Drop[] = [];
  let worst: FunnelLayout['worst'] = null;
  const barKey = series === 1 ? 'series1' : series === 2 ? 'series2' : 'bars';
  const keptKey = series === 1 ? 'kept1' : series === 2 ? 'kept2' : 'kept';
  values.forEach((value, i) => {
    const cx = columns[i] ?? 0;
    const h = heights[i] ?? MIN_BAR;
    const top = MID - h / 2;
    const bar = rr(cx - BW / 2, top, BW, h, 5);
    if (i === n - 1) paths.final += bar;
    else paths[barKey] += bar;
    if (i === n - 1) return;
    const next = values[i + 1] ?? 0;
    const nx = columns[i + 1] ?? 0;
    const h1 = heights[i + 1] ?? MIN_BAR;
    const top1 = MID - h1 / 2;
    const x1 = cx - BW / 2;
    const x2 = nx + BW / 2;
    paths[keptKey] += ribbon(x1, top, top + h1, x2, top1, top1 + h1);
    if (h - h1 > 1) paths.drop += dropPath(x1, top + h1, top + h);
    const share = value > 0 ? next / value : 0;
    pills.push({ x: (x1 + x2) / 2, y: MID, share });
    drops.push({
      x: x1 - 34 - Math.max((h - h1) * 0.25, 2),
      to: i + 1,
      lost: Math.max(value - next, 0),
    });
    if (value > 0 && (!worst || 1 - share > worst.share)) worst = { to: i + 1, share: 1 - share };
  });
  return { paths, columns, pills, drops, worst };
}

/**
 * Both kinds of consultation: all of them (a neutral bar) split into in-person and online, each
 * ending in its contracts. Heights are shares of all consultations.
 */
export function splitLayout(
  inPerson: { held: number; won: number },
  online: { held: number; won: number },
): FunnelLayout {
  const paths = emptyPaths();
  const total = inPerson.held + online.held;
  const scale = (value: number) => (total > 0 ? (MAXH * value) / total : 0);
  const [c0, c1, c2] = [colX(0, 3), colX(1, 3), colX(2, 3)];
  const hIn = Math.max(scale(inPerson.held), MIN_BAR);
  const hOn = Math.max(scale(online.held), MIN_BAR);
  const t0 = MID - MAXH / 2;
  const tIn = MID - (hIn + hOn + SPLIT_GAP) / 2;
  const tOn = tIn + hIn + SPLIT_GAP;
  const hInWon = Math.max(scale(inPerson.won), MIN_BAR);
  const hOnWon = Math.max(scale(online.won), MIN_BAR);
  const tInWon = tIn + (hIn - hInWon) / 2;
  const tOnWon = tOn + (hOn - hOnWon) / 2;
  const inShare = total > 0 ? (MAXH * inPerson.held) / total : MAXH / 2;
  paths.neutral = rr(c0 - BW / 2, t0, BW, MAXH, 5);
  paths.series1 = rr(c1 - BW / 2, tIn, BW, hIn, 5) + rr(c2 - BW / 2, tInWon, BW, hInWon, 5);
  paths.series2 = rr(c1 - BW / 2, tOn, BW, hOn, 5) + rr(c2 - BW / 2, tOnWon, BW, hOnWon, 5);
  paths.kept1 =
    ribbon(c0 - BW / 2, t0, t0 + inShare, c1 + BW / 2, tIn, tIn + hIn) +
    ribbon(c1 - BW / 2, tIn, tIn + hInWon, c2 + BW / 2, tInWon, tInWon + hInWon);
  paths.kept2 =
    ribbon(c0 - BW / 2, t0 + inShare, t0 + MAXH, c1 + BW / 2, tOn, tOn + hOn) +
    ribbon(c1 - BW / 2, tOn, tOn + hOnWon, c2 + BW / 2, tOnWon, tOnWon + hOnWon);
  if (hIn - hInWon > 1) paths.drop += dropPath(c1 - BW / 2, tIn + hInWon, tIn + hIn);
  if (hOn - hOnWon > 1) paths.drop += dropPath(c1 - BW / 2, tOn + hOnWon, tOn + hOn);
  const pillX = (c1 - BW / 2 + c2 + BW / 2) / 2;
  return {
    paths,
    columns: [c0, c1, c2],
    pills: [
      {
        x: pillX,
        y: tIn + hIn / 2 - 6,
        share: inPerson.held > 0 ? inPerson.won / inPerson.held : 0,
        kind: 'in_person',
      },
      {
        x: pillX,
        y: tOn + hOn / 2 - 26,
        share: online.held > 0 ? online.won / online.held : 0,
        kind: 'online',
      },
    ],
    drops: [
      {
        x: c1 - BW / 2 - 60,
        to: 2,
        lost: Math.max(inPerson.held - inPerson.won, 0) + Math.max(online.held - online.won, 0),
      },
    ],
    worst: null,
  };
}
