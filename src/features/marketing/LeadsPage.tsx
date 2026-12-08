import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LeadImportDialog } from '@/components/leads/LeadImportDialog';
import { LeadSourcesEditor } from '@/components/leads/LeadSourcesEditor';
import { Button } from '@/components/ui/Button';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { LEADS_IMPORT_API, MARKETING_SOURCES, SOURCES_KEY, sourcesQuery } from './sourcesApi';

/** Leads after an upload change the sales pages and this list's counts. */
const REFRESH = [SOURCES_KEY, ['sales']] as const;

/**
 * Leads: the lead sources (the team adds, renames, archives and deletes its own, and renames the
 * system's) and adding leads from a CSV, as the sales manager does. Uploaded leads go to the
 * sales team's queue with the source picked here.
 */
export default function LeadsPage() {
  const { t } = useTranslation('marketing');
  const { data } = useSuspenseQuery(sourcesQuery);
  const [importing, setImporting] = useState(false);

  return (
    <PageStack>
      <PageHeader
        title={t('leads.title')}
        subtitle={t('leads.subtitle')}
        actions={<Button onClick={() => setImporting(true)}>{t('leads.import')}</Button>}
      />
      <LeadImportDialog
        open={importing}
        onClose={() => setImporting(false)}
        base={LEADS_IMPORT_API}
        sources={data}
        refresh={REFRESH}
      />
      <LeadSourcesEditor endpoint={MARKETING_SOURCES} sources={data} />
    </PageStack>
  );
}
