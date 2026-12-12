import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useMatch } from 'react-router';
import { SectionNav, type Section } from '@/components/ui/SectionNav';
import { ONBOARDING_PATH } from '../paths';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { unreadQuery } from '@/lib/account/api';
import { getRoles } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { PHONE_QUERY, useMediaQuery } from '@/lib/useMediaQuery';

/**
 * «من»'s one row of tabs (artboard «من»): this month, work and attendance, pay, my details and
 * notifications (with the unread count); sellers also have their sales month and call ratings, a
 * new hire their form. Phones (artboard «من · موبایل») get a segmented row that reads «این ماه |
 * کار و حضور | فیش‌ها | اعلان‌ها» and then the extras; «اطلاعات من» is reached there from «این ماه»'s
 * «اطلاعات کاری» card (the tab shows only while it is open).
 */
export function MeTabs() {
  const { t } = useTranslation();
  const user = useUser();
  const f = useFormat();
  const onInfo = useMatch('/me/info') !== null;
  const phone = useMediaQuery(PHONE_QUERY);
  const { data: unread = 0 } = useInfiniteQuery(unreadQuery);
  const count = unread > 0 ? f.number(unread) : undefined;
  const extras: Section[] = [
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
  const month: Section = { id: 'month', to: '/me', label: t('me.month'), end: true };
  const work: Section = { id: 'work', to: '/me/work', label: t('me.work') };
  const info: Section = { id: 'info', to: '/me/info', label: t('me.info') };
  const wide: Section[] = [
    month,
    work,
    { id: 'pay', to: '/me/pay', label: t('me.pay') },
    info,
    { id: 'settings', to: '/me/settings', label: t('me.settings'), count },
    ...extras,
  ];
  const short: Section[] = [
    month,
    work,
    { id: 'pay', to: '/me/pay', label: t('me.payShort') },
    { id: 'settings', to: '/me/settings', label: t('me.settingsShort'), count },
    ...(onInfo ? [info] : []),
    ...extras,
  ];
  return phone ? (
    <SectionNav label={t('me.nav')} sections={short} look="track" />
  ) : (
    <div className="flex justify-center">
      <SectionNav label={t('me.nav')} sections={wide} look="segmented" />
    </div>
  );
}
