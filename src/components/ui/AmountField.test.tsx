import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { groupDigits } from '@/lib/text';
import { AmountField } from './AmountField';

let seen: number | null = null;

function Field({ decimals, start = null }: { decimals?: number; start?: number | null }) {
  const [value, setValue] = useState<number | null>(start);
  return (
    <AmountField
      label="amount"
      value={value}
      decimals={decimals}
      onChange={(next) => {
        seen = next;
        setValue(next);
      }}
    />
  );
}

describe('AmountField', () => {
  it('groups digits live and turns Persian digits into a number', async () => {
    const user = userEvent.setup();
    render(<Field />);
    const input = screen.getByLabelText('amount');
    await user.type(input, '۱۲۵۰۰۰۰');
    expect(input).toHaveValue('1,250,000');
    expect(seen).toBe(1_250_000);
  });

  it('drops letters and a typed comma, and empties to null', async () => {
    const user = userEvent.setup();
    render(<Field start={5000} />);
    const input = screen.getByLabelText('amount');
    expect(input).toHaveValue('5,000');
    await user.clear(input);
    expect(seen).toBeNull();
    await user.type(input, '1a2,3');
    expect(input).toHaveValue('123');
  });

  it('keeps decimals only when asked, with the Persian decimal sign', async () => {
    const user = userEvent.setup();
    render(<Field decimals={2} />);
    const input = screen.getByLabelText('amount');
    await user.type(input, '۱۲۳۴٫۵۶۷');
    expect(input).toHaveValue('1,234.56');
    expect(seen).toBe(1234.56);
  });

  it('never shows more digits than a number keeps exactly', async () => {
    const user = userEvent.setup();
    render(<Field />);
    const input = screen.getByLabelText('amount');
    await user.type(input, '9007199254740993');
    // The 16th digit is dropped: what is shown is exactly what is sent.
    expect(input).toHaveValue('900,719,925,474,099');
    expect(seen).toBe(900_719_925_474_099);
    expect(Number.isSafeInteger(seen)).toBe(true);
  });

  it('groups a whole and a fraction', () => {
    expect(groupDigits('1234567')).toBe('1,234,567');
    expect(groupDigits('1234.5')).toBe('1,234.5');
    expect(groupDigits('12')).toBe('12');
  });
});
