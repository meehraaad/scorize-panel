/*
 * The funnel's flow chart as pure geometry (the sales report's approved mockup, `Report.dc.html`): bars are stages,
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
  /** A branching funnel: the branch whose ribbon it sits on. */
  branch?: number;
}

export interface Drop {
  x: number;
  /** The stage they didn't reach. */
  to: number;
  lost: number;
}

export interface FunnelPaths {
  /** Bars by fill: the stages (`bars`), the end (`final`), a branching funnel's total (`neutral`). */
  bars: string;
  final: string;
  neutral: string;
  /** Each series' bars: a branch's, or a one-series funnel's (`linearLayout(values, i)`). */
  series: string[];
  /** Ribbons: the stages' (`kept`) and each series'. */
  kept: string;
  keptSeries: string[];
  /** A branching funnel's ribbons from each branch to the one end, by series (`branchingLayout`). */
  endSeries: string[];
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

const emptyPaths = (series: number): FunnelPaths => ({
  bars: '',
  final: '',
  neutral: '',
  series: Array.from({ length: series }, () => ''),
  kept: '',
  keptSeries: Array.from({ length: series }, () => ''),
  endSeries: Array.from({ length: series }, () => ''),
  drop: '',
});

/**
 * Stages one after another: each bar's height is its share of the first. `series`: draw the bars
 * and ribbons in that series' fill instead of the stages' (`bars`/`kept`). The last stage is the end.
 */
export function linearLayout(values: readonly number[], series?: number): FunnelLayout {
  const paths = emptyPaths(series === undefined ? 0 : series + 1);
  const n = values.length;
  const first = values[0] ?? 0;
  const heights = values.map((value) =>
    first > 0 ? Math.max((MAXH * value) / first, MIN_BAR) : MIN_BAR,
  );
  const columns = values.map((_, i) => colX(i, n));
  const pills: Pill[] = [];
  const drops: Drop[] = [];
  let worst: FunnelLayout['worst'] = null;
  const addBar = (path: string) => {
    if (series === undefined) paths.bars += path;
    else paths.series[series] = (paths.series[series] ?? '') + path;
  };
  const addKept = (path: string) => {
    if (series === undefined) paths.kept += path;
    else paths.keptSeries[series] = (paths.keptSeries[series] ?? '') + path;
  };
  values.forEach((value, i) => {
    const cx = columns[i] ?? 0;
    const h = heights[i] ?? MIN_BAR;
    const top = MID - h / 2;
    const bar = rr(cx - BW / 2, top, BW, h, 5);
    if (i === n - 1) paths.final += bar;
    else addBar(bar);
    if (i === n - 1) return;
    const next = values[i + 1] ?? 0;
    const nx = columns[i + 1] ?? 0;
    const h1 = heights[i + 1] ?? MIN_BAR;
    const top1 = MID - h1 / 2;
    const x1 = cx - BW / 2;
    const x2 = nx + BW / 2;
    addKept(ribbon(x1, top, top + h1, x2, top1, top1 + h1));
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
 * A total (a neutral bar) that splits into branches, each ending in its own end bar: three
 * columns. Heights are shares of the total; each branch's ribbons and bars are its series.
 * `pillOffset`: moves a branch's rate pill up or down (px), so neighbouring pills never meet.
 */
export function branchLayout(
  branches: readonly { value: number; end: number }[],
  { pillOffset }: { pillOffset?: ((branch: number) => number) | undefined } = {},
): FunnelLayout {
  const n = branches.length;
  const paths = emptyPaths(n);
  const total = branches.reduce((sum, branch) => sum + branch.value, 0);
  const scale = (value: number) => (total > 0 ? (MAXH * value) / total : 0);
  const [c0, c1, c2] = [colX(0, 3), colX(1, 3), colX(2, 3)];
  const heights = branches.map((branch) => Math.max(scale(branch.value), MIN_BAR));
  const ends = branches.map((branch) => Math.max(scale(branch.end), MIN_BAR));
  const t0 = MID - MAXH / 2;
  const stack = heights.reduce((sum, h) => sum + h, 0) + SPLIT_GAP * Math.max(n - 1, 0);
  paths.neutral = rr(c0 - BW / 2, t0, BW, MAXH, 5);
  const pillX = (c1 - BW / 2 + c2 + BW / 2) / 2;
  const pills: Pill[] = [];
  let top = MID - stack / 2;
  let slice = t0;
  branches.forEach((branch, i) => {
    const h = heights[i] ?? MIN_BAR;
    const hEnd = ends[i] ?? MIN_BAR;
    const tEnd = top + (h - hEnd) / 2;
    const share = total > 0 ? (MAXH * branch.value) / total : MAXH / n;
    paths.series[i] = rr(c1 - BW / 2, top, BW, h, 5) + rr(c2 - BW / 2, tEnd, BW, hEnd, 5);
    paths.keptSeries[i] =
      ribbon(c0 - BW / 2, slice, slice + share, c1 + BW / 2, top, top + h) +
      ribbon(c1 - BW / 2, top, top + hEnd, c2 + BW / 2, tEnd, tEnd + hEnd);
    pills.push({
      x: pillX,
      y: top + h / 2 + (pillOffset?.(i) ?? 0),
      share: branch.value > 0 ? branch.end / branch.value : 0,
      branch: i,
    });
    top += h + SPLIT_GAP;
    slice += share;
  });
  // Drops after the bars, in branch order, as they are drawn.
  top = MID - stack / 2;
  branches.forEach((_, i) => {
    const h = heights[i] ?? MIN_BAR;
    const hEnd = ends[i] ?? MIN_BAR;
    if (h - hEnd > 1) paths.drop += dropPath(c1 - BW / 2, top + hEnd, top + h);
    top += h + SPLIT_GAP;
  });
  return {
    paths,
    columns: [c0, c1, c2],
    pills,
    drops: [
      {
        x: c1 - BW / 2 - 60,
        to: 2,
        lost: branches.reduce((sum, branch) => sum + Math.max(branch.value - branch.end, 0), 0),
      },
    ],
    worst: null,
  };
}

/** Where a branching funnel draws its branches and where their labels sit. */
export interface BranchingLayout extends FunnelLayout {
  /** Each branch's label: its vertical centre (px in the box), pushed apart so no two meet. */
  labelY: number[];
  /** The labels' edge nearest the branches (x in the box); they extend towards the end. */
  labelX: number;
}

const BRANCH_GAP = 8;
/** A branch label's height (px): neighbours are kept at least this far apart. */
const LABEL_H = 60;
/** The steps before the branches, right to left from here, this far apart. */
const STEP_X = 935;
const STEP_GAP = 200;
/** The branches' column, and the end's far to the left so the labels fit between them. */
const BRANCH_X = 500;
const END_X = 70;

/**
 * Steps one after another (`steps`, the first is the whole), the last of them splitting into
 * branches that flow on into one end bar (board R2Branches): the lead funnel after its first
 * answered call. Heights are shares of the first step; a branch's ribbon into the end is as wide
 * as those of it who reached the end. The steps' rates are pills, their drops red streams; a
 * branch's rate and drop are its label's (`labelY`, `labelX`).
 */
export function branchingLayout(
  steps: readonly number[],
  branches: readonly { value: number; end: number }[],
): BranchingLayout {
  const n = branches.length;
  const paths = emptyPaths(n);
  const first = steps[0] ?? 0;
  const scale = (value: number) => (first > 0 ? (MAXH * value) / first : 0);
  const stepX = steps.map((_, i) => STEP_X - STEP_GAP * i);
  const heights = steps.map((value) => Math.max(scale(value), MIN_BAR));
  const pills: Pill[] = [];
  const drops: Drop[] = [];
  steps.forEach((value, i) => {
    const cx = stepX[i] ?? 0;
    const h = heights[i] ?? MIN_BAR;
    const top = MID - h / 2;
    paths.bars += rr(cx - BW / 2, top, BW, h, 5);
    if (i === steps.length - 1) return;
    const next = steps[i + 1] ?? 0;
    const h1 = heights[i + 1] ?? MIN_BAR;
    const top1 = MID - h1 / 2;
    const x1 = cx - BW / 2;
    const x2 = (stepX[i + 1] ?? 0) + BW / 2;
    paths.kept += ribbon(x1, top, top + h1, x2, top1, top1 + h1);
    if (h - h1 > 1) paths.drop += dropPath(x1, top + h1, top + h);
    pills.push({ x: (x1 + x2) / 2, y: MID, share: value > 0 ? next / value : 0 });
    drops.push({
      x: x1 - 34 - Math.max((h - h1) * 0.25, 2),
      to: i + 1,
      lost: Math.max(value - next, 0),
    });
  });

  const lastX = (stepX[steps.length - 1] ?? 0) - BW / 2;
  const lastH = heights[steps.length - 1] ?? MIN_BAR;
  const branchH = branches.map((branch) => Math.max(scale(branch.value), MIN_BAR));
  const stack = branchH.reduce((sum, h) => sum + h, 0) + BRANCH_GAP * Math.max(n - 1, 0);
  const won = branches.reduce((sum, branch) => sum + branch.end, 0);
  const endH = Math.max(scale(won), MIN_BAR);
  const endTop = MID - endH / 2;
  const centres: number[] = [];
  let top = MID - stack / 2;
  let into = MID - lastH / 2;
  let out = endTop;
  branches.forEach((branch, i) => {
    const h = branchH[i] ?? MIN_BAR;
    const width = scale(branch.value);
    paths.series[i] = rr(BRANCH_X - BW / 2, top, BW, h, 4);
    paths.keptSeries[i] = ribbon(lastX, into, into + width, BRANCH_X + BW / 2, top, top + h);
    into += width;
    if (branch.end > 0 && won > 0) {
      const share = (endH * branch.end) / won;
      paths.endSeries[i] = ribbon(
        BRANCH_X - BW / 2,
        top,
        top + Math.max(scale(branch.end), 1.5),
        END_X + BW / 2,
        out,
        out + share,
      );
      out += share;
    }
    centres.push(top + h / 2);
    top += h + BRANCH_GAP;
  });
  paths.final = rr(END_X - BW / 2, endTop, BW, endH, 4);

  // Labels centred on their bars, pushed down where they'd meet, then centred again as a group.
  const labelY = centres.slice();
  for (let i = 1; i < labelY.length; i++) {
    const above = labelY[i - 1] ?? 0;
    if ((labelY[i] ?? 0) - above < LABEL_H) labelY[i] = above + LABEL_H;
  }
  const shift = ((labelY[0] ?? MID) + (labelY[labelY.length - 1] ?? MID)) / 2 - MID;
  return {
    paths,
    columns: [...stepX, BRANCH_X, END_X],
    pills,
    drops,
    worst: null,
    labelY: labelY.map((y) => y - shift),
    labelX: BRANCH_X - BW / 2 - 44,
  };
}
