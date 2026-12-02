import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import { stepMonth, type MonthValue } from '../boardApi';
import { middleOf, thisMonth } from '../monthValue';

/**
 * The month as a pill with a calendar (design boards «تراکنش‌ها» and «دریافتنی و پرداختنی»): a
 * native select over it lists this month and the eleven before, newest first, after the `ahead`
 * months to come (receivables and payables look forward).
 */
export function MonthPill({
  value,
  current = thisMonth(),
  ahead = 0,
  onChange,
}: {
  /** The month shown. */
  value: MonthValue;
  /** The month still running: the latest one offered (choosing it clears the filter). */
  current?: MonthValue;
  /** How many months after `current` are offered too (none by default). */
  ahead?: number;
  onChange: (value: MonthValue | null) => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const months = Array.from({ length: 12 + ahead }, (_, index) =>
    stepMonth(current, ahead - index),
  );
  if (!months.includes(value)) months.push(value);
  const label = (month: MonthValue) => f.monthYear(middleOf(month));
  return (
    <label className="relative inline-flex h-11 items-center gap-2 rounded-full bg-surface px-4 text-sm font-semibold shadow-[inset_0_0_0_1px_var(--line-2)] focus-within:outline-2 focus-within:outline-focus hover:shadow-[inset_0_0_0_1px_var(--line-3)]">
      <Icon name="calendar" size={16} className="text-text-2" />
      <span>{label(value)}</span>
      <Icon name="chevronDown" size={14} className="text-text-2" />
      <select
        aria-label={t('month.pick')}
        value={value}
        onChange={(event) => onChange(event.target.value === current ? null : event.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {months.map((month) => (
          <option key={month} value={month}>
            {label(month)}
          </option>
        ))}
      </select>
    </label>
  );
}
