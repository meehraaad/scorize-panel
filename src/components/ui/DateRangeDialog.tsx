import { useModal } from './useModal';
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
  const modal = useModal({ open: true, onClose });
  const close = modal.close;
  return (
    <dialog
      aria-label={t('datePicker.rangeLabel')}
      {...modal.props}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none rounded-t-card bg-surface p-0 text-text shadow-hero sm:m-auto sm:w-[360px] sm:rounded-card"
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
