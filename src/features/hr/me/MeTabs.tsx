import { useTranslation } from 'react-i18next';
import { SectionNav } from '@/components/ui/SectionNav';
import { ONBOARDING_PATH } from '../paths';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { getRoles } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';

/**
 * «من»'s one row of tabs (artboard «من»): this month, work and attendance, pay, my details and
 * notifications; sellers also have their sales month and call ratings, a new hire their form.
 */
export function MeTabs() {
  const { t } = useTranslation();
  const user = useUser();
  const sections = [
    { id: 'month', to: '/me', label: t('me.month'), end: true },
    { id: 'work', to: '/me/work', label: t('me.work') },
    { id: 'pay', to: '/me/pay', label: t('me.pay') },
    { id: 'info', to: '/me/info', label: t('me.info') },
    { id: 'settings', to: '/me/settings', label: t('me.settings') },
    ...(getRoles(user).includes('sales')
      ? [
          { id: 'sales', to: '/me/sales', label: t('me.sales') },
          { id: 'call-ratings', to: '/me/call-ratings', label: t('me.callRatings') },
        ]
      : []),
    ...(ON_SERVER.hrOnboarding && user.staff?.onboarding
      ? [{ id: 'onboarding', to: ONBOARDING_PATH, label: t('me.onboarding') }]
      : []),
  ];
  return <SectionNav label={t('me.nav')} sections={sections} />;
}
