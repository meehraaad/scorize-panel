import { ChartTip, type Tip } from './ChartTip';

/**
 * Columns with an optional marker under each, on the axis: a small red count (a day's contracts
 * and, under it, how many were cancelled that day). Bar and marker explain the same column.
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
  }[];
}) {
  const largest = Math.max(1, ...columns.map((column) => column.value));
  return (
    <div role="img" aria-label={label} className="flex flex-col gap-1.5">
      <div className="flex h-[120px] items-end gap-0.5 border-b border-line-2 sm:gap-1.5">
        {columns.map((column) => (
          <ChartTip
            key={column.key}
            tip={column.tip}
            focusable={false}
            className="flex h-full min-w-0 flex-1 flex-col justify-end hover:bg-hair/60"
          >
            <div
              className="rounded-t-sm bg-primary"
              style={{ height: (column.value / largest) * 110 }}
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
