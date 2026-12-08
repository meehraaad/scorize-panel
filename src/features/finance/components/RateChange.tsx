import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';

/**
 * A rate's change since yesterday: an arrow and the tomans, green up and red down (the arrow says
 * it too, not the colour alone). `hidden`: the words are already in the button's name.
 */
export function RateChange({ change, hidden = false }: { change: number; hidden?: boolean }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const up = change > 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 tabular-nums ${up ? 'text-good' : 'text-danger'}`}
    >
      <Icon name={up ? 'arrowUp' : 'arrowDown'} size={12} />
      <span aria-hidden="true">{f.number(Math.abs(change))}</span>
      {!hidden && (
        <span className="sr-only">
          {t(up ? 'live.up' : 'live.down', { amount: f.number(Math.abs(change)) })}
        </span>
      )}
    </span>
  );
}
