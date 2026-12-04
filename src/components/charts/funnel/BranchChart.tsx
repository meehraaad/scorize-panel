import { FlowChart, type FlowChartProps } from './FlowChart';
import { branchLayout } from './geometry';

/**
 * A total that splits into branches, each flowing on to its own end: three columns (the total, the
 * branches side by side, each branch's end). Pills sit on each branch's last ribbon (`pill.branch`).
 */
export function BranchChart({
  branches,
  pillOffset,
  ...chart
}: Omit<FlowChartProps, 'layout'> & {
  /** In drawing order, top to bottom: each branch's size and how many reached its end. */
  branches: readonly { value: number; end: number }[];
  /** Moves a branch's pill up or down (px), so neighbouring pills never meet. */
  pillOffset?: ((branch: number) => number) | undefined;
}) {
  return <FlowChart layout={branchLayout(branches, { pillOffset })} {...chart} />;
}
