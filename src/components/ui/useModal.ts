import { useLayoutEffect, useRef, type MouseEvent, type SyntheticEvent } from 'react';

/**
 * The one lifecycle of a modal native <dialog> (`Dialog`, `Sheet`, `StageDialog`): `open` shows it
 * with `showModal()` (top layer, the page behind inert, focus trapped, then returned to what opened
 * it) and closing it closes it; `onClose` runs however it closed (Esc, back gesture, close button,
 * backdrop). Its dim layer and the page's scroll lock are plain CSS (`styles/index.css`).
 *
 * `close` only reacts to the dialog's own events: a picker opened from inside it (a date picker is
 * a dialog too) hands its close event on to this one through React, and this one must stay open.
 * `backdrop`: a click on the dialog's own box (the dim area, since the content fills the rest)
 * closes it, unless `guard` (typed changes: only an explicit button closes it).
 */
export function useModal({
  open,
  onClose,
  guard = false,
  focusSelf = false,
}: {
  open: boolean;
  onClose: () => void;
  guard?: boolean;
  /** Start on the dialog itself, not its first button (a ring on a button nobody picked). */
  focusSelf?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  // Before the content's own effects (a calendar focusing its day needs the dialog already open).
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      if (focusSelf) dialog.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open, focusSelf]);

  return {
    close: () => ref.current?.close(),
    props: {
      ref,
      onClose: (event: SyntheticEvent<HTMLDialogElement>) => {
        if (event.target === event.currentTarget) onClose();
      },
      onCancel: (event: SyntheticEvent<HTMLDialogElement>) => {
        if (guard) event.preventDefault();
      },
      onClick: (event: MouseEvent<HTMLDialogElement>) => {
        if (!guard && event.target === event.currentTarget) ref.current?.close();
      },
    },
  };
}
