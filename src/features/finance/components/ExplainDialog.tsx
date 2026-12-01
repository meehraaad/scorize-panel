import { useTranslation } from 'react-i18next';
import { toast } from '@/lib/toast';
import type { Explanation } from '../api';
import { ExplainSheet } from './ExplainSheet';

/** One withdrawal's explanation from «خروجی‌ها». */
export default function ExplainDialog({ ask, onClose }: { ask: Explanation; onClose: () => void }) {
  const { t } = useTranslation('finance');
  return (
    <ExplainSheet
      key={ask.id}
      ask={ask}
      laterLabel={t('cancel')}
      onLater={onClose}
      onDone={(outcome) => {
        if (outcome === 'conflict') toast.info(t('errors.explained'));
        else toast.success(t(outcome === 'linked' ? 'explain.match.linked' : 'explain.saved'));
        onClose();
      }}
    />
  );
}
