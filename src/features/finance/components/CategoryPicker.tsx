import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoiceGroup } from '@/components/ui/Choices';
import type { ExpenseCategory } from '../api';
import { COMMON_CATEGORIES, MORE_CATEGORIES } from '../categories';

/**
 * An expense's category (the explain sheet, the expense dialog): the familiar few as pills, the
 * rest behind «بیشتر» (open from the start when the value is one of them).
 */
export function CategoryPicker({
  legend,
  value,
  onChange,
  error,
}: {
  legend: string;
  value: ExpenseCategory | null;
  onChange: (value: ExpenseCategory) => void;
  error?: string | undefined;
}) {
  const { t } = useTranslation('finance');
  const [more, setMore] = useState(value !== null && !COMMON_CATEGORIES.includes(value));
  const options = [...COMMON_CATEGORIES, ...(more ? MORE_CATEGORIES : [])].map((item) => ({
    value: item,
    label: t(`category.${item}`),
  }));
  return (
    <div className="flex flex-col gap-2">
      <ChoiceGroup
        legend={legend}
        look="pills"
        value={value}
        onChange={onChange}
        options={options}
        extra={
          !more && (
            <button
              type="button"
              onClick={() => setMore(true)}
              className="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold text-primary-text hover:bg-tint focus-visible:outline-2 focus-visible:outline-focus"
            >
              {t('explain.more')}
            </button>
          )
        }
      />
      {error && (
        <p role="alert" className="m-0 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
