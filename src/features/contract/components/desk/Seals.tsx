import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import type { Seal, SealState } from './deskState';

const ICON: Record<SealState, IconName> = { done: 'check', reading: 'eye', turn: 'pen' };

/** A seal's status line: agreed (the manager's agreement is an approval) and when, or still to come. */
function useSealStatus() {
  const { t } = useTranslation('contract');
  const f = useFormat();
  return (seal: Seal) =>
    seal.state === 'done' && seal.agreedAt
      ? t(seal.party === 'manager' ? 'offer.seal.approved' : 'offer.seal.agreed', {
          date: f.dateShort(seal.agreedAt),
        })
      : t(`offer.seal.${seal.state === 'done' ? 'reading' : seal.state}`);
}

/**
 * The parties' seals under the intro (phones): one row on a fine dashed thread, each seal a soft
 * plum tint when agreed, ink on the customer's turn, a dashed ring while reading.
 */
export function HeroSeals({ seals }: { seals: Seal[] }) {
  const { t } = useTranslation('contract');
  const status = useSealStatus();
  return (
    <div className="relative border-t border-hair pt-5">
      <span
        aria-hidden="true"
        className="absolute inset-x-[16%] top-[38px] border-t border-dashed border-line-2"
      />
      <ol
        aria-label={t('offer.parties')}
        className="relative m-0 grid list-none p-0"
        style={{ gridTemplateColumns: `repeat(${String(seals.length)}, minmax(0, 1fr))` }}
      >
        {seals.map((seal) => (
          <li key={seal.party} className="flex flex-col items-center gap-1.5 text-center">
            <span
              aria-hidden="true"
              className={`flex size-9 items-center justify-center rounded-full ${
                seal.state === 'done'
                  ? 'bg-tint text-primary-text'
                  : seal.state === 'turn'
                    ? 'bg-text text-canvas'
                    : 'bg-surface text-text-2 outline outline-1 -outline-offset-1 outline-line-3 outline-dashed'
              }`}
            >
              <Icon name={ICON[seal.state]} size={15} />
            </span>
            <span className="flex flex-col">
              <span className="text-caption font-semibold">{t(`offer.party.${seal.party}`)}</span>
              <span
                className={`text-caption ${
                  seal.state === 'done' ? 'text-primary-text' : 'text-text-2'
                }`}
              >
                {status(seal)}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * The parties' seals in the side card (wide screens): one under the other on a dashed thread, with
 * each one's name and status.
 */
export function SideSeals({ seals }: { seals: Seal[] }) {
  const { t } = useTranslation('contract');
  const status = useSealStatus();
  return (
    <ol aria-label={t('offer.parties')} className="relative m-0 flex list-none flex-col p-0">
      <span
        aria-hidden="true"
        className="absolute inset-y-7 start-[23px] border-s border-dashed border-line-2"
      />
      {seals.map((seal) => (
        <li key={seal.party} className="relative flex items-center gap-3.5 py-2">
          <span
            aria-hidden="true"
            className={`flex size-12 flex-none items-center justify-center rounded-full shadow-[0_0_0_3px_var(--surface)] ${
              seal.state === 'done'
                ? 'bg-tint text-primary-text'
                : seal.state === 'turn'
                  ? 'bg-text text-canvas'
                  : 'bg-surface text-text-2 outline outline-1 -outline-offset-1 outline-line-3 outline-dashed'
            }`}
          >
            <Icon name={ICON[seal.state]} size={20} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-small font-bold">{t(`offer.party.${seal.party}`)}</span>
            {seal.name && <span className="truncate text-caption text-text-2">{seal.name}</span>}
          </span>
          <span
            className={`text-caption font-bold ${
              seal.state === 'done'
                ? 'text-primary-text'
                : seal.state === 'turn'
                  ? 'text-primary-text'
                  : 'text-text-2'
            }`}
          >
            {status(seal)}
          </span>
        </li>
      ))}
    </ol>
  );
}
