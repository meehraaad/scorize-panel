import { useId, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { useModal } from './useModal';

const sheetClass =
  'm-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-card bg-surface p-0 text-text outline-none';

/**
 * A bottom sheet (native <dialog>: focus trap, Esc and the back gesture close it), opened by its
 * owner: `open` shows it, `onClose` runs however it closes. The content renders only while open.
 * For a sheet behind its own round button, see `SheetButton`.
 */
export function Sheet({
  open,
  onClose,
  title,
  closeLabel,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  children: ReactNode;
}) {
  const modal = useModal({ open, onClose, focusSelf: true });
  const titleId = useId();
  return (
    <dialog aria-labelledby={titleId} tabIndex={-1} {...modal.props} className={sheetClass}>
      {open && (
        <SheetBody titleId={titleId} title={title} closeLabel={closeLabel} onClose={modal.close}>
          {children}
        </SheetBody>
      )}
    </dialog>
  );
}

function SheetBody({
  titleId,
  title,
  closeLabel,
  onClose,
  children,
}: {
  titleId: string;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 p-5 pb-[calc(20px+env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="m-0 font-display text-section font-bold">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="inline-flex size-11 flex-none items-center justify-center rounded-full text-text-2"
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </div>
  );
}

/**
 * A round icon button that opens a bottom sheet. For phones, where a side column doesn't fit: the
 * page shows it here instead.
 */
export function SheetButton({
  icon,
  label,
  title,
  closeLabel,
  className = '',
  children,
}: {
  icon: IconName;
  /** The button's name for screen readers ("Help and questions"). */
  label: string;
  title: string;
  closeLabel: string;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={`inline-flex size-11 flex-none items-center justify-center rounded-full bg-surface text-text shadow-[inset_0_0_0_1px_var(--line-2)] ${className}`}
      >
        <Icon name={icon} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title} closeLabel={closeLabel}>
        {children}
      </Sheet>
    </>
  );
}
