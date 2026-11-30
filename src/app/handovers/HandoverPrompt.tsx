import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { myHandoversQuery } from '@/features/finance/api';
import { HandoverCard } from '@/features/finance/components/HandoverCard';
import { useFormat } from '@/lib/i18n/useFormat';
import { handoversFlag } from '../prompts/sessionFlag';
import { usePromptQueue } from '../prompts/usePromptQueue';

/**
 * «پول را گرفتید؟» once a session, in whatever panel the receiver opens (canvas board 7): the cash
 * handed to them, one at a time (or, when the receiver recorded it out of their box, «پول را
 * دادید؟» to the giver). Accepting moves the money; «نگرفتم» calls it off; «بعداً» closes it for
 * this session (the bell keeps the task). Mounted by `WorkspaceLayout` only when whoami counts
 * waiting handovers, and unmounted once closed. Django: `finance/v1/me/handovers/`.
 */
export default function HandoverPrompt({
  owner,
  onClosed,
}: {
  owner: number;
  onClosed: () => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const queue = usePromptQueue(myHandoversQuery, handoversFlag, owner, onClosed);
  const handover = queue.item;
  if (!handover) return null;
  const { n, count } = queue.step;
  return (
    <Dialog
      open
      onClose={queue.close}
      title={t(handover.answer_as === 'giver' ? 'cash.prompt.giverTitle' : 'cash.prompt.title')}
      subtitle={
        count > 1
          ? t('cash.prompt.step', { n: f.number(n), count: f.number(count) })
          : t(handover.answer_as === 'giver' ? 'cash.prompt.giverSubtitle' : 'cash.prompt.subtitle')
      }
      closeLabel={t('close')}
      footer={
        <Button variant="quiet" onClick={queue.close}>
          {t('cash.prompt.later')}
        </Button>
      }
    >
      <HandoverCard
        key={handover.id}
        handover={handover}
        flat
        onDone={(outcome) => queue.answer(handover.id, outcome === 'conflict')}
      />
    </Dialog>
  );
}
