import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';

/** One instalment, ready to show: the caller turns its data and dictionary into these. */
export interface InstalmentView {
  id: number;
  /** 0 for the prepayment, then 1, 2, … (shown in the marker of a row still to pay). */
  number: string;
  state: 'paid' | 'due' | 'review' | 'upcoming';
  /** «پیش‌پرداخت», «قسط ۳». */
  name: string;
  /** «پرداخت شد ۲ مهر», «سررسید ۱۵ آذر», «بعد از پذیرش». */
  when: string;
  amount: string;
  /** What the viewer can do on this row (pay it, open its invoice, send its link). */
  action?: ReactNode;
}

const MARKER: Record<InstalmentView['state'], string> = {
  paid: 'bg-good-tint text-good',
  due: 'bg-primary text-on-primary',
  review: 'bg-info-tint text-info',
  upcoming: 'bg-neutral-tint text-neutral',
};

/**
 * A contract's instalments as one list (canvas "Finance phase 2", Contract): a check on the paid
 * ones, the one due now raised with its own action, the later ones quiet. `current`: the row of
 * the invoice on screen, highlighted. Text comes ready from the caller.
 */
export function InstalmentList({
  items,
  current,
  label,
}: {
  items: InstalmentView[];
  current?: number | undefined;
  label: string;
}) {
  return (
    <ol aria-label={label} className="m-0 list-none p-0">
      {items.map((item) => {
        const raised = item.id === current || (current === undefined && item.state === 'due');
        return (
          <li
            key={item.id}
            aria-current={item.id === current ? 'true' : undefined}
            className={`grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-5 py-4 shadow-[inset_0_1px_0_var(--hair)] first:shadow-none sm:grid-cols-[32px_minmax(0,1fr)_auto_auto] lg:px-6 ${
              raised ? 'bg-row-highlight' : ''
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex size-8 items-center justify-center rounded-full text-label font-bold ${MARKER[item.state]}`}
            >
              {item.state === 'paid' ? <Icon name="check" size={16} /> : item.number}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-body font-semibold">{item.name}</span>
              <span
                className={`text-label ${item.state === 'due' ? 'text-warn' : 'text-text-2'}`}
              >
                {item.when}
              </span>
            </span>
            <span
              className={`text-body whitespace-nowrap tabular-nums ${
                item.state === 'due' ? 'font-bold' : item.state === 'upcoming' ? 'text-text-2' : ''
              }`}
            >
              {item.amount}
            </span>
            {item.action && (
              <span className="col-span-full flex justify-end max-sm:[&>*]:w-full sm:col-span-1">
                {item.action}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
