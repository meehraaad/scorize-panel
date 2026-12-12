import { useId, type ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/Icon';

export interface RichChoice<T extends string> {
  value: T;
  label: string;
  hint?: string | undefined;
  icon: IconName;
  /** A short tag at the card's top corner (the suggested way). */
  badge?: string | undefined;
  /** More under the hint, inside the card. */
  extra?: ReactNode;
  disabled?: boolean | undefined;
}

/**
 * One choice out of a few, drawn as large cards with an icon (how the customer signs, how an
 * instalment is paid; canvas «قرارداد و اقساط»): real radio buttons in a fieldset named by its
 * legend. `size="lg"` for the two ways to sign, the default for the rows of a payment.
 */
export function RichChoices<T extends string>({
  legend,
  hideLegend = false,
  options,
  value,
  onChange,
  size = 'md',
  columns = 'sm:grid-cols-3',
}: {
  legend: string;
  hideLegend?: boolean;
  options: readonly RichChoice<T>[];
  value: T | null;
  onChange: (value: T) => void;
  size?: 'md' | 'lg';
  /** The grid's columns from `sm` up. */
  columns?: string;
}) {
  const name = useId();
  const large = size === 'lg';
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
      <legend className={hideLegend ? 'sr-only' : 'mb-2.5 p-0 text-sm font-semibold text-text-2'}>
        {legend}
      </legend>
      <div className={`grid gap-3 ${columns}`}>
        {options.map((option) => {
          const checked = value === option.value;
          const ids = `${name}-${option.value}`;
          return (
            <label
              key={option.value}
              className={`group relative flex cursor-pointer text-start has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus has-disabled:cursor-not-allowed has-disabled:opacity-45 ${
                large
                  ? 'flex-col gap-2.5 rounded-[22px] p-5'
                  : 'items-center gap-3 rounded-[18px] p-3.5'
              } ${
                checked
                  ? 'bg-tint shadow-[inset_0_0_0_2px_var(--primary)]'
                  : 'bg-surface shadow-[inset_0_0_0_1.5px_var(--line-2)] hover:shadow-[inset_0_0_0_1.5px_var(--line-3)]'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                disabled={option.disabled}
                onChange={() => onChange(option.value)}
                aria-labelledby={`${ids}-label`}
                aria-describedby={option.hint ? `${ids}-hint` : undefined}
                className="sr-only"
              />
              <span
                className={large ? 'flex w-full items-center justify-between gap-2' : 'flex-none'}
              >
                <span
                  aria-hidden="true"
                  className={`flex flex-none items-center justify-center ${
                    large ? 'size-11 rounded-[14px]' : 'size-[38px] rounded-xl'
                  } ${checked ? 'bg-primary text-on-primary' : 'bg-canvas text-text'}`}
                >
                  <Icon name={option.icon} size={large ? 22 : 18} />
                </span>
                {large && option.badge && (
                  <span className="rounded-full bg-surface px-2.5 py-1 text-xs font-bold text-primary-text">
                    {option.badge}
                  </span>
                )}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span
                  id={`${ids}-label`}
                  className={large ? 'text-[17px] font-extrabold' : 'text-[15px] font-bold'}
                >
                  {option.label}
                </span>
                {option.hint && (
                  <span
                    id={`${ids}-hint`}
                    className={
                      large ? 'text-sm leading-7 text-text-2' : 'text-xs leading-5 text-text-2'
                    }
                  >
                    {option.hint}
                  </span>
                )}
                {option.extra}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
