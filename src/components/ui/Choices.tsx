import { useId, type ComponentProps, type ReactNode } from 'react';
import { Icon } from './Icon';

/** The pill look of a radio or checkbox label; checked = filled with the dark hero colour. */
const pill =
  'inline-flex min-h-11 flex-none cursor-pointer items-center justify-center rounded-full px-4 text-sm font-medium whitespace-nowrap text-text shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)] has-checked:bg-hero has-checked:text-on-hero has-checked:shadow-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus';

/** A pill whose label may be long (an occupation's name): it wraps inside the row instead of overflowing. */
const chip = pill
  .replace('flex-none', 'max-w-full')
  .replace('whitespace-nowrap', 'py-2 text-start text-balance');

/** A tile: a title and a line under it, checked = primary ring (outcomes, message templates). */
const tile =
  'flex min-h-11 cursor-pointer flex-col gap-1 rounded-2xl px-4 py-3 text-start shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)] has-checked:bg-tint has-checked:shadow-[inset_0_0_0_1.5px_var(--primary)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus';

/** A short square: one label centred, four in a row on wider screens (call outcomes). */
const square =
  'flex min-h-16 cursor-pointer items-center justify-center rounded-2xl px-2 py-2 text-center text-[13px] leading-5 font-medium text-balance shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)] has-checked:bg-tint has-checked:font-semibold has-checked:text-primary-text has-checked:shadow-[inset_0_0_0_1.5px_var(--primary)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus';

/** A card with a radio dot: a title and a line under it, checked = primary ring on the tint. */
const card =
  'flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 text-start shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)] has-checked:bg-tint has-checked:shadow-[inset_0_0_0_2px_var(--primary)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus';

/** One part of a segmented control: raised on the track when checked (or pressed, on a button). */
export const segment =
  'flex min-h-11 min-w-0 cursor-pointer items-center justify-center rounded-[10px] px-2 py-1.5 text-center text-sm leading-5 font-semibold text-balance text-text-2 sm:px-3 has-checked:bg-surface has-checked:text-text has-checked:shadow-panel aria-pressed:bg-surface aria-pressed:text-text aria-pressed:shadow-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus';

/** The track a segmented control's parts sit on. */
export const segmentTrack =
  'grid auto-cols-fr grid-flow-col gap-1 self-start rounded-[14px] bg-track p-1 max-sm:w-full';

const LOOKS = {
  pills: { list: 'flex flex-wrap gap-2', item: pill },
  chips: { list: 'flex flex-wrap gap-2', item: chip },
  tiles: { list: 'grid gap-2 sm:grid-cols-2', item: tile },
  /** Three tiles in one row (who a task is for). */
  trio: { list: 'grid grid-cols-3 gap-2', item: tile },
  /** Two tiles in one row (who a task is for, without the whole team). */
  duo: { list: 'grid grid-cols-2 gap-2', item: tile },
  squares: { list: 'grid grid-cols-2 gap-2 sm:grid-cols-4', item: square },
  cards: { list: 'grid gap-2.5 sm:grid-cols-2', item: card },
  segmented: { list: segmentTrack, item: segment },
};

export interface Choice<T extends string> {
  value: T;
  label: string;
  /** `tiles` and `cards` only: a line under the label. */
  hint?: string | undefined;
  /** `cards`: more under the hint (a kind of contract's services and price). */
  extra?: ReactNode;
  /** Shown but not pickable now (the hint says why). */
  disabled?: boolean | undefined;
}

/**
 * One choice out of a few, as real radio buttons drawn as pills or tiles (call outcome, when to
 * follow up, who a task is for). A fieldset named by its legend.
 */
export function ChoiceGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
  look = 'pills',
  hint,
  hideLegend = false,
  extra,
}: {
  legend: string;
  options: readonly Choice<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /**
   * `pills`: a wrapping row of short labels; `chips`: the same for longer labels, each wrapping inside; `tiles`: a grid of labelled boxes (`trio`: three in a row, `duo`: two); `cards`: tiles with
   * a radio dot; `squares`: short centred labels, four in a row; `segmented`: a few short labels
   * on one track. (A quiz's large answers: `AnswerGroup`.)
   */
  look?: keyof typeof LOOKS;
  /** Under the choices: what the pick does. */
  hint?: ReactNode;
  hideLegend?: boolean;
  /** After the last choice, in the same row: a button that picks another way (the calendar). */
  extra?: ReactNode;
}) {
  const name = useId();
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0">
      <legend className={hideLegend ? 'sr-only' : 'mb-2.5 p-0 text-sm font-semibold text-text-2'}>
        {legend}
      </legend>
      <div className={LOOKS[look].list}>
        {options.map((option) => (
          // `relative`: the hidden radio stays inside its label, so it never stretches a scrolling
          // ancestor (a phone sheet scrolled as a whole, its footer left mid-screen).
          <label
            key={option.value}
            className={`relative ${LOOKS[look].item} has-disabled:cursor-not-allowed has-disabled:opacity-50`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              disabled={option.disabled}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {look === 'pills' || look === 'chips' || look === 'segmented' || look === 'squares' ? (
              option.label
            ) : look === 'cards' ? (
              <>
                <span
                  aria-hidden="true"
                  className={`size-5 flex-none rounded-full ${
                    value === option.value
                      ? 'border-[6px] border-primary bg-surface'
                      : 'border-[1.5px] border-line-3'
                  }`}
                />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-[15px] font-bold">{option.label}</span>
                  {option.hint && (
                    <span className="text-[13px] leading-6 text-text-2">{option.hint}</span>
                  )}
                  {option.extra}
                </span>
              </>
            ) : (
              <>
                <span className="text-[15px] font-semibold">{option.label}</span>
                {option.hint && (
                  <span className="text-sm leading-6 text-text-2">{option.hint}</span>
                )}
              </>
            )}
          </label>
        ))}
        {extra}
      </div>
      {hint && <span className="text-sm leading-6 text-text-2">{hint}</span>}
    </fieldset>
  );
}

