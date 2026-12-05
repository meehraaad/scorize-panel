import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { PageStack } from '@/components/ui/PageColumns';
import { SectionNav } from '@/components/ui/SectionNav';
import { STAFF_ACCESS_PERMISSION } from '@/lib/access/api';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { OFFICE_HOURS_PERMISSIONS } from './api';
import { hrPath } from './paths';

const SECTIONS = [
  {
    id: 'phoneHours',
    to: 'phone-hours',
    permission: OFFICE_HOURS_PERMISSIONS,
    on: ON_SERVER.officeHours,
  },
  { id: 'access', to: 'access', permission: STAFF_ACCESS_PERMISSION, on: true },
] as const;

/**
 * «تنظیمات» in the HR panel: the office line's hours and the staff's access, each a sub-tab shown
 * only to the holders of its own key (the pages' own guards check it too).
 */
export default function SettingsLayout() {
  const { t } = useTranslation();
  const me = useUser();
  const sections = SECTIONS.filter(
    (section) => section.on && hasAnyPermission(me, section.permission),
  );
  return (
    <PageStack>
      {sections.length > 1 && (
        <SectionNav
          label={t('panels.hr.nav.settings')}
          sections={sections.map((section) => ({
            id: section.id,
            to: hrPath(`settings/${section.to}`),
            label: t(`panels.hr.nav.${section.id}`),
          }))}
        />
      )}
      <Outlet />
    </PageStack>
  );
}
