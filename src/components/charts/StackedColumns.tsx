import { ChartTip, type Tip } from './ChartTip';
import { Ghost } from './Ghost';

/** A column's own bar when a ghost stands behind it: narrower, so both read. */
const NARROW = { width: '58%' } as const;

/** The panel has no chart library: charts are drawn by hand in CSS and SVG. */
/**
 * Stacked columns (one per day, say): `bottom` under `top`, with two hairlines and an axis. A
 * column's `ghost` (another period's total for the same position) is a faint wider column behind it.
 */
export function StackedColumns({
  label,
  columns,
  height = 150,
}: {
  label: string;
  columns: { key: string; tip: Tip; bottom: number; top: number; ghost?: number | undefined }[];
  height?: number;
}) {
  const largest = Math.max(
    1,
    ...columns.map((column) => Math.max(column.bottom + column.top, column.ghost ?? 0)),
  );
  const ghosts = columns.some((column) => column.ghost !== undefined);
  const unit = (height - 10) / largest;
  return (
    <div
      role="img"
      aria-label={label}
      className="relative flex items-end gap-0.5 border-b border-line-2 sm:gap-1.5"
      style={{ height }}
    >
      {/* Two hairlines: the top and the middle. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 border-t border-hair"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-hair"
      />
      {columns.map((column) => (
        <ChartTip
          key={column.key}
          tip={column.tip}
          focusable={false}
          className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-0.5 hover:bg-hair/60"
        >
          {column.ghost !== undefined && <Ghost height={column.ghost * unit} />}
          <div
            className="relative w-full rounded-t-sm bg-series-2"
            style={{ height: column.top * unit, ...(ghosts ? NARROW : undefined) }}
          />
          <div
            className="relative w-full bg-series-1"
            style={{ height: column.bottom * unit, ...(ghosts ? NARROW : undefined) }}
          />
        </ChartTip>
      ))}
    </div>
  );
}
