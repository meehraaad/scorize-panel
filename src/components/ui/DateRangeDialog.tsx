import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { parseValue, toValue } from '@/lib/calendar';
import { Calendar } from './DatePicker';

/**
 * A range of days in one calendar window (a bottom sheet on phones, a card from `sm` up): the first
 * tap marks one end, the second the other. Lazy: `PeriodFilter` loads it on the first open.
 */
export default function DateRangeDialog({
  from,
  to,
  max,
  onPick,
  onClose,
}: {
  /** `YYYY-MM-DD`, or '' for none. */
  from: string;
  to: string;
  max?: string | undefined;
  onPick: (from: string, to: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const close = () => dialog.current?.close();
  return (
    <dialog
      ref={dialog}
      aria-label={t('datePicker.rangeLabel')}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && close()}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none rounded-t-card bg-surface p-0 text-text shadow-hero backdrop:bg-black/40 sm:m-auto sm:w-[360px] sm:rounded-card"
    >
      <Calendar
        label={t('datePicker.rangeLabel')}
        selected={parseValue(from)}
        selectedEnd={parseValue(to)}
        max={parseValue(max ?? '')}
        onPickRange={(start, end) => {
          onPick(toValue(start, false), toValue(end, false));
          close();
        }}
        onClose={close}
      />
    </dialog>
  );
}
