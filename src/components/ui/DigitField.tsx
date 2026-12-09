import type { ChangeEvent, ComponentProps } from 'react';
import { toLatinDigits } from '@/lib/text';
import { TextField } from './TextField';

type InputProps = Omit<
  ComponentProps<typeof TextField>,
  'value' | 'defaultValue' | 'onChange' | 'type' | 'inputMode' | 'latinDigits' | 'maxLength'
>;

interface DigitFieldProps extends InputProps {
  /** The digits as a string: a leading zero (a national code's) stays. */
  value: string;
  onChange: (value: string) => void;
  /** `decimal`: one point allowed (a score such as 6.5); `digits`: whole digits only. */
  mode?: 'digits' | 'decimal';
  /** At most this many digits (a national code: 10). */
  maxDigits?: number;
}

/**
 * The typed text as the field keeps it: Persian or Arabic digits made Latin, the Persian decimal
 * sign a point, and what a paste brings around the digits (spaces, half-spaces, dashes, slashes,
 * thousands separators) left out.
 */
function cleanDigits(
  text: string,
  mode: 'digits' | 'decimal' = 'digits',
  maxDigits?: number,
) {
  const latin = toLatinDigits(text).replace(/[٫]/g, '.');
  if (mode === 'digits') {
    const digits = latin.replace(/\D/g, '');
    return maxDigits ? digits.slice(0, maxDigits) : digits;
  }
  const [whole = '', ...rest] = latin.replace(/[^\d.]/g, '').split('.');
  const kept = maxDigits ? whole.slice(0, maxDigits) : whole;
  return rest.length ? `${kept}.${rest.join('')}` : kept;
}

/**
 * A field of digits that is not an amount: a national code, a number blank of the contract, a
 * language score. Any digits typed or pasted show as Latin digits at once, the caret staying after
 * the digit just typed; the value is the cleaned string (`cleanDigits`), never a number.
 */
export function DigitField({
  value,
  onChange,
  mode = 'digits',
  maxDigits,
  ...props
}: DigitFieldProps) {
  function change(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const caret = input.selectionStart ?? input.value.length;
    const before = cleanDigits(input.value.slice(0, caret), mode, maxDigits).length;
    const next = cleanDigits(input.value, mode, maxDigits);
    onChange(next);
    requestAnimationFrame(() => {
      if (document.activeElement !== input) return;
      const position = Math.min(before, input.value.length);
      input.setSelectionRange(position, position);
    });
  }

  return (
    <TextField
      {...props}
      inputMode={mode === 'decimal' ? 'decimal' : 'numeric'}
      dir="ltr"
      autoComplete="off"
      latinDigits={false}
      value={value}
      onChange={change}
    />
  );
}
