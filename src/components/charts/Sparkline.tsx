import { ChartTip, type Tip } from './ChartTip';

/** A line over an area: the first day at the start side; each day explains itself on hover. */
export function Sparkline({
  values,
  tips,
  label,
  rtl,
}: {
  values: readonly number[];
  /** One per value. */
  tips: readonly Tip[];
  label: string;
  rtl: boolean;
}) {
  const largest = Math.max(1, ...values);
  const steps = Math.max(values.length - 1, 1);
  const points = values.map((value, i) => {
    const along = (i / steps) * 1000;
    return `${String(Math.round(rtl ? 1000 - along : along))},${String(Math.round((92 - (value / largest) * 82) * 10) / 10)}`;
  });
  const line = `M${points.join(' L')}`;
  return (
    <div className="relative mt-auto">
      <svg
        role="img"
        aria-label={label}
        width="100%"
        height="96"
        viewBox="0 0 1000 96"
        preserveAspectRatio="none"
        className="block"
      >
        {values.length > 0 && (
          <>
            <path
              d={`${line} L${rtl ? '0' : '1000'},96 L${rtl ? '1000' : '0'},96 Z`}
              fill="var(--primary)"
              fillOpacity="0.12"
            />
            <path
              d={line}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          </>
        )}
      </svg>
      {/* A day's strip: the page's own direction puts the first day at the start, like the line. */}
      <div className="absolute inset-0 flex">
        {tips.map((tip, i) => (
          <ChartTip
            key={i}
            tip={tip}
            focusable={false}
            className="h-full min-w-0 flex-1 hover:bg-hair/60"
          />
        ))}
      </div>
    </div>
  );
}
