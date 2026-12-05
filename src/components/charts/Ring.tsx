import type { ReactNode } from 'react';
import { ChartTip, type Tip } from './ChartTip';

const RING = 2 * Math.PI * 56;

/** A share as a ring (the collected share of the contracts' money), with what to say inside. */
export function Ring({
  share,
  label,
  tip,
  color = 'var(--good)',
  children,
}: {
  share: number;
  /** The arc's colour, a CSS value. */
  color?: string;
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
            stroke={color}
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
