import { useId, useState, type ReactNode } from 'react';
import { ChartTip, type Tip } from '../ChartTip';
import { HERO_FLOW_COLORS, type FlowColors } from './colors';
import { BW, H, W, placeX, type Drop, type FunnelLayout, type Pill } from './geometry';

/** A stage's label above its bar: its name, its number, and what it explains on hover. */
export interface FlowLine {
  key: string;
  name: string;
  /** The number, already formatted; '' for a column with a name only (a funnel's branches). */
  value: string;
  /** The funnel's end: its number in the end's colour. */
  final?: boolean;
  /** A series' stage (a branch): a dot in its colour before the name. */
  series?: number;
  tip: Tip;
}

/** The stage labels' band above the chart (px): the drawing's y = 0 sits this far down. */
export const TOP = 96;

/** Half the width of a stage's own hover strip, as a share of the gap between two stages. */
const STEP_HALF = 0.14;
/** How far the explained part rises (px), and how much the rest fades. */
const LIFT = 7;
const FADE = 0.35;

export interface FlowChartProps {
  layout: FunnelLayout;
  /** One per column: its stages (two or more side by side where a funnel branches). */
  columns: readonly (readonly FlowLine[])[];
  /** One per column: its bar's explanation. */
  steps: readonly Tip[];
  /** One per gap between two columns. */
  bands: readonly Tip[];
  /** The whole chart in one sentence, for screen readers. */
  label: string;
  /** A rate pill's text, and a drop's label under the chart. */
  pill: (pill: Pill) => string;
  drop: (drop: Drop) => string;
  /** The page's direction: the drawing is right to left, mirrored for a left-to-right page. */
  rtl: boolean;
  colors?: FlowColors;
  /** More labels over the drawing, above its hover areas (a branching funnel's branches). */
  children?: ReactNode;
}

/**
 * A funnel's flow chart, on the hero surface: stage labels as text over the SVG, rate pills on the ribbons, drop labels under it.
 * Every part explains itself on hover, focus or a tap: each stage (its label and its bar) and each
 * band between two stages (the ribbon of who went on and the red stream of who dropped). The part
 * being explained lifts off the chart (a clipped copy of the drawing) while the rest fades.
 */
