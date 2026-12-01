import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { TextAreaField } from '@/components/ui/Choices';
import { DatePicker } from '@/components/ui/DatePicker';
import { Dialog } from '@/components/ui/Dialog';
import { SuggestField } from '@/components/ui/SuggestField';
import { documentsQuery, useRequestDocument } from '../api';
import { toast } from '@/lib/toast';

/** Asks the applicant for one more document (UploadRequiredDocument); they get an SMS. */
export function RequestDocumentDialog({
  caseId,
  open,
  onClose,
}: {
  caseId: number;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('supervisor');
  const request = useRequestDocument(caseId);
  const known = useQuery(documentsQuery(caseId)).data?.types ?? [];
  const [name, setName] = useState('');
  const [deadline, setDeadline] = useState('');
  const [note, setNote] = useState('');

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('requestDialog.title')}
      subtitle={t('requestDialog.subtitle')}
      closeLabel={t('close')}
      footer={
        <>
          <Button
            disabled={!name.trim() || request.isPending}
            onClick={() =>
              request.mutate(
                { name: name.trim(), deadline: deadline || null, note: note.trim() },
                { onError: () => toast.error(t('saveError')), onSuccess: onClose },
              )
            }
          >
            {t('requestDialog.save')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
        </>
      }
    >
      <SuggestField
        label={t('requestDialog.name')}
        placeholder={t('requestDialog.namePlaceholder')}
        listLabel={t('requestDialog.known')}
        suggestions={known.filter((one) => one.toLowerCase().includes(name.trim().toLowerCase()))}
        value={name}
        onValue={setName}
      />
      <DatePicker
        label={t('requestDialog.deadline')}
        value={deadline}
        onChange={setDeadline}
        only="future"
        clearable
      />
      <TextAreaField
        label={t('requestDialog.note')}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        rows={3}
      />
    </Dialog>
  );
}
