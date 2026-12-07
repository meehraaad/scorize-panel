import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { ApiError } from '@/lib/api/client';
import { toast } from '@/lib/toast';
import { useCancelHandoff, type HandoffCase } from '../api';

/**
 * Cancels a new case that won't start (SV20): the contract is rejected with the reason and the lead
 * goes back to the offer stage. Refused while the prepayment is paid or its receipt in review.
 */
export function CancelHandoffDialog({
  item,
  open,
  onClose,
}: {
  item: Pick<HandoffCase, 'case' | 'name'>;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('supervisor');
  const cancel = useCancelHandoff();
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);

  const submit = () => {
    setTried(true);
    if (!reason.trim()) return;
    cancel.mutate(
      { id: item.case, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success(t('handoffs.cancel.done', { name: item.name }));
          onClose();
        },
        onError: (error) =>
          toast.error(
            error instanceof ApiError && error.status === 409
              ? t('handoffs.cancel.paid')
              : t('saveError'),
          ),
      },
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('handoffs.cancel.title', { name: item.name })}
      subtitle={t('handoffs.cancel.text')}
      closeLabel={t('close')}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button variant="danger" disabled={cancel.isPending} onClick={submit}>
            {t('handoffs.cancel.confirm', { name: item.name })}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('handoffs.cancel.keep')}
          </Button>
        </div>
      }
    >
      <TextAreaField
        label={t('handoffs.cancel.reason')}
        rows={3}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        hint={tried && !reason.trim() ? t('handoffs.cancel.reasonRequired') : undefined}
      />
    </Dialog>
  );
}
