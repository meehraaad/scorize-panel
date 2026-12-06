import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { PageStack } from '@/components/ui/PageColumns';
import { SectionNav } from '@/components/ui/SectionNav';
import { STAFF_ACCESS_PERMISSION } from '@/lib/access/api';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { OFFICE_HOURS_PERMISSIONS, PAY_PERMISSION } from './api';
import { hrPath } from './paths';

const SECTIONS = [
  {
    id: 'phoneHours',
    to: 'phone-hours',
    labelKey: 'panels.hr.nav.phoneHours',
    permission: OFFICE_HOURS_PERMISSIONS,
    on: ON_SERVER.officeHours,
    end: false,
  },
  {
    id: 'access',
    to: 'access',
    labelKey: 'panels.hr.nav.access',
    permission: STAFF_ACCESS_PERMISSION,
    on: true,
    end: false,
  },
  {
    id: 'plans',
    to: 'plans',
    labelKey: 'hr:pay.section.plans',
    permission: PAY_PERMISSION,
    on: true,
    end: false,
  },
  {
    id: 'rules',
    to: 'rules',
    labelKey: 'hr:pay.section.rules',
    permission: PAY_PERMISSION,
    on: true,
    end: true,
  },
  {
    id: 'writers',
    to: 'writers',
    labelKey: 'hr:pay.section.writers',
    permission: PAY_PERMISSION,
    on: true,
    end: true,
  },
  {
    id: 'pay',
    to: 'pay',
    labelKey: 'hr:pay.settings.title',
    permission: PAY_PERMISSION,
    on: true,
    end: true,
  },
] as const;

/**
 * «تنظیمات» in the HR panel: office phone hours, staff access, and payroll/KPI setup (score plans,
 * reward/penalty rules, writer rates, pay settings), each gated by its own permission.
 */
export default function SettingsLayout() {
  const { t } = useTranslation(['common', 'hr']);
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
            label: t(section.labelKey),
            end: section.end,
          }))}
        />
      )}
      <Outlet />
    </PageStack>
  );
}
