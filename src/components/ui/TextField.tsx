import { useId, type ChangeEvent, type ComponentProps, type ReactNode } from 'react';
import { toLatinDigits } from '@/lib/text';

interface TextFieldProps extends Omit<ComponentProps<'input'>, 'size'> {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  /** Inline control at the end of the input, e.g. a show-password button. */
  trailing?: ReactNode;
  /** Optional control on the label row, e.g. a "forgot password" link. */
  labelAside?: ReactNode;
  /** `lg`: the large fields of the login page; `sm`: a dense form's (the label as the date picker's). */
  size?: 'sm' | 'md' | 'lg';
  /** The label is read by screen readers only (the row already shows it, e.g. a details list). */
  hideLabel?: boolean;
  /**
   * Persian and Arabic digits become Latin as they are typed. On by default for numbers, phones
   * and emails (`inputMode` numeric, decimal or tel, `type="email"`); free text keeps them.
   */
  latinDigits?: boolean;
}

const NUMBER_MODES = new Set(['numeric', 'decimal', 'tel']);

/** Rewrites the typed value with Latin digits, keeping the caret (each digit is one character). */
function toLatinInput(event: ChangeEvent<HTMLInputElement>) {
  const input = event.target;
  const latin = toLatinDigits(input.value);
  if (latin === input.value) return;
  const { selectionStart, selectionEnd } = input;
  input.value = latin;
  // Email inputs have no selection API.
  if (selectionStart !== null && input.type !== 'email')
    input.setSelectionRange(selectionStart, selectionEnd);
}

const SIZES = {
  sm: 'h-12 rounded-2xl px-3.5 text-base',
  md: 'h-12 rounded-2xl px-4 text-base',
  lg: 'h-14 rounded-[18px] px-[18px] text-[17px]',
} as const;

/**
 * Labelled input with hint and error wired up for screen readers. 16px text so iOS doesn't zoom
 * on focus. The visible label is always present; placeholders are never a substitute.
 */
export function TextField({
  label,
  hint,
  error,
  trailing,
  labelAside,
  size = 'md',
  hideLabel = false,
  latinDigits,
  id,
  className = '',
  onChange,
  ...props
}: TextFieldProps) {
  const latin = latinDigits ?? (NUMBER_MODES.has(props.inputMode ?? '') || props.type === 'email');
  const autoId = useId();
  const inputId = id ?? autoId;
  const messageId = `${inputId}-message`;
  const message = error ?? hint;

  return (
    <div className={`flex flex-col ${size === 'sm' ? 'gap-1.5' : 'gap-2'}`}>
      {hideLabel ? (
        <label htmlFor={inputId} className="sr-only">
          {label}
        </label>
      ) : (
        <div className="flex items-baseline justify-between gap-3">
          <label
            htmlFor={inputId}
            className={
              size === 'sm'
                ? 'text-sm font-semibold text-text-2'
                : 'text-[15px] font-medium text-text'
            }
          >
            {label}
          </label>
          {labelAside}
        </div>
      )}
      {/* Same direction as the input, so `trailing` sits on the side its padding keeps free. */}
      <div dir={props.dir} className="relative flex items-center">
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          className={`w-full bg-surface text-text ${SIZES[size]} shadow-[inset_0_0_0_1px_var(--line-2)] transition-shadow outline-none placeholder:text-text-3 read-only:bg-canvas read-only:text-text-2 hover:shadow-[inset_0_0_0_1px_var(--line-3)] focus-visible:shadow-[inset_0_0_0_2px_var(--focus)] aria-invalid:shadow-[inset_0_0_0_1.5px_var(--danger)] ${trailing ? 'pe-14' : ''} ${className}`}
          {...props}
          onChange={(event) => {
            if (latin) toLatinInput(event);
            onChange?.(event);
          }}
        />
        {trailing && <div className="absolute end-1.5 flex items-center">{trailing}</div>}
      </div>
      {message && (
        <p
          id={messageId}
          className={`m-0 text-sm leading-6 ${error ? 'text-danger' : 'text-text-2'}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}

interface TextAreaFieldProps extends ComponentProps<'textarea'> {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  /** The label is read by screen readers only (the card's title already says what it is for). */
  hideLabel?: boolean;
}

/** The multi-line sibling of TextField: same label, hint and error wiring. */
export function TextAreaField({
  label,
  hint,
  error,
  id,
  rows = 5,
  hideLabel = false,
  className = '',
  ...props
}: TextAreaFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const messageId = `${inputId}-message`;
  const message = error ?? hint;

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={inputId}
        className={hideLabel ? 'sr-only' : 'text-[15px] font-medium text-text'}
      >
        {label}
      </label>
      <textarea
        id={inputId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        className={`w-full resize-y rounded-2xl bg-surface px-4 py-3 text-base leading-8 text-text shadow-[inset_0_0_0_1px_var(--line-2)] transition-shadow outline-none placeholder:text-text-3 hover:shadow-[inset_0_0_0_1px_var(--line-3)] focus-visible:shadow-[inset_0_0_0_2px_var(--focus)] aria-invalid:shadow-[inset_0_0_0_1.5px_var(--danger)] ${className}`}
        {...props}
      />
      {message && (
        <p
          id={messageId}
          className={`m-0 text-sm leading-6 ${error ? 'text-danger' : 'text-text-2'}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
