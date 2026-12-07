import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SectionCard } from '@/components/ui/SectionCard';
import { paySettingsQuery } from './api';
import { PaySettingsForm } from './SettingsDialog';

/** `/hr/settings/pay`: insurance, tax brackets, penalty cap, objection days, and detailed KPI links. */
export default function PaySettingsPage() {
  const { t } = useTranslation('hr');
  const { data } = useSuspenseQuery(paySettingsQuery);
  return (
    <SectionCard id="hr-pay-settings" variant="panel" size="lg" title={t('pay.settings.title')}>
      <PaySettingsForm data={data} />
    </SectionCard>
  );
}
