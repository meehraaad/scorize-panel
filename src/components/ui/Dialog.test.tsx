import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog';
import { Sheet } from './Sheet';

function Host({ guard = false, onClose }: { guard?: boolean; onClose: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        open
      </button>
      <Dialog
        open={open}
        guard={guard}
        onClose={() => {
          setOpen(false);
          onClose();
        }}
        title="Title"
        closeLabel="Close"
      >
        <input aria-label="field" />
      </Dialog>
    </>
  );
}

describe('the modal shell', () => {
  it('opens modal, closes by its button and tells its owner once', async () => {
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    const dialog = screen.getByRole('dialog', { name: 'Title' });
    expect(dialog).toHaveAttribute('open');
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes on a click on its own box, but not on a click inside it', async () => {
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    await userEvent.click(screen.getByLabelText('field'));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('dialog', { name: 'Title' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a guarded form ignores a stray click and Esc', async () => {
    const onClose = vi.fn();
    render(<Host guard onClose={onClose} />);
    await userEvent.click(screen.getByRole('dialog', { name: 'Title' }));
    const cancel = new Event('cancel', { cancelable: true, bubbles: false });
    screen.getByRole('dialog', { name: 'Title' }).dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a window inside it closing does not close it', async () => {
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} title="Outer" closeLabel="Close">
        <Sheet open onClose={() => undefined} title="Inner" closeLabel="Close inner">
          <p>picker</p>
        </Sheet>
      </Dialog>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Close inner' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Outer' })).toHaveAttribute('open');
  });
});
