import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { PageStack } from '@/components/ui/PageColumns';
import { SectionNav } from '@/components/ui/SectionNav';
import type { IconName } from '@/components/ui/Icon';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { hasPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { MANAGER_PERMISSION } from '../api/managerPermission';
import { settingsPath } from '../paths';
import { PHONE_SECTIONS } from './phoneSections';

const GROUPS: readonly {
  id: 'tags' | 'sources' | 'pathways' | 'stages' | 'consultations' | 'phone';
  icon: IconName;
  on: boolean;
}[] = [
  { id: 'tags', icon: 'tag', on: ON_SERVER.customerTags },
  { id: 'sources', icon: 'megaphone', on: ON_SERVER.leadSourceSettings },
  { id: 'pathways', icon: 'route', on: ON_SERVER.pathwaysManagement },
  { id: 'stages', icon: 'columns', on: true },
  { id: 'consultations', icon: 'calendar', on: true },
  { id: 'phone', icon: 'phone', on: PHONE_SECTIONS.length > 0 },
];

/**
 * The manager's «تنظیمات» (round 3): what the team sets once and changes rarely, one group a part
 * of a segmented row. The phone key alone opens only the phone group, so it gets no row (its own
 * sub-tabs are enough).
 */
export default function SettingsLayout() {
  const { t } = useTranslation('sales');
  const whole = hasPermission(useUser(), MANAGER_PERMISSION);
  return (
    <PageStack>
      {whole && (
        <SectionNav
          look="segmented"
          label={t('manager.settings.nav')}
          sections={GROUPS.filter((group) => group.on).map((group) => ({
            id: group.id,
            to: settingsPath(group.id),
            label: t(`manager.settings.section.${group.id}`),
            icon: group.icon,
            end: false,
          }))}
        />
      )}
      <Outlet />
    </PageStack>
  );
}
