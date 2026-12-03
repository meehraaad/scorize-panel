import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Icon, type IconName } from '@/components/ui/Icon';
import type { ExpenseCategory } from '../api';
import { COMMON_CATEGORIES, MORE_CATEGORIES } from '../categories';

/** The familiar categories' icons on the explain form's tiles (design board «فرم‌ها»). */
const CATEGORY_ICON: Partial<Record<ExpenseCategory, IconName>> = {
  rent: 'home',
  office: 'briefcase',
  marketing: 'megaphone',
  bank_fee: 'card',
  refund: 'retry',
  other: 'dots',
  salary: 'user',
};

/**
 * An expense's category (the explain sheet, the expense dialog): the familiar few as pills (or, on
 * the explain form, icon tiles three to a row), the rest behind «بیشتر» (open from the start when
 * the value is one of them).
 */
export function CategoryPicker({
  legend,
  value,
  onChange,
  error,
  look = 'pills',
}: {
  legend: string;
  value: ExpenseCategory | null;
  onChange: (value: ExpenseCategory) => void;
  error?: string | undefined;
  look?: 'pills' | 'icons';
}) {
  const { t } = useTranslation('finance');
  const name = useId();
  const [more, setMore] = useState(value !== null && !COMMON_CATEGORIES.includes(value));
  if (look === 'icons')
    return (
      <div className="flex flex-col gap-2">
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 text-[13px] text-text-2">{legend}</legend>
          <div className="grid grid-cols-3 gap-2.5">
            {[...COMMON_CATEGORIES, ...(more ? MORE_CATEGORIES : [])].map((item) => (
              <label
                key={item}
                className="flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[16px] px-2 py-2.5 text-center text-[13px] font-bold shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)] has-checked:bg-hero has-checked:text-on-hero has-checked:shadow-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
              >
                <input
                  type="radio"
                  name={name}
                  value={item}
                  checked={value === item}
                  onChange={() => onChange(item)}
                  className="sr-only"
                />
                <Icon name={CATEGORY_ICON[item] ?? 'folder'} size={18} />
                {t(`category.${item}`)}
              </label>
            ))}
          </div>
        </fieldset>
        {!more && (
          <button
            type="button"
            onClick={() => setMore(true)}
            className="self-start rounded-full px-2 py-2 text-sm font-semibold text-primary-text hover:underline"
          >
            {t('explain.more')}
          </button>
        )}
        {error && (
          <p role="alert" className="m-0 text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    );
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
