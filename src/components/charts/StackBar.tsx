export interface StackPart {
  key: string;
  value: number;
  /** A CSS colour (a token: `var(--series-1)`). */
  tone: string;
  /** In the legend. */
  name: string;
  /** The value as read («۲٫۴»). */
  text: string;
}

/**
 * One bar split into its parts (a mix), each a share of their total, with a legend of swatches.
 * A part of 0 has no segment but stays in the legend.
 */
export function StackBar({ label, parts }: { label: string; parts: readonly StackPart[] }) {
  const total = parts.reduce((sum, part) => sum + Math.max(part.value, 0), 0);
  const shown = parts.filter((part) => part.value > 0);
  return (
    <div className="flex flex-col gap-2.5">
      <div
        role="img"
        aria-label={label}
        className="flex h-3.5 gap-0.5 overflow-hidden rounded-full"
      >
        {total > 0 ? (
          shown.map((part) => (
            <span
              key={part.key}
              style={{ width: `${String((part.value / total) * 100)}%`, background: part.tone }}
            />
          ))
        ) : (
          <span className="flex-1 bg-track" />
        )}
      </div>
      <div aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1.5">
        {parts.map((part) => (
          <span key={part.key} className="inline-flex items-center gap-1.5 text-label">
            <span className="size-2.5 rounded-sm" style={{ background: part.tone }} />
            {part.name} <b>{part.text}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
