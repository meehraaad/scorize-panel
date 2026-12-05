import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ChoiceOptions, ChoicePopover } from './ChoicePopover';

const ENDS = ['contract', 'product', 'writing'] as const;
type End = (typeof ENDS)[number];
const NAMES: Record<End, string> = { contract: 'قرارداد', product: 'خرید محصول', writing: 'نگارش' };

function Picker() {
  const [value, setValue] = useState<End>('contract');
  return (
    <ChoicePopover label="پایان" text={NAMES[value]}>
      <ChoiceOptions
        label="پایان"
        options={ENDS}
        value={value}
        name={(end) => NAMES[end]}
        hint={(end) => `راهنمای ${NAMES[end]}`}
        onPick={setValue}
      />
    </ChoicePopover>
  );
}

describe('ChoicePopover', () => {
  it('opens a listbox on the picked option, moves with the arrows and closes on a pick', async () => {
    const user = userEvent.setup();
    render(<Picker />);
    const pill = screen.getByRole('button', { name: 'پایان: قرارداد' });
    expect(pill).toHaveAttribute('aria-expanded', 'false');
    await user.click(pill);
    expect(pill).toHaveAttribute('aria-expanded', 'true');
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(3);
    expect(options[0]).toHaveFocus();
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(options[1]).toHaveTextContent('راهنمای خرید محصول');
    await user.keyboard('{ArrowDown}');
    expect(options[1]).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'پایان: خرید محصول' })).toHaveFocus();
  });

  it('closes on Escape and on a tap outside, keeping the value', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Picker />
        <p>بیرون</p>
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'پایان: قرارداد' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'پایان: قرارداد' }));
    await user.click(screen.getByText('بیرون'));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'پایان: قرارداد' })).toBeInTheDocument();
  });
});
