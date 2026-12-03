import { useTranslation } from 'react-i18next';
import { explanationsQuery } from '@/features/finance/api';
import { ExplainSheet } from '@/features/finance/components/ExplainSheet';
import { toast } from '@/lib/toast';
import { explanationsFlag } from '../prompts/sessionFlag';
import { usePromptQueue } from '../prompts/usePromptQueue';

/**
 * «این پول برای چه بود؟» once a session, in whatever panel the account's holder opens (canvas board
 * 5): the withdrawals of the accounts they hold, one at a time («۱ از ۲»). «بعداً» closes it for this
 * session (the bell keeps the asks); answering one shows the next, the last one closes it. Mounted by
 * `WorkspaceLayout` only when whoami counts open asks. Django: `finance/v1/me/explanations/`.
 */
export default function ExplainPrompt({
  owner,
  onClosed,
}: {
  owner: number;
  /** It closed for this session (the next popup may open). */
  onClosed: () => void;
}) {
  const { t } = useTranslation('finance');
  const queue = usePromptQueue(explanationsQuery, explanationsFlag, owner, onClosed);
  const ask = queue.item;
  if (!ask) return null;
  return (
    <ExplainSheet
      key={ask.id}
      ask={ask}
      step={queue.step}
      laterLabel={t('explain.later')}
      onLater={queue.close}
      onDone={(outcome) => {
        if (outcome === 'conflict') toast.info(t('errors.explained'));
        else if (outcome === 'linked') toast.success(t('explain.match.linked'));
        else toast.success(t(queue.last ? 'explain.saved' : 'explain.next'));
        queue.answer(ask.id, outcome === 'conflict');
      }}
    />
  );
}
