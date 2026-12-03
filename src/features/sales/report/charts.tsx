import type { ReactNode } from 'react';
import { ChartTip, type Tip } from './ChartTip';

/*
 * The report's small charts, by hand in CSS and SVG like the finance boards (the panel has no chart
 * library). Each chart is one image with a sentence for screen readers; each bar explains its day's
 * numbers on hover or a tap (`ChartTip`).
 */

/** Stacked daily columns: `bottom` under `top`, with two hairlines and an axis. */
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

/** Contracts per day, with each day's cancellations as a red count under the axis. */
export function ContractColumns({
  label,
  columns,
}: {
  label: string;
  columns: {
    key: string;
    tip: Tip;
    won: number;
    cancelled: number;
    cancelText: string;
  }[];
}) {
  const largest = Math.max(1, ...columns.map((column) => column.won));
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
              style={{ height: (column.won / largest) * 110 }}
            />
          </ChartTip>
        ))}
      </div>
      <div className="flex h-5 gap-0.5 sm:gap-1.5">
        {columns.map((column) => (
          <span key={column.key} className="flex min-w-0 flex-1 justify-center">
            {column.cancelled > 0 && (
              <ChartTip
                tip={column.tip}
                focusable={false}
                className="grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold text-surface"
              >
                {column.cancelText}
              </ChartTip>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A labelled bar: a share of a track. */
export function Meter({
  share,
  tone,
  thick = false,
}: {
  share: number;
  tone: 'series-1' | 'series-2' | 'neutral';
  thick?: boolean;
}) {
  const fill =
    tone === 'series-1' ? 'bg-series-1' : tone === 'series-2' ? 'bg-series-2' : 'bg-neutral';
  return (
    <span
      aria-hidden="true"
      className={`flex min-w-0 flex-1 overflow-hidden rounded-full bg-track ${thick ? 'h-3.5' : 'h-2.5'}`}
    >
      <span
        className={`rounded-full ${fill}`}
        style={{ width: `${String(Math.round(Math.min(Math.max(share, 0), 1) * 100))}%` }}
      />
    </span>
  );
}

const RING = 2 * Math.PI * 56;

/** The collected share of the contracts' money as a ring, the share inside. */
export function MoneyRing({
  share,
  label,
  tip,
  children,
}: {
  share: number;
  label: string;
  tip: Tip;
  children: ReactNode;
}) {
  const arc = Math.min(Math.max(share, 0), 1) * RING;
  return (
    <ChartTip tip={tip} className="relative size-[132px] flex-none rounded-full">
      <svg role="img" aria-label={label} width="132" height="132" viewBox="0 0 132 132">
        <circle cx="66" cy="66" r="56" fill="none" stroke="var(--track)" strokeWidth="14" />
        {arc > 0 && (
          <circle
            cx="66"
            cy="66"
            r="56"
            fill="none"
            stroke="var(--good)"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={`${String(arc)} ${String(RING)}`}
            transform="rotate(-90 66 66)"
          />
        )}
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">{children}</span>
    </ChartTip>
  );
}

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
