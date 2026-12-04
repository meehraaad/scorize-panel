import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ChartCard, type Anchor, type Tip } from './ChartTip';

/**
 * A line over an area: the first day at the start side. `ghost` (another period's values, by
 * position) is a dashed line on the same scale; its points past this period's last day aren't
 * drawn, so they don't set the scale either.
 *
 * The days are one control, not one target each (a year on a phone is under a pixel a day): a
 * slider over the chart. A pointer explains the day under it (one card); a tap, a click or the
 * keyboard picks a day (`selected`, `onSelect`), which the caller shows and steps through. Arrows
 * follow what the eye sees (in RTL, ← is the next day); Home and End are the first and last day.
 */
export function Sparkline({
  values,
  tips,
  label,
  dayLabel,
  rtl,
  ghost,
  selected = null,
  onSelect,
}: {
  values: readonly number[];
  ghost?: readonly number[] | undefined;
  /** One per value. */
  tips: readonly Tip[];
  /** The chart's sentence (its range). */
  label: string;
  /** The day control's name; without one (or `onSelect`) the days aren't a control. */
  dayLabel?: string;
  rtl: boolean;
  /** The picked day's index, or null. */
  selected?: number | null;
  onSelect?: (index: number | null) => void;
}) {
  const id = useId();
  const strip = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [keyed, setKeyed] = useState(false);
  // The card's point, measured when the day changes (in an event, never while rendering).
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  // The other period's points past this one's last day have no column: neither drawn nor scaled.
  const shadow = ghost?.slice(0, values.length);
  const largest = Math.max(1, ...values, ...(shadow ?? []));
  const steps = Math.max(values.length - 1, 1);
  /** Where day `i` is along the chart, 0…1 from the left. */
  const alongOf = (i: number) => (rtl ? 1 - i / steps : i / steps);
  const heightOf = (value: number) => Math.round((92 - (value / largest) * 82) * 10) / 10;
  const pathOf = (series: readonly number[]) =>
    `M${series
      .map((value, i) => `${String(Math.round(alongOf(i) * 1000))},${String(heightOf(value))}`)
      .join(' L')}`;
  const line = pathOf(values);
  const last = values.length - 1;
  const interactive = Boolean(onSelect && dayLabel) && values.length > 0;

  /** The day nearest a pointer's x. */
  const dayAt = (clientX: number) => {
    const box = strip.current?.getBoundingClientRect();
    if (!box || box.width <= 0) return null;
    const fromLeft = Math.min(Math.max((clientX - box.left) / box.width, 0), 1);
    return Math.round((rtl ? 1 - fromLeft : fromLeft) * steps);
  };
  const clamp = (i: number) => Math.min(Math.max(i, 0), last);

  // One card: the day under the pointer, else the day picked with the keyboard.
  const shown = hovered ?? (keyed ? selected : null);
  const shownTip = shown === null ? undefined : tips[shown];
  const anchorOf = (i: number): Anchor | null => {
    const box = strip.current?.getBoundingClientRect();
    if (!box) return null;
    const x = box.left + alongOf(i) * box.width;
    const y = box.top + ((values[i] === undefined ? 92 : heightOf(values[i])) / 96) * box.height;
    return { x, y, below: box.bottom };
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    let next: number | null | undefined;
    // With no day picked yet, forward starts at the first day and back at the last.
    if (event.key === forward || event.key === 'ArrowUp')
      next = selected === null ? 0 : selected + 1;
    else if (event.key === back || event.key === 'ArrowDown')
      next = selected === null ? last : selected - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    else if (event.key === 'Escape') next = null;
    if (next === undefined) return;
    event.preventDefault();
    setKeyed(next !== null);
    if (next !== null) setAnchor(anchorOf(clamp(next)));
    onSelect?.(next === null ? null : clamp(next));
  };

  const pick = (event: PointerEvent) => {
    const day = dayAt(event.clientX);
    if (day === null) return;
    setKeyed(false);
    onSelect?.(day);
  };

  const marked = selected ?? hovered;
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
            {shadow && shadow.length > 1 && (
              <path
                d={pathOf(shadow)}
                fill="none"
                stroke="var(--text-2)"
                strokeWidth="1.6"
                strokeDasharray="5 5"
                vectorEffect="non-scaling-stroke"
              />
            )}
            <path
              d={line}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
            {marked !== null && marked <= last && (
              <line
                data-day={marked}
                x1={alongOf(marked) * 1000}
                x2={alongOf(marked) * 1000}
                y1="0"
                y2="96"
                stroke="var(--primary)"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </>
        )}
      </svg>
      {interactive && (
        <div
          ref={strip}
          role="slider"
          tabIndex={0}
          aria-label={dayLabel}
          aria-orientation="horizontal"
          aria-valuemin={1}
          aria-valuemax={values.length}
          aria-valuenow={selected === null ? undefined : selected + 1}
          aria-valuetext={
            selected === null || !tips[selected]
              ? undefined
              : [tips[selected].title, ...(tips[selected].lines ?? [])].join('، ')
          }
          aria-describedby={shownTip ? id : undefined}
          className="absolute inset-0 cursor-crosshair touch-pan-y rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          onPointerMove={(event) => {
            if (event.pointerType === 'mouse') {
              const day = dayAt(event.clientX);
              setHovered(day);
              setAnchor(day === null ? null : anchorOf(day));
            }
            else if (event.buttons) pick(event); // a finger or pen dragged along the days
          }}
          onPointerLeave={() => {
            setHovered(null);
          }}
          onPointerDown={pick}
          onKeyDown={onKeyDown}
          onBlur={() => {
            setKeyed(false);
          }}
        />
      )}
      {shownTip && shown !== null && <ChartCard id={id} tip={shownTip} anchor={anchor} />}
    </div>
  );
}
