import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ImportDialog } from '@/features/supervisor/components/ImportDialog';

/** Application results from a CSV, as the supervisor panel's case list imported them. */
export function ResultsImport() {
  const { t } = useTranslation('supervisor');
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Icon name="upload" size={18} />
        {t('import.open')}
      </Button>
      <ImportDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
