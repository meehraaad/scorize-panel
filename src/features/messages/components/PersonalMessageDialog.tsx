import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { VariablePreview } from '@/components/ui/VariableField';
import { readyVariablesQuery, type Person, type ReadyMessage } from '../api';

/**
 * A colleague's own ready message (made in their settings, offered on their customer pages
 * only), to read: only its maker changes or deletes it (Django `api/sales/v1/ready.py`).
 */
export function PersonalMessageDialog({
  message,
  owner,
  onClose,
}: {
  message: ReadyMessage;
  owner: Person;
  onClose: () => void;
}) {
  const { t } = useTranslation('messages');
  const variables = useQuery(readyVariablesQuery).data ?? [];
  return (
    <Dialog
      open
      onClose={onClose}
      title={message.title}
      subtitle={t('ready.personalOf', { name: owner.name })}
      closeLabel={t('close')}
    >
      <div className="flex flex-col gap-5">
        <Notice tone="info">{t('ready.personalNote', { name: owner.name })}</Notice>
        <section aria-label={t('detail.text')} className="flex flex-col gap-2">
          <h3 className="m-0 text-sm font-semibold text-text-2">{t('detail.text')}</h3>
          <p className="m-0 rounded-2xl bg-canvas px-4 py-3 text-[15px] leading-7 whitespace-pre-wrap">
            {message.text}
          </p>
        </section>
        <VariablePreview label={t('detail.preview')} text={message.text} variables={variables} />
      </div>
    </Dialog>
  );
}
