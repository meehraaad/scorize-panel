export interface RibbonPart {
  key: string;
  value: number;
  /** A CSS colour (a token: `var(--funnel-gold)`). */
  tone: string;
  /** Drawn as a faint dashed outline (a bucket of the unknown). */
  dashed?: boolean;
}

/** The drawing's own width; the SVG stretches to its column. */
const WIDTH = 220;
/** Between two parts where they leave the total. */
const ROOT_GAP = 3;

/**
 * Ribbons from one total, its column's whole height on the start side, to a list of rows of
 * `rowHeight` with `gap` between them (the list beside it, in the same order): each part leaves the
 * total as thick as its share and narrows into its row. A part of 0 keeps its row but draws
 * nothing. Decorative: the rows beside it carry the numbers.
 */
export function Ribbons({
  parts,
  rowHeight,
  gap,
  rtl,
  inset = 0,
}: {
  parts: readonly RibbonPart[];
  rowHeight: number;
  gap: number;
  rtl: boolean;
  /** Kept clear at the total's top and bottom (its corner radius), so the ribbons meet its flat side. */
  inset?: number;
}) {
  const height = parts.length * rowHeight + Math.max(parts.length - 1, 0) * gap;
  const total = parts.reduce((all, part) => all + Math.max(part.value, 0), 0);
  const drawn = parts.filter((part) => part.value > 0).length;
  const usable = height - 2 * inset - ROOT_GAP * Math.max(drawn - 1, 0);
  // Where each part leaves the total: the parts before it, and a gap after each drawn one.
  const starts: number[] = [];
  parts.reduce((top, part) => {
    starts.push(top);
    return part.value > 0 && total > 0 ? top + (part.value / total) * usable + ROOT_GAP : top;
  }, inset);
  const paths = parts.map((part, index) => {
    if (part.value <= 0 || total <= 0) return null;
    const thick = (part.value / total) * usable;
    const from = starts[index] ?? 0;
    const middle = index * (rowHeight + gap) + rowHeight / 2;
    const end = Math.max(6, Math.min(rowHeight * 0.7, thick * 0.45));
    const [a, b] = [middle - end / 2, middle + end / 2];
    const near = WIDTH * 0.45;
    const far = WIDTH * 0.55;
    // From the total (x = WIDTH) to the row (x = 0); mirrored below for left-to-right pages.
    const d =
      `M${String(WIDTH)},${from.toFixed(1)} C${String(near)},${from.toFixed(1)} ${String(far)},${a.toFixed(1)} 0,${a.toFixed(1)} ` +
      `L0,${b.toFixed(1)} C${String(far)},${b.toFixed(1)} ${String(near)},${(from + thick).toFixed(1)} ${String(WIDTH)},${(from + thick).toFixed(1)} Z`;
    return (
      <path
        key={part.key}
        d={d}
        fill={part.tone}
        fillOpacity={part.dashed ? 0.08 : 0.34}
        stroke={part.dashed ? part.tone : 'none'}
        strokeOpacity={0.7}
        strokeWidth={1.2}
        strokeDasharray={part.dashed ? '4 3' : undefined}
        vectorEffect="non-scaling-stroke"
      />
    );
  });
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${String(WIDTH)} ${String(height)}`}
      preserveAspectRatio="none"
      className="block h-full w-full"
      style={rtl ? undefined : { transform: 'scaleX(-1)' }}
    >
      {paths}
    </svg>
  );
}
