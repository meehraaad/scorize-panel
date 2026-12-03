import { useEffect, useRef, useState, type ChangeEvent, type ComponentProps } from 'react';
import { groupDigits, toLatinDigits } from '@/lib/text';
import { TextField } from './TextField';

type InputProps = Omit<
  ComponentProps<typeof TextField>,
  'value' | 'defaultValue' | 'onChange' | 'type' | 'inputMode' | 'latinDigits'
>;

interface AmountFieldProps extends InputProps {
  value: number | null;
  onChange: (value: number | null) => void;
  /** Digits allowed after the decimal point (a rate, a foreign amount); 0 for whole numbers. */
  decimals?: number | undefined;
}

/**
 * Whole digits kept: 15 stay exact in a JavaScript number (below 2^53), so what the field shows is
 * always what it sends. A 16th digit typed is dropped (a quadrillion tomans is far above any amount).
 */
const MAX_WHOLE_DIGITS = 15;

/** The typed text as `1234.5`: Persian/Arabic digits made Latin, the Persian decimal sign a point. */
function clean(text: string, decimals: number) {
  const latin = toLatinDigits(text).replace(/٫/g, '.');
  const [first = '', ...rest] = latin.replace(/[^\d.]/g, '').split('.');
  const whole = first.replace(/^0+(?=\d)/, '').slice(0, MAX_WHOLE_DIGITS);
  if (!decimals || rest.length === 0) return whole;
  return `${whole || '0'}.${rest.join('').slice(0, decimals)}`;
}

const show = (value: number | null, decimals: number) =>
  value === null ? '' : groupDigits(decimals ? String(value) : String(Math.trunc(value)));

/**
 * A money or rate field: any digits typed (Persian, Arabic or Latin) show as Latin digits with
 * live thousands separators, the caret staying after the digit just typed. The value is a number
 * (null when empty). Unit and limits go in `hint`, as on every other field.
 */
export function AmountField({ value, onChange, decimals = 0, ...props }: AmountFieldProps) {
  const [text, setText] = useState(() => show(value, decimals));
  const typed = useRef(value);

  // A value set from outside (a reset, a suggestion) replaces what is shown.
  useEffect(() => {
    if (value !== typed.current) {
      typed.current = value;
      setText(show(value, decimals));
    }
  }, [value, decimals]);

  function change(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const caret = input.selectionStart ?? input.value.length;
    // How many digits (and a point) stand before the caret: the caret goes back after as many.
    const before = clean(input.value.slice(0, caret), decimals).replace(/^0+(?=\d)/, '').length;
    const raw = clean(input.value, decimals);
    const next = groupDigits(raw);
    setText(next);
    const number = raw === '' ? null : Number(raw);
    typed.current = number;
    onChange(number);
    requestAnimationFrame(() => {
      if (document.activeElement !== input) return;
      let position = 0;
      for (let seen = 0; position < next.length && seen < before; position += 1)
        if (next[position] !== ',') seen += 1;
      input.setSelectionRange(position, position);
    });
  }

  return (
    <TextField
      {...props}
      inputMode={decimals ? 'decimal' : 'numeric'}
      dir="ltr"
      autoComplete="off"
      latinDigits={false}
      value={text}
      onChange={change}
    />
  );
}
