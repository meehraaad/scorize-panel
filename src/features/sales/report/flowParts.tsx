import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';

/** The one line worth reading under a funnel. */
export function Insight({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-hero-raised px-4 py-3.5 sm:px-4">
      <span className="flex-none text-hero-danger">
        <Icon name="arrowDown" size={20} />
      </span>
      <p className="m-0 text-small leading-relaxed">{children}</p>
    </div>
  );
}
