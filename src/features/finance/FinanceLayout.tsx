import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation } from 'react-router';
import { Icon } from '@/components/ui/Icon';
import { SectionNav } from '@/components/ui/SectionNav';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useSession } from '@/lib/auth/session';
import {
  ASSET_SECTIONS,
  MONTH_SECTIONS,
  OBLIGATION_SECTIONS,
  SETTINGS_SECTIONS,
  TRANSACTION_SECTIONS,
  hrefOf,
} from './pages';

const FINANCE_GROUPS = [
  { id: 'month', sections: MONTH_SECTIONS },
  { id: 'transactions', sections: TRANSACTION_SECTIONS },
  { id: 'obligations', sections: OBLIGATION_SECTIONS },
  { id: 'assets', sections: ASSET_SECTIONS },
  { id: 'settings', sections: SETTINGS_SECTIONS },
] as const;

/**
 * The tabs of one finance menu item (finance panel redesign): «دارایی‌ها» (accounts and cash, and
 * the flow against the banks) and «تنظیمات» (currency and rates, SMS templates); the other items are
 * one page each. The group is the one holding the page open; only the tabs the person may open are
 * shown, and none when one is left. One account's own page (`accounts/<id>`) has none.
 */
export default function FinanceLayout() {
  const { t } = useTranslation('finance');
  const user = useSession();
  const { pathname } = useLocation();
  const here = pathname.replace(/\/+$/, '');
  const group =
    FINANCE_GROUPS.find((item) => item.sections.some((section) => hrefOf(section) === here)) ??
    FINANCE_GROUPS[0];
  const shown = group.sections.filter(
    (section) => user && hasAnyPermission(user, section.permission),
  );
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      {shown.length > 1 && (
        <SectionNav
          label={t(`sections.${group.id}`)}
          sections={shown.map((section) => ({
            id: section.id,
            to: hrefOf(section),
            label: t(`sections.${section.id}`),
          }))}
        />
      )}
      <Outlet />
    </div>
  );
}

/** «تنظیمات مالی» in the account menu (the canvas: settings are reached from the account, not the menu). */
export function SettingsLink() {
  const { t } = useTranslation('finance');
  return (
    <Link
      to="/finance/settings"
      className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-start text-sm text-text hover:bg-canvas"
    >
      <Icon name="settings" />
      {t('settings.link')}
    </Link>
  );
}
