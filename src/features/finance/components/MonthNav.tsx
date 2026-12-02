import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';

const ROUND =
  'flex size-11 flex-none items-center justify-center rounded-full bg-surface text-text shadow-[inset_0_0_0_1px_var(--line-2)] transition-shadow hover:shadow-[inset_0_0_0_1px_var(--line-3)] disabled:opacity-40';

/**
 * A month's name between round «ماه قبل» / «ماه بعد» buttons (design board «ماه در یک نگاه»). The
 * earlier month sits on the start side and points to it, as `WeekNav` and the date picker do; the
 * later one is off while the month is still running (`onNext` null).
 */
export function MonthNav({
  children,
  onPrevious,
  onNext,
}: {
  children: React.ReactNode;
  onPrevious: () => void;
  onNext: (() => void) | null;
}) {
  const { t } = useTranslation('finance');
  return (
    <div className="flex items-center gap-2">
      <button type="button" className={ROUND} aria-label={t('month.previous')} onClick={onPrevious}>
        <Icon name="chevronStart" size={18} />
      </button>
      {children}
      <button
        type="button"
        className={ROUND}
        aria-label={t('month.next')}
        disabled={onNext === null}
        onClick={() => onNext?.()}
      >
        <Icon name="chevronEnd" size={18} />
      </button>
    </div>
  );
}