/** A checkbox drawn as a pill ("Only overdue"). */
export function TogglePill({
  label,
  checked,
  onChange,
  disabled = false,
  badge,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** A small count after the label (how many it would show), read with it. */
  badge?: string | undefined;
}) {
  return (
    <label
      className={`relative ${pill} gap-2 bg-surface ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="sr-only"
      />
      {checked && <Icon name="check" size={16} />}
      {label}
      {/* A space so the label and count read as two words (flex drops it on screen). */}
      {badge && ' '}
      {badge && (
        <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-warn-tint px-1.5 text-xs font-bold text-warn tabular-nums">
          {badge}
        </span>
      )}
    </label>
  );
}

const box =
  'w-full rounded-2xl bg-surface px-4 text-base text-text shadow-[inset_0_0_0_1px_var(--line-2)] outline-none placeholder:text-text-3 hover:shadow-[inset_0_0_0_1px_var(--line-3)] focus-visible:shadow-[inset_0_0_0_2px_var(--focus)] aria-invalid:shadow-[inset_0_0_0_1.5px_var(--danger)]';

/**
 * A labelled <select> with the field look. `inline`: label beside a pill select (toolbars);
 * `hideLabel`: the label is read by screen readers only (the row already says what it is for).
 */
export function SelectField<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  inline = false,
  hideLabel = false,
  hint,
  error,
  id: givenId,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  inline?: boolean;
  hideLabel?: boolean;
  hint?: string | undefined;
  error?: string | undefined;
  /** The select's id, to focus it from a form's check; generated when not given. */
  id?: string;
}) {
  const generatedId = useId();
  const id = givenId ?? generatedId;
  const message = error ?? hint;
  const select = (
    <div className="relative">
      <select
        id={id}
        disabled={disabled}
        value={value}
        onChange={(event) =>
          onChange(options.find((option) => option.value === event.target.value)?.value ?? value)
        }
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? `${id}-message` : undefined}
        className={
          inline
            ? 'h-11 appearance-none rounded-full bg-surface ps-4 pe-10 text-sm text-text shadow-[inset_0_0_0_1px_var(--line-2)] outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--focus)]'
            : `${box} h-12 appearance-none pe-10`
        }
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <Icon
        name="chevronDown"
        size={16}
        className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-text-2"
      />
    </div>
  );
  if (inline)
    return (
      <div className="inline-flex items-center gap-2">
        <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-sm text-text-2'}>
          {label}
        </label>
        {select}
      </div>
    );
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-sm font-semibold text-text-2'}>
        {label}
      </label>
      {select}
      {message && (
        <p
          id={`${id}-message`}
          className={`m-0 text-sm leading-6 ${error ? 'text-danger' : 'text-text-2'}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}

/** A labelled multi-line field. */
export function TextAreaField({
  label,
  hint,
  footer,
  className = '',
  ...props
}: ComponentProps<'textarea'> & { label: string; hint?: string | undefined; footer?: ReactNode }) {
  const id = useId();
  const input = (
    <textarea
      id={id}
      rows={4}
      aria-describedby={hint ? `${id}-hint` : undefined}
      className={`${box} resize-y py-3 leading-7 ${footer ? `${(props.rows ?? 4) <= 2 ? 'min-h-28' : (props.rows ?? 4) <= 3 ? 'min-h-36' : 'min-h-44'} pb-16` : ''} ${className}`}
      {...props}
    />
  );
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold text-text-2">
        {label}
      </label>
      {footer !== undefined ? (
        <div className="relative">
          {input}
          {footer && <div className="absolute inset-x-2 bottom-2">{footer}</div>}
        </div>
      ) : (
        input
      )}
      {hint && (
        <p id={`${id}-hint`} className="m-0 text-sm leading-6 text-text-2">
          {hint}
        </p>
      )}
    </div>
  );
}
