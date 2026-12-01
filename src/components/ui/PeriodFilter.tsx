import { lazy, Suspense, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormat } from '@/lib/i18n/useFormat';
import { segment, segmentTrack } from './Choices';
import { Icon } from './Icon';

const DateRangeDialog = lazy(() => import('./DateRangeDialog'));

/**
 * The periods of a report on one segmented track (today, this month…), its last part «بازهٔ دیگر»
 * opening a range calendar in a window of its own. The chosen range shows on that part, so nothing
 * is added under the bar and the page never moves. The track scrolls sideways on a narrow phone.
 */
export function PeriodFilter<T extends string>({
  label,
  options,
  value,
  onChange,
  from,
  to,
  onRange,
  max,
}: {
  label: string;
  /** The fixed periods; the range is the last part, always. */
  options: readonly { value: T; label: string }[];
  /** The picked period, or `range`. */
  value: T | 'range';
  onChange: (value: T) => void;
  /** The range's days (`YYYY-MM-DD`), '' while unset. */
  from: string;
  to: string;
  onRange: (from: string, to: string) => void;
  max?: string | undefined;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const name = useId();
  const [picking, setPicking] = useState(false);
  const ranged = value === 'range';
  const rangeLabel =
    ranged && from && to
      ? from === to
        ? f.dateShort(from)
        : t('datePicker.range', { from: f.dateShort(from), to: f.dateShort(to) })
      : t('period.other');
  return (
    <div className="max-w-full [scrollbar-width:none] overflow-x-auto">
      <div
        role="group"
        aria-label={label}
        className={`${segmentTrack} max-sm:w-max max-sm:min-w-full`}
      >
        {options.map((option) => (
          <label key={option.value} className={`relative ${segment} whitespace-nowrap`}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
        <button
          type="button"
          aria-pressed={ranged}
          aria-haspopup="dialog"
          onClick={() => setPicking(true)}
          className={`${segment} gap-2 whitespace-nowrap`}
        >
          <Icon name="calendar" size={16} />
          {rangeLabel}
        </button>
      </div>
      {picking && (
        <Suspense fallback={null}>
          <DateRangeDialog
            from={from}
            to={to}
            max={max}
            onPick={onRange}
            onClose={() => setPicking(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
