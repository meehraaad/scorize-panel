import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useMatch, useOutletContext, useParams } from 'react-router';
import { buttonClass } from '@/components/ui/buttonStyles';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageStack } from '@/components/ui/PageColumns';
import { SectionNav } from '@/components/ui/SectionNav';
import { useUser } from '@/lib/auth/session';
import { serviceTitle, type CaseService } from '@/features/supervisor/api/services';
import { CustomerWritingDesk } from './CustomerWritingDesk';
import { type CustomerWorkspace } from './api';
import { customerWorkspacePath } from './paths';

/**
 * One tab per service, except a kind whose countries all have the same owner: that kind is one
 * tab, and its countries switch under it. When owners differ, each country keeps its own tab.
 */
function deskTabs(services: CaseService[]) {
  const kinds = new Map<string, CaseService[]>();
  for (const service of services)
    kinds.set(service.kind, [...(kinds.get(service.kind) ?? []), service]);
  const tabs: CaseService[][] = [];
  for (const group of kinds.values()) {
    const owner = group[0]?.owner?.id ?? null;
    const shared =
      group.length > 1 && group.every((service) => (service.owner?.id ?? null) === owner);
    if (shared) tabs.push(group);
    else tabs.push(...group.map((service) => [service]));
  }
  return tabs;
}

export default function CustomerWorkDesk() {
  const { t } = useTranslation(['executive', 'writer']);
  const { service: active } = useParams();
  const workspace = useOutletContext<CustomerWorkspace>();
  const staff = useUser().staff?.id;
  const { services, writing, id } = workspace;
  const tabs = services.filter((service) => workspace.service_tabs.includes(service.id));
  const canReadWriting = writing.length > 0;
  // Every application of the case (an admission tab's «همه‌ی اپلای‌ها و ایمیل‌ها»).
  const allApplications = useMatch(customerWorkspacePath(id, 'desk/applications')) !== null;
  const countries = deskTabs(tabs).find((group) =>
    group.some((service) => String(service.id) === active),
  );
  return (
    <PageStack>
      {(tabs.length > 0 || canReadWriting) && (
        <nav className="customer-service-tabs" aria-label={t('workspace.serviceTabs')}>
          {deskTabs(tabs).map((group) => {
            const [first] = group;
            if (!first) return null;
            const current = group.find((service) => String(service.id) === active);
            return (
              <NavLink
                key={first.id}
                end
                to={customerWorkspacePath(id, `desk/${String((current ?? first).id)}`)}
                className={({ isActive }) => buttonClass(isActive ? 'dark' : 'outline')}
              >
                {group.length > 1 ? first.name : serviceTitle(first)}
                <span className="text-label font-normal">
                  {first.owner?.id === staff
                    ? t('customers.you')
                    : (first.owner?.name ?? t('customers.unassigned'))}
                </span>
              </NavLink>
            );
          })}
          {canReadWriting && (
            <NavLink
              end
              to={customerWorkspacePath(id, 'desk/writing')}
              className={({ isActive }) => buttonClass(isActive ? 'dark' : 'outline')}
            >
              {t('writing')}
            </NavLink>
          )}
        </nav>
      )}
      {countries && countries.length > 1 && (
        <SectionNav
          label={t('workspace.countries')}
          sections={countries.map((service) => ({
            id: String(service.id),
            to: customerWorkspacePath(id, `desk/${String(service.id)}`),
            label: service.country ?? service.name,
          }))}
        />
      )}
      {active &&
        active !== 'writing' &&
        (tabs.some((service) => String(service.id) === active) ? (
          <Outlet context={workspace} />
        ) : (
          <EmptyState variant="card">{t('workspace.serviceUnavailable')}</EmptyState>
        ))}
      {canReadWriting && active === 'writing' && <CustomerWritingDesk orders={writing} />}
      {!canReadWriting && active === 'writing' && (
        <EmptyState variant="card">{t('workspace.serviceUnavailable')}</EmptyState>
      )}
      {allApplications && workspace.case && <Outlet context={workspace} />}
      {!active && !allApplications && !tabs.length && !writing.length && workspace.case && (
        <Outlet context={workspace} />
      )}
      {!workspace.case && !tabs.length && !writing.length && (
        <EmptyState variant="card">{t('workspace.serviceUnavailable')}</EmptyState>
      )}
    </PageStack>
  );
}
