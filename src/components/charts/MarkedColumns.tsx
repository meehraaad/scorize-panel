import { ChartTip, type Tip } from './ChartTip';
import { Ghost } from './Ghost';

/** A column's own bar when a ghost stands behind it: narrower, so both read. */
const NARROW = { width: '58%' } as const;

/**
 * Columns with an optional marker under each, on the axis: a small red count (a day's contracts
 * and, under it, how many were cancelled that day). Bar and marker explain the same column. A
 * column's `ghost` (another period's value at the same position) is a faint wider column behind it.
 */
export function MarkedColumns({
  label,
  columns,
}: {
  label: string;
  columns: {
    key: string;
    tip: Tip;
    value: number;
    /** The marker's text; none when empty. */
    marker?: string | undefined;
    ghost?: number | undefined;
  }[];
}) {
  const largest = Math.max(
    1,
    ...columns.map((column) => Math.max(column.value, column.ghost ?? 0)),
  );
  const ghosts = columns.some((column) => column.ghost !== undefined);
  return (
    <div role="img" aria-label={label} className="flex flex-col gap-1.5">
      <div className="flex h-[120px] items-end gap-0.5 border-b border-line-2 sm:gap-1.5">
        {columns.map((column) => (
          <ChartTip
            key={column.key}
            tip={column.tip}
            focusable={false}
            className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end hover:bg-hair/60"
          >
            {column.ghost !== undefined && <Ghost height={(column.ghost / largest) * 110} />}
            <div
              className="relative w-full rounded-t-sm bg-primary"
              style={{ height: (column.value / largest) * 110, ...(ghosts ? NARROW : undefined) }}
            />
          </ChartTip>
        ))}
      </div>
      <div className="flex h-5 gap-0.5 sm:gap-1.5">
        {columns.map((column) => (
          <span key={column.key} className="flex min-w-0 flex-1 justify-center">
            {column.marker && (
              <ChartTip
                tip={column.tip}
                focusable={false}
                className="grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold text-surface"
              >
                {column.marker}
              </ChartTip>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
