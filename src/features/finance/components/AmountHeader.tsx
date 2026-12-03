import type { ReactNode } from 'react';

/**
 * The top of a money sheet (a withdrawal to explain, a balance difference): the amount large, then
 * where and when, and any line under it. `tone`: `danger` for money missing.
 */
export function AmountHeader({
  amount,
  where,
  tone = 'text',
  children,
}: {
  amount: string;
  where: string;
  tone?: 'text' | 'danger';
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <p
        className={`m-0 font-display text-display font-bold tabular-nums ${tone === 'danger' ? 'text-danger' : 'text-text'}`}
      >
        {amount}
      </p>
      <p className="m-0 text-sm leading-6 text-text-2">{where}</p>
      {children}
    </div>
  );
}
