import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { useFormat } from '@/lib/i18n/useFormat';
import { myHandoversQuery } from '@/features/finance/api';
import { HandoverCard } from '@/features/finance/components/HandoverCard';
import { rememberHandoversSeen } from './seen';

/**
 * «پول را گرفتید؟» once a session, in whatever panel the receiver opens (canvas board 7): the cash
 * handed to them, one at a time. Accepting moves the money; «نگرفتم» calls it off; «بعداً» closes
 * it for this session (the bell keeps the task). Mounted by `WorkspaceLayout` only when whoami
 * counts waiting handovers. Django: `finance/v1/me/handovers/`.
 */
export default function HandoverPrompt({ owner }: { owner: number }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const { data } = useQuery(myHandoversQuery);
  const [closed, setClosed] = useState(false);
  const [answered, setAnswered] = useState(0);
  const [total, setTotal] = useState<number | null>(null);
  const handover = data?.results[0];
  if (data && total === null && data.count > 0) setTotal(data.count);

  const close = () => {
    rememberHandoversSeen(owner);
    setClosed(true);
  };

  if (closed || !handover) return null;
  const count = Math.max(total ?? data.count, answered + 1);
  return (
    <Dialog
      open
      onClose={close}
      title={t('cash.prompt.title')}
      subtitle={
        count > 1
          ? t('cash.prompt.step', { n: f.number(answered + 1), count: f.number(count) })
          : t('cash.prompt.subtitle')
      }
      closeLabel={t('close')}
      footer={
        <Button variant="quiet" onClick={close}>
          {t('cash.prompt.later')}
        </Button>
      }
    >
      <HandoverCard
        key={handover.id}
        handover={handover}
        flat
        onDone={() => {
          setAnswered((n) => n + 1);
          if (data.count <= 1) close();
        }}
      />
    </Dialog>
  );
}
