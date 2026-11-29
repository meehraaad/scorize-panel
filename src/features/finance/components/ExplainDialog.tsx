import { useTranslation } from 'react-i18next';
import { Dialog } from '@/components/ui/Dialog';
import { toast } from '@/lib/toast';
import type { Explanation } from '../api';
import { ExplainForm } from './ExplainForm';

/** One withdrawal's explanation from «خروجی‌ها» (a sheet on phones). */
export default function ExplainDialog({ ask, onClose }: { ask: Explanation; onClose: () => void }) {
  const { t } = useTranslation('finance');
  return (
    <Dialog open onClose={onClose} title={t('explain.title')} closeLabel={t('close')}>
      <ExplainForm
        ask={ask}
        laterLabel={t('cancel')}
        onLater={onClose}
        onDone={(outcome) => {
          if (outcome === 'conflict') toast.info(t('errors.explained'));
          else toast.success(t(outcome === 'linked' ? 'explain.match.linked' : 'explain.saved'));
          onClose();
        }}
      />
    </Dialog>
  );
}
