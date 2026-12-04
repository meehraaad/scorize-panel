import { ChartTip, type Tip } from './ChartTip';

/** The panel has no chart library: charts are drawn by hand in CSS and SVG. */
/** Stacked columns (one per day, say): `bottom` under `top`, with two hairlines and an axis. */
export function StackedColumns({
  label,
  columns,
  height = 150,
}: {
  label: string;
  columns: { key: string; tip: Tip; bottom: number; top: number }[];
  height?: number;
}) {
  const largest = Math.max(1, ...columns.map((column) => column.bottom + column.top));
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
          className="flex h-full min-w-0 flex-1 flex-col justify-end gap-0.5 hover:bg-hair/60"
        >
          <div className="rounded-t-sm bg-series-2" style={{ height: column.top * unit }} />
          <div className="bg-series-1" style={{ height: column.bottom * unit }} />
        </ChartTip>
      ))}
    </div>
  );
}
