import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ChannelsCard } from '@/features/account/components/ChannelsCard';
import { LoginCard } from '@/features/account/components/LoginCard';
import { NotificationsCard } from '@/features/account/components/NotificationsCard';
import { accountQuery } from '@/lib/account/api';

/**
 * «اعلان‌ها و تنظیمات»: the account's notifications, channels and login, inside «من». Phase 7 adds
 * the unread badge, today/earlier groups and theme, language and logout here.
 */
export default function SettingsPage() {
  const { t } = useTranslation('hr');
  const { data } = useSuspenseQuery(accountQuery);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-5">
      <h1 className="sr-only">{t('me.settingsTitle')}</h1>
      <NotificationsCard />
      <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
        <ChannelsCard account={data} />
        <LoginCard account={data} />
        <Link to="/settings" className="self-start text-sm font-semibold text-primary-text">
          {t('me.moreSettings')}
        </Link>
      </div>
    </div>
  );
}
