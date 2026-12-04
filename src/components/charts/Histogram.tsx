import type { ReactNode } from 'react';
import { ChartTip, type Tip } from './ChartTip';

export interface HistogramBar {
  key: string;
  value: number;
  /** The value as read, above the bar («۱۹»). */
  text: string;
  /** Under the bar («۸–۳۰ روز», «۱۰+»). */
  label: string;
  tip: Tip;
  /** The bar that matters (the median's): full colour, the others muted. */
  emphasis?: boolean;
  /** Of `value`, the part drawn striped (counted apart, still shown). */
  striped?: number;
}

/**
 * Bars over a few buckets, each with its count above it and its label under it; one bar can carry
 * a marker pill («میانه»). Drawn in CSS, like the panel's other charts.
 */
export function Histogram({
  label,
  bars,
  height = 168,
  counts = true,
  marker,
}: {
  label: string;
  bars: readonly HistogramBar[];
  height?: number;
  /** The count above each bar (off for many narrow bars). */
  counts?: boolean;
  /** A pill above the emphasised bar. */
  marker?: ReactNode;
}) {
  const largest = Math.max(1, ...bars.map((bar) => bar.value));
  // Room above the tallest bar for its count and the marker.
  const unit = (height - (counts ? 22 : 4) - (marker ? 22 : 0)) / largest;
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="img"
        aria-label={label}
        className="flex items-end gap-1.5 border-b border-line-2 sm:gap-2.5"
        style={{ height }}
      >
        {bars.map((bar) => {
          const striped = Math.min(bar.striped ?? 0, bar.value);
          return (
            <ChartTip
              key={bar.key}
              tip={bar.tip}
              focusable={false}
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
            >
              {marker && bar.emphasis && (
                <span className="rounded-full bg-tint px-2 text-[11.5px] font-bold text-primary-text">
                  {marker}
                </span>
              )}
              {counts && <span className="text-label font-semibold">{bar.text}</span>}
              <span
                className="flex w-full flex-col overflow-hidden"
                style={{ borderRadius: '6px 6px 0 0' }}
              >
                {striped > 0 && (
                  <span
                    className="w-full"
                    style={{
                      height: striped * unit,
                      background: STRIPES,
                      boxShadow: 'inset 0 0 0 1px var(--line-2)',
                    }}
                  />
                )}
                <span
                  className={`w-full bg-primary ${bar.emphasis ? '' : 'opacity-50'}`}
                  style={{ height: (bar.value - striped) * unit }}
                />
              </span>
            </ChartTip>
          );
        })}
      </div>
      <div aria-hidden="true" className="flex gap-1.5 sm:gap-2.5">
        {bars.map((bar) => (
          <span
            key={bar.key}
            className={`min-w-0 flex-1 text-center text-[11.5px] leading-normal ${
              bar.emphasis ? 'font-bold text-text' : 'text-text-2'
            }`}
          >
            {bar.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The outlier stripes (a swatch for a legend uses the same). */
export const STRIPES =
  'repeating-linear-gradient(135deg, var(--text-2) 0 2px, transparent 2px 5px)';
