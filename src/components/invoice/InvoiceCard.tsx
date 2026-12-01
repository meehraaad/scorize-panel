import type { ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { Chip, type ChipTone } from '@/components/ui/Chip';

/** One line of an invoice: what it buys, a line under it, and its amount (formatted). */
export interface InvoiceLine {
  label: string;
  note?: string | null;
  amount: string;
}

/** A line of the sum: list price, a discount (`cut`: taken off, shown as a saving), the credit. */
export interface InvoiceTotal {
  label: string;
  value: string;
  cut?: boolean;
}

/**
 * One invoice, read-only, the same for every role (canvas "Finance phase 2", Main and Contract):
 * whose and which it is, the amount to pay with its unit as the one big thing, its state, the
 * lines and the sum. What a role can do with it goes in `footer` (the customer's pay, the seller's
 * send and copy). Text comes ready from the caller: this block has no dictionary of its own.
 */
export function InvoiceCard({
  caption,
  amount,
  unit,
  status,
  lines,
  totals = [],
  payable,
  footer,
  bare = false,
  headingId,
  level = 2,
}: {
  /** «فاکتور ۵۶۷۸، فروشنده: …» or «فاکتور ۶۰۱۲، قسط ۳ از ۴». */
  caption: string;
  /** The amount to pay, digits only; `unit` beside it, smaller («تومان», «یورو»). */
  amount: string;
  unit: string;
  status: { label: string; tone: ChipTone };
  lines: InvoiceLine[];
  totals?: InvoiceTotal[];
  /** The last line of the sum, in bold («مبلغ پرداخت»), when there is more than one line. */
  payable?: { label: string; value: string };
  footer?: ReactNode;
  /** Inside another card (the seller's side panel): no card of its own. */
  bare?: boolean;
  headingId?: string;
  /** The caption is the page's heading (1) or a section's (2). */
  level?: 1 | 2;
}) {
  const Box = bare ? 'section' : Card;
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <Box aria-labelledby={bare ? undefined : headingId} className="flex flex-col overflow-hidden">
      <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 lg:px-[26px] lg:pt-[26px]">
        <div className="flex min-w-0 flex-col gap-1">
          <Heading id={headingId} className="m-0 text-label font-normal text-text-2">
            {caption}
          </Heading>
          <span className="flex flex-wrap items-baseline gap-x-2 font-display">
            <span className="text-title font-extrabold tabular-nums">{amount}</span>
            <span className="text-section font-bold text-text-2">{unit}</span>
          </span>
        </div>
        <Chip tone={status.tone}>{status.label}</Chip>
      </div>

      {lines.length > 0 && (
        <ul className="m-0 list-none p-0 py-1.5 shadow-[inset_0_1px_0_var(--hair)]">
          {lines.map((line, index) => (
            <li
              key={`${String(index)}-${line.label}`}
              className="flex items-center justify-between gap-4 px-5 py-3 lg:px-[26px]"
            >
              <span className="flex min-w-0 flex-col">
                <span className="text-body font-semibold">{line.label}</span>
                {line.note && <span className="text-label text-text-2">{line.note}</span>}
              </span>
              <span className="text-body whitespace-nowrap tabular-nums">{line.amount}</span>
            </li>
          ))}
        </ul>
      )}

      {(totals.length > 0 || payable) && (
        <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 px-5 py-4 text-small shadow-[inset_0_1px_0_var(--hair)] lg:px-[26px]">
          {totals.map((total) => (
            <div key={total.label} className="contents">
              <dt className="text-text-2">{total.label}</dt>
              <dd className={`m-0 text-end tabular-nums ${total.cut ? 'text-good' : ''}`}>
                {total.cut ? `−${total.value}` : total.value}
              </dd>
            </div>
          ))}
          {payable && (
            <div className="contents font-bold">
              <dt>{payable.label}</dt>
              <dd className="m-0 text-end tabular-nums">{payable.value}</dd>
            </div>
          )}
        </dl>
      )}

      {footer && (
        <div className="bg-row-highlight px-5 py-4 lg:px-[26px] lg:py-[18px]">{footer}</div>
      )}
    </Box>
  );
}

/** The invoice while it loads: the shape of the amount, two lines and the action. */
export function InvoiceCardSkeleton() {
  return (
    <Card aria-busy="true" className="flex flex-col gap-3 p-5 lg:p-[26px]">
      <span className="h-8 w-1/2 rounded-lg bg-track" />
      <span className="h-3.5 w-4/5 rounded-lg bg-track" />
      <span className="h-3.5 w-2/3 rounded-lg bg-track" />
      <span className="mt-2 h-12 w-full rounded-2xl bg-track" />
    </Card>
  );
}
