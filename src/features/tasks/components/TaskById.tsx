import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { requestQuery } from '@/lib/tasks/changes';
import { toast } from '@/lib/toast';
import type { TasksConfig } from '../config';
import { RequestDialog } from './RequestDialog';

/**
 * The task a notification links to (`?task=`, a row of a customer's list), open with its conversation: as a request to me, one
 * I sent, or a follow-up of mine. Gone or not mine to see: a note, and the page as it is.
 */
export function TaskById({
  id,
  config,
  onClose,
}: {
  id: number;
  config: TasksConfig;
  onClose: () => void;
}) {
  const { t } = useTranslation('tasks');
  const { data, isError } = useQuery({ ...requestQuery(config.panel, id), retry: false });
  useEffect(() => {
    if (!isError) return;
    toast.error(t('requests.gone'));
    onClose();
    // Once per failure: `onClose` changes the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isError]);
  if (!data) return null;
  return (
    <RequestDialog
      id={id}
      config={config}
      // Only who does it finishes or refuses it: a sent one, or another's, is to follow and talk.
      sent={data.role === 'creator' || data.role === 'viewer'}
      followUp={data.kind !== undefined && data.kind !== 'request'}
      onClose={onClose}
    />
  );
}
