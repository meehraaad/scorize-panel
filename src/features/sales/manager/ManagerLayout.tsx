import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { PageStack } from '@/components/ui/PageColumns';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { hasPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { MANAGER_PERMISSION } from '../api/managerPermission';
import { CONTRACTS_AREA, SETTINGS_AREA, salesPath } from '../paths';
import { SectionNav } from '@/components/ui/SectionNav';

const SECTIONS = [
  { id: 'assign', to: 'manager' },
  { id: 'team', to: 'manager/team' },
  { id: 'report', to: 'manager/report' },
  { id: 'commission', to: 'manager/commission' },
  { id: 'followUps', to: 'manager/follow-ups' },
  // Contract text, the agreement desk and the customers' contracts (ContractsLayout).
  { id: 'contracts', to: CONTRACTS_AREA, end: false },
  // Tags, pathways, board stages, consultation types and the phone line (SettingsLayout).
  { id: 'settings', to: SETTINGS_AREA, end: false },
] as const;

const OFF = new Set<string>(ON_SERVER.salesReport ? [] : ['report']);

/**
 * The sales manager's section: the day-to-day tabs (lead assignment, team, the sales report,
 * commission, follow-ups), then the contracts area and the settings area (round 3).
 */
export default function ManagerLayout() {
  const { t } = useTranslation('sales');
  // The phone key alone opens only the phone settings (the route's loader sends other addresses
  // there), so it gets no row of tabs: the phone's own sub-tabs are its whole nav.
  const whole = hasPermission(useUser(), MANAGER_PERMISSION);
  return (
    <PageStack>
      {whole && (
        <SectionNav
          label={t('manager.nav')}
          sections={SECTIONS.filter((section) => !OFF.has(section.id)).map((section) => ({
            id: section.id,
            to: salesPath(section.to),
            label: t(`manager.section.${section.id}`),
            end: 'end' in section ? section.end : true,
          }))}
        />
      )}
      <Outlet />
    </PageStack>
  );
}
