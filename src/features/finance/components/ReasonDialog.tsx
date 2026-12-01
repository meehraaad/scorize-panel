import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextAreaField } from '@/components/ui/TextField';

/**
 * Asks why before a decision that needs one (decline a receipt, put a bank deposit aside): the
 * reason, a few one-tap suggestions, and the danger button. A window of its own, so the page under
 * it doesn't move. Typed text keeps a stray tap outside from closing it.
 */
export default function ReasonDialog({
  title,
  subtitle,
  confirmLabel,
  hint,
  maxLength,
  presets = [],
  pending,
  onSubmit,
  onClose,
}: {
  title: string;
  subtitle: string;
  confirmLabel: string;
  hint: string;
  maxLength: number;
  /** One tap fills the reason with one of these. */
  presets?: readonly string[];
  pending: boolean;
  onSubmit: (reason: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation('finance');
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const empty = reason.trim() === '';

  const submit = () => {
    setTried(true);
    if (!empty) onSubmit(reason.trim());
  };

  return (
    <Dialog
      open
      onClose={onClose}
      guard={!empty}
      title={title}
      subtitle={subtitle}
      closeLabel={t('close')}
      footer={
        <>
          <Button variant="danger" disabled={pending} onClick={submit}>
            {confirmLabel}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
        </>
      }
    >
      <TextAreaField
        label={t('receipts.reason')}
        hint={hint}
        rows={4}
        maxLength={maxLength}
        value={reason}
        error={tried && empty ? t('receipts.reasonNeeded') : undefined}
        onChange={(event) => setReason(event.target.value)}
      />
      {presets.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('receipts.presets')}>
          {presets.map((preset) => (
            <Button
              key={preset}
              variant="outline"
              className="text-sm"
              aria-pressed={reason === preset}
              onClick={() => setReason(preset)}
            >
              {preset}
            </Button>
          ))}
        </div>
      )}
    </Dialog>
  );
}
