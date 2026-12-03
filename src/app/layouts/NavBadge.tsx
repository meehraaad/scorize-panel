import { useTranslation } from 'react-i18next';
import { useFormat } from '@/lib/i18n/useFormat';

/** A menu item's count (`NavItem.useBadge`): a small pill, read aloud as "N waiting". */
export function NavBadge({
  use,
  corner = false,
}: {
  use: () => number | undefined;
  corner?: boolean;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const count = use();
  if (!count) return null;
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-on-primary tabular-nums ${
        corner ? 'absolute end-1 -top-1' : ''
      }`}
    >
      {f.number(count > 99 ? 99 : count)}
      <span className="sr-only"> {t('header.waiting')}</span>
    </span>
  );
}
