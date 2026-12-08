import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import type { PaneTab } from '../staffParams';

export interface Attention {
  key: string;
  kind: 'missing' | 'dispute' | 'ending';
  staff: { id: number; name: string };
  /** The KPI with no value, the KPI objected to. */
  kpi?: string;
  /** The objection's words. */
  text?: string;
  /** Days until a contract or trial ends; `trial` says which. */
  days?: number;
  trial?: boolean;
}

const LOOK: Record<Attention['kind'], { icon: IconName; tone: string; tab: PaneTab }> = {
  missing: { icon: 'alert', tone: 'bg-warn-tint text-warn', tab: 'month' },
  dispute: { icon: 'chat', tone: 'bg-info-tint text-info', tab: 'month' },
  ending: { icon: 'clock', tone: 'bg-warn-tint text-warn', tab: 'info' },
};

/**
 * «نیاز به توجه» (canvas "کارکنان"): one row per thing waiting on HR, in words, with the one
 * action that deals with it. Each opens the person's pane where it is done: a value not entered,
 * an objection to answer, a contract or trial about to end.
 */
export function AttentionList({
  items,
  onOpen,
}: {
  items: Attention[];
  onOpen: (id: number, tab: PaneTab) => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  if (items.length === 0) return null;
  return (
    <section
      aria-label={t('attention.title')}
      className="flex flex-col rounded-card bg-surface py-1 shadow-panel"
    >
      <ul className="m-0 flex list-none flex-col p-0">
        {items.map((item) => {
          const look = LOOK[item.kind];
          const name = <strong>{item.staff.name}</strong>;
          return (
            <li
              key={item.key}
              className="flex flex-wrap items-center gap-3 border-t border-hair px-5 py-2.5 first:border-t-0"
            >
              <span
                className={`grid size-9 flex-none place-items-center rounded-xl ${look.tone}`}
                aria-hidden
              >
                <Icon name={look.icon} size={18} />
              </span>
              <span className="min-w-0 flex-[1_1_240px] text-[15px] leading-7">
                {item.kind === 'missing' ? (
                  <>
                    {t('attention.missing.before', { kpi: item.kpi ?? '' })} {name}{' '}
                    {t('attention.missing.after')}
                  </>
                ) : item.kind === 'dispute' ? (
                  <>
                    {name} {t('attention.dispute', { kpi: item.kpi ?? '' })}
                    {item.text && <span dir="auto"> «{item.text}»</span>}
                  </>
                ) : (
                  <>
                    {t(item.trial ? 'attention.trial' : 'attention.contract')} {name}{' '}
                    {item.days === 0
                      ? t('attention.endsToday')
                      : t('attention.endsIn', { n: f.number(item.days ?? 0) })}
                  </>
                )}
              </span>
              <button
                type="button"
                className="min-h-11 rounded-full bg-tint px-4 text-[14px] font-bold text-primary-text hover:bg-track"
                onClick={() => onOpen(item.staff.id, look.tab)}
              >
                {t(`attention.action.${item.kind}`)}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
