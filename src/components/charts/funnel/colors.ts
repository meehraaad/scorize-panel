/** A flow chart's fills, as CSS values (the panel's tokens). */
export interface FlowColors {
  /** The stages' bars and their ribbons. */
  stage: string;
  /** The funnel's end: its bar and its number. */
  final: string;
  /** A branching funnel's total. */
  neutral: string;
  /** Who dropped: the red streams and their labels. */
  drop: string;
  /** Each series' (branch's) bars, ribbons and dot, in order. */
  series: readonly string[];
}

/** On the dark hero surface (`bg-money-hero`). */
export const HERO_FLOW_COLORS: FlowColors = {
  stage: 'var(--funnel-accent)',
  final: 'var(--funnel-gold)',
  neutral: 'var(--on-hero)',
  drop: 'var(--hero-danger)',
  series: ['var(--hero-series-1)', 'var(--hero-series-2)'],
};
