import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { LeadSourcesEditor } from '@/components/leads/LeadSourcesEditor';
import { PageHeader } from '@/components/ui/PageHeader';
import { SALES_MANAGER_SOURCES, managerSourcesQuery } from '@/lib/leads/sources';

/**
 * «منبع‌های لید» in the manager's settings (Django `api/sales/v1/manager/sources/`): rename any
 * source, the system's too, add new ones, archive or delete the team's. A name changes how every
 * lead of that source and the reports read; which leads a source has never changes.
 */
export default function SourcesPage() {
  const { t } = useTranslation('sales');
  const { data } = useSuspenseQuery(managerSourcesQuery);
  return (
    <>
      <PageHeader title={t('manager.sources.title')} subtitle={t('manager.sources.subtitle')} />
      <LeadSourcesEditor endpoint={SALES_MANAGER_SOURCES} sources={data} />
    </>
  );
}
