/** Another period's column behind a chart's own (board R2Compare): faint, full width, from the axis. */
export function Ghost({ height }: { height: number }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 rounded-t-sm"
      style={{ height, background: 'var(--chart-ghost)' }}
    />
  );
}
