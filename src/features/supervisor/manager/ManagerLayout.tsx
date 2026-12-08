import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { PageStack } from '@/components/ui/PageColumns';
import { SectionNav } from '@/components/ui/SectionNav';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { hasPermission, MAILBOXES_PERMISSION } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { ASSIGN_PERMISSION } from '../api/handoffs';
import { managerPath, type ManagerSection } from '../paths';

/**
 * The board's five first (قراردادها · تیم · سرپرست‌ها و دامنه‌ها · وضعیت خدمت‌ها · تنظیم خدمت‌ها),
 * then the report. «پرونده‌های تیم» is «قراردادها» `?supervisor=` now (its tab stays only while
 * that page is off), and «انتقال پرونده‌ها» is «انتقال کار» on «تیم».
 */
/** `move` is only an old address now (it opens «تیم»). */
type Tab = Exclude<ManagerSection, 'move'>;

const SECTIONS: readonly { id: Tab; services?: true; oldCases?: true }[] = [
  { id: 'new' },
  { id: 'cases', oldCases: true },
  { id: 'team' },
  { id: 'scopes', services: true },
  { id: 'services', services: true },
  { id: 'kinds', services: true },
  { id: 'report' },
];

/**
 * The executive panel's management section: the supervisor manager's pages
 * (`can_assign_supervisor`: new cases and their owners, the whole team's report, every case with its supervisors, the team's
 * load, moving cases, how the services are answered, the supervisors' scopes) and the mail servers
 * (`manage_mailboxes`). Each key opens only its own tabs.
 */
export default function ManagerLayout() {
  const { t } = useTranslation('supervisor');
  const user = useUser();
  const assigns = hasPermission(user, ASSIGN_PERMISSION);
  const mail = ON_SERVER.mailServers && hasPermission(user, MAILBOXES_PERMISSION);
  const sections: Tab[] = [
    ...(assigns
      ? SECTIONS.filter(
          (section) =>
            (!section.services || ON_SERVER.clientServices) &&
            (!section.oldCases || !ON_SERVER.contractsPage),
        ).map((section) => section.id)
      : []),
    ...(mail ? (['mail'] as const) : []),
  ];
  return (
    <PageStack>
      <SectionNav
        label={t('manager.nav')}
        look="segmented"
        sections={sections.map((id) => ({
          id,
          to: managerPath(id),
          label:
            id === 'new' && ON_SERVER.contractsPage
              ? t('manager.section.contracts')
              : t(`manager.section.${id}`),
        }))}
      />
      <Outlet />
    </PageStack>
  );
}
