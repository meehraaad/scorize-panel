import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '@/components/ui/Dialog';
import { explanationsQuery } from '@/features/finance/api';
import { ExplainForm } from '@/features/finance/components/ExplainForm';
import { toast } from '@/lib/toast';
import { rememberExplanationsSeen } from './seen';

/**
 * «این پول برای چه بود؟» once a session, in whatever panel the account's holder opens (canvas board
 * 5): the withdrawals of the accounts they hold, one at a time («۱ از ۲»). «بعداً» closes it for this
 * session (the bell keeps the asks); answering one shows the next, the last one closes it. Mounted by
 * `WorkspaceLayout` only when whoami counts open asks. Django: `finance/v1/me/explanations/`.
 */
export default function ExplainPrompt({ owner }: { owner: number }) {
  const { t } = useTranslation('finance');
  const { data } = useQuery(explanationsQuery);
  const [closed, setClosed] = useState(false);
  const [answered, setAnswered] = useState(0);
  const [total, setTotal] = useState<number | null>(null);
  const ask = data?.results[0];
  if (data && total === null && data.count > 0) setTotal(data.count);

  const close = () => {
    rememberExplanationsSeen(owner);
    setClosed(true);
  };

  if (closed || !ask) return null;
  return (
    <Dialog open onClose={close} title={t('explain.title')} closeLabel={t('close')}>
      <ExplainForm
        key={ask.id}
        ask={ask}
        step={{ n: answered + 1, count: Math.max(total ?? data.count, answered + 1) }}
        laterLabel={t('explain.later')}
        onLater={close}
        onDone={(outcome) => {
          const last = data.count <= 1;
          if (outcome === 'conflict') toast.info(t('errors.explained'));
          else if (outcome === 'linked') toast.success(t('explain.match.linked'));
          else toast.success(t(last ? 'explain.saved' : 'explain.next'));
          setAnswered((n) => n + 1);
          if (last) close();
        }}
      />
    </Dialog>
  );
}
