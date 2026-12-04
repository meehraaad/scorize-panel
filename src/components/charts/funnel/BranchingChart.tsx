import { ChartTip, type Tip } from '../ChartTip';
import { HERO_BRANCH_COLORS } from './colors';
import { FlowChart, TOP, type FlowChartProps } from './FlowChart';
import { branchingLayout, placeX } from './geometry';

/** A rate pill in the end's gold (the board's own tint; no class for one use). */
/** A label's height (px); `branchingLayout` keeps their centres further apart than this. */
const LABEL_HEIGHT = 54;

const GOLD = { background: 'rgb(227 184 108 / 0.15)', borderColor: 'rgb(227 184 108 / 0.4)' };

/** A branch's label beside its bar: its name and number, its rate to the end and who didn't reach it. */
export interface BranchLabel {
  key: string;
  name: string;
  /** The number, already formatted. */
  value: string;
  /** The rate pill («۸٫۱٪ به قرارداد»); none for a branch that can't reach the end. */
  rate?: string | undefined;
  /** The line under it: who didn't reach the end, or what the branch means. */
  note: string;
  /** The note is a fact, not a loss: the muted colour instead of the drop's. */
  muted?: boolean | undefined;
  tip: Tip;
}

/**
 * Steps one after another, the last splitting into branches that flow on into one end
 * (`branchingLayout`; board R2Branches). Each branch's label sits beside its bar, explaining itself
 * on hover, focus or a tap. `columns` are the steps', then the branches' (a name only), then the end's.
 */
export function BranchingChart({
  values,
  branches,
  labels,
  rtl,
  colors = HERO_BRANCH_COLORS,
  ...chart
}: Omit<FlowChartProps, 'layout' | 'children'> & {
  /** The steps before the branches: the first is the whole. */
  values: readonly number[];
  /** In drawing order, top to bottom: each branch's size and how many of it reached the end. */
  branches: readonly { value: number; end: number }[];
  labels: readonly BranchLabel[];
}) {
  const layout = branchingLayout(values, branches);
  return (
    <FlowChart layout={layout} rtl={rtl} colors={colors} {...chart}>
      {labels.map((label, i) => (
        <ChartTip
          key={label.key}
          tip={label.tip}
          onHero
          // Beside the bar, on the side that leads to the end: to its left on a right-to-left page.
          className={`absolute z-10 flex flex-col justify-center gap-0.5 rounded-xl border border-hero-line px-3 py-1 text-start whitespace-nowrap ${
            rtl ? '-translate-x-full' : ''
          }`}
          style={{
            left: `${String(placeX(layout.labelX, rtl))}%`,
            // One height for every label (two lines, even with no rate or note), centred on its y.
            top: TOP + (layout.labelY[i] ?? 0) - LABEL_HEIGHT / 2,
            height: LABEL_HEIGHT,
            background: 'rgb(20 8 24 / 0.7)',
          }}
        >
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2.5 flex-none rounded-sm"
              style={{ background: colors.series[i] }}
            />
            <span className="text-label font-semibold text-on-hero">{label.name}</span>
            <b className="font-display text-[19px] leading-snug text-on-hero">{label.value}</b>
          </span>
          <span className="flex items-center gap-2 text-caption">
            {label.rate && (
              <span className="rounded-full border px-2 font-bold text-funnel-gold" style={GOLD}>
                {label.rate}
              </span>
            )}
            <span
              className={`font-semibold ${label.muted ? 'text-on-hero-2' : ''}`}
              style={label.muted ? undefined : { color: colors.drop }}
            >
              {label.note}
            </span>
          </span>
        </ChartTip>
      ))}
    </FlowChart>
  );
}