export function FlowChart({
  layout,
  columns,
  steps,
  bands,
  label,
  pill,
  drop,
  rtl,
  colors = HERO_FLOW_COLORS,
  children,
}: FlowChartProps) {
  const id = useId();
  const n = columns.length;
  const { paths } = layout;
  const at = (i: number) => layout.columns[i] ?? 0;
  const gap = n > 1 ? Math.abs(at(0) - at(1)) : W;
  /** A strip of the drawing between x = lo and x = hi, as CSS across the box. */
  const strip = (lo: number, hi: number) => ({
    left: `${String(Math.min(placeX(lo, rtl), placeX(hi, rtl)))}%`,
    width: `${String((hi - lo) / 10)}%`,
  });
  const stepRange = (i: number): [number, number] => [
    at(i) - gap * STEP_HALF,
    at(i) + gap * STEP_HALF,
  ];
  const bandRange = (i: number): [number, number] => [
    at(i + 1) + gap * STEP_HALF,
    at(i) - gap * STEP_HALF,
  ];
  // The lifted part: `s<i>` a stage, `b<i>` a band. It stays named while it settles back.
  const [lift, setLift] = useState<{ key: string; on: boolean }>({ key: '', on: false });
  const liftOf = (key: string) => (active: boolean) => {
    setLift((current) =>
      active
        ? current.key === key && current.on
          ? current
          : { key, on: true }
        : current.key === key && current.on
          ? { key, on: false }
          : current,
    );
  };
  // What rises: a stage's bar alone, or a band with both its bars, cut at the bars' outer edges
  // where the neighbouring ribbons meet them, so the piece has no cut-off ends.
  const index = Number(lift.key.slice(1));
  const edge = BW / 2 + 0.5;
  const range: [number, number] | null = lift.key.startsWith('s')
    ? [at(index) - edge, at(index) + edge]
    : lift.key.startsWith('b')
      ? [at(index + 1) - edge, at(index) + edge]
      : null;
  const lifted = (x: number) => lift.on && range !== null && x >= range[0] && x <= range[1];
  const rise = (on: boolean) => ({
    transform: on ? `translateY(-${String(LIFT)}px)` : undefined,
    opacity: lift.on && !on ? FADE : 1,
  });
  const mirror = rtl ? '' : ' scaleX(-1)';
  const drawing = (copy: boolean) => (
    <svg
      role={copy ? undefined : 'img'}
      aria-label={copy ? undefined : label}
      aria-hidden={copy || undefined}
      width="100%"
      height={H}
      viewBox={`0 0 ${String(W)} ${String(H)}`}
      preserveAspectRatio="none"
      className="pointer-events-none absolute start-0 block overflow-visible transition-[opacity,transform] duration-200"
      // A left-to-right page mirrors the right-to-left drawing; the copy is cut to the lifted part.
      style={
        copy
          ? {
              top: TOP,
              transform: `translateY(${lift.on ? `-${String(LIFT)}px` : '0'})${mirror}`,
              opacity: lift.on ? 1 : 0,
              filter: 'drop-shadow(0 10px 14px rgb(0 0 0 / 0.4))',
              clipPath: range
                ? `inset(-50% ${String(100 - range[1] / 10)}% -50% ${String(range[0] / 10)}%)`
                : 'inset(0 100% 0 0)',
            }
          : { top: TOP, transform: mirror || undefined, opacity: lift.on ? FADE : 1 }
      }
    >
      {!copy && (
        <defs>
          <linearGradient id={`${id}drop`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={colors.drop} stopOpacity="0.5" />
            <stop offset="1" stopColor={colors.drop} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${id}kept`} x1="1" y1="0" x2="0" y2="0">
            <stop offset="0" stopColor={colors.stage} stopOpacity="0.42" />
            <stop offset="1" stopColor={colors.stage} stopOpacity="0.2" />
          </linearGradient>
        </defs>
      )}
      <path d={paths.drop} fill={`url(#${id}drop)`} />
      <path d={paths.kept} fill={`url(#${id}kept)`} />
      {paths.keptSeries.map((d, i) => (
        <path key={i} d={d} fill={colors.series[i]} fillOpacity="0.34" />
      ))}
      {paths.endSeries.map(
        (d, i) => d && <path key={i} d={d} fill={colors.series[i]} fillOpacity="0.5" />,
      )}
      <path d={paths.neutral} fill={colors.neutral} fillOpacity="0.92" />
      <path d={paths.bars} fill={colors.stage} />
      {paths.series.map((d, i) => (
        <path key={i} d={d} fill={colors.series[i]} />
      ))}
      <path d={paths.final} fill={colors.final} />
    </svg>
  );
  return (
    <div className="relative max-sm:mb-5" style={{ height: TOP + H + 34 }}>
      {columns.map((lines, i) => (
        <div
          key={i}
          className={`absolute top-0 z-10 flex justify-center text-center transition-[opacity,transform] duration-200 ${
            lines.length > 1 ? 'flex-row gap-3 sm:gap-6' : 'flex-col'
          }`}
          // Physical left: the chart's own coordinates (mirrored for a left-to-right page).
          style={{
            left: `${String(placeX(at(i), rtl))}%`,
            width: `${String(100 / n - 2)}%`,
            ...rise(lift.key === `s${String(i)}`),
            transform: `translateX(-50%)${lift.on && lift.key === `s${String(i)}` ? ` translateY(-${String(LIFT)}px)` : ''}`,
          }}
        >
          {lines.map((line) => (
            <ChartTip
              key={line.key}
              tip={line.tip}
              onHero
              onActive={liftOf(`s${String(i)}`)}
              className="flex flex-col items-center rounded-md px-1"
            >
              <span className="inline-flex items-center gap-1.5 text-caption font-medium text-on-hero-2 underline decoration-dotted underline-offset-4 sm:text-sm">
                {line.series !== undefined && (
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-sm"
                    style={{ background: colors.series[line.series] }}
                  />
                )}
                {line.name}
              </span>
              {line.value && (
                <span
                  className={`font-display text-[19px] leading-snug font-bold sm:text-[32px] ${
                    line.final ? '' : 'text-on-hero'
                  }`}
                  style={line.final ? { color: colors.final } : undefined}
                >
                  {line.value}
                </span>
              )}
            </ChartTip>
          ))}
        </div>
      ))}
      {drawing(false)}
      {drawing(true)}
      {layout.pills.map((item, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="pointer-events-none absolute -translate-x-1/2 rounded-full border border-hero-line bg-money-hero px-2.5 py-0.5 text-caption font-bold whitespace-nowrap text-on-hero transition-[opacity,top] duration-200"
          style={{
            left: `${String(placeX(item.x, rtl))}%`,
            top: TOP + item.y - 14 - (lifted(item.x) ? LIFT : 0),
            opacity: rise(lifted(item.x)).opacity,
          }}
        >
          {pill(item)}
        </span>
      ))}
      {layout.drops.map((item, i) => (
        <span
          key={i}
          aria-hidden="true"
          // On a phone each label wraps within its column's width, so neighbours never meet.
          className="pointer-events-none absolute -translate-x-1/2 text-center text-caption leading-snug font-semibold transition-opacity duration-200 sm:w-auto! sm:text-label sm:whitespace-nowrap"
          style={{
            color: colors.drop,
            left: `${String(placeX(item.x, rtl))}%`,
            top: TOP + H + 6,
            opacity: rise(lifted(item.x)).opacity,
            width: `${String(100 / n - 4)}%`,
          }}
        >
          {drop(item)}
        </span>
      ))}
      {/* The parts' hover areas, over the drawing: each bar, then each band between two bars. */}
      {steps.map((tip, i) => (
        <ChartTip
          key={`step${String(i)}`}
          tip={tip}
          focusable={false}
          onActive={liftOf(`s${String(i)}`)}
          className="absolute"
          style={{ top: TOP, height: H, ...strip(...stepRange(i)) }}
        />
      ))}
      {bands.map((tip, i) => (
        <ChartTip
          key={`band${String(i)}`}
          tip={tip}
          onHero
          onActive={liftOf(`b${String(i)}`)}
          className="absolute rounded-xl"
          style={{ top: TOP, height: H + 34, ...strip(...bandRange(i)) }}
        />
      ))}
      {children}
    </div>
  );
}
