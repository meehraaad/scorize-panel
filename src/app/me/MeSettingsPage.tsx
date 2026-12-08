import { useInfiniteQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { Badge, SectionCard } from '@/components/ui/SectionCard';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { ChannelsCard } from '@/features/account/components/ChannelsCard';
import { NotificationRow } from '@/features/account/components/NotificationsCard';
import { accountQuery, notificationsQuery, type Notification } from '@/lib/account/api';
import { useMarkRead } from '@/lib/account/mutations';
import { logout } from '@/lib/auth/logout';
import { LOCALES, type Locale } from '@/lib/i18n/config';
import { useFormat } from '@/lib/i18n/useFormat';
import { THEME_MODES } from '@/lib/theme/theme';
import { useTheme } from '@/lib/theme/ThemeProvider';

/**
 * «اعلان‌ها و تنظیمات» (artboard «من · اعلان‌ها و تنظیمات»): my notifications, today's apart from
 * earlier ones, then where they reach me (the account's channels), the look (theme, language) and
 * the account (login and password, sign out). The rest of the settings stay on `/settings`.
 */
export default function MeSettingsPage() {
  const { t } = useTranslation('hr');
  const { data } = useSuspenseQuery(accountQuery);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-5">
      <h1 className="sr-only">{t('me.settingsTitle')}</h1>
      <Notifications />
      <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
        <ChannelsCard account={data} />
        <Look />
        <Account />
      </div>
    </div>
  );
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

function Notifications() {
  const { t } = useTranslation('account');
  const { t: tHr } = useTranslation('hr');
  const f = useFormat();
  const { data, isPending, isError, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery(notificationsQuery);
  const markRead = useMarkRead();
  const items = data?.pages.flatMap((page) => page.results) ?? [];
  const unread = data?.pages[0]?.unread ?? 0;
  const now = new Date();
  const today = items.filter((item) => sameDay(new Date(item.created_at), now));
  const earlier = items.filter((item) => !sameDay(new Date(item.created_at), now));
  const group = (title: string, rows: Notification[]) =>
    rows.length > 0 && (
      <section aria-label={title}>
        <h3 className="m-0 px-5 pt-3 pb-2 text-[13px] font-semibold text-text-2 lg:px-8">
          {title}
        </h3>
        <ul className="m-0 list-none p-0">
          {rows.map((item) => (
            <NotificationRow
              key={item.id}
              item={item}
              onOpen={() => !item.read && markRead.mutate([item.id])}
            />
          ))}
        </ul>
      </section>
    );
  return (
    <SectionCard
      id="notifications"
      title={t('notifications.title')}
      badge={unread > 0 && <Badge>{t('notifications.new', { n: f.number(unread) })}</Badge>}
      end={
        unread > 0 && (
          <Button
            variant="outline"
            disabled={markRead.isPending}
            onClick={() => markRead.mutate(undefined)}
          >
            {t('notifications.readAll')}
          </Button>
        )
      }
    >
      {isPending ? (
        <div className="px-5 pb-6 lg:px-8">
          <SkeletonRows rows={4} />
        </div>
      ) : isError ? (
        <div className="px-5 pb-6 lg:px-8">
          <Notice tone="error">{t('notifications.error')}</Notice>
        </div>
      ) : items.length === 0 ? (
        <EmptyState title={t('notifications.emptyTitle')} icon="bell">
          {t('notifications.empty')}
        </EmptyState>
      ) : (
        <div className="pb-2">
          {group(tHr('meSettings.today'), today)}
          {group(tHr('meSettings.earlier'), earlier)}
        </div>
      )}
      {hasNextPage && (
        <div className="px-5 py-4 shadow-[inset_0_1px_0_var(--hair)] lg:px-8">
          <Button
            variant="outline"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {isFetchingNextPage ? t('notifications.loading') : t('notifications.older')}
          </Button>
        </div>
      )}
    </SectionCard>
  );
}

const optionClass =
  'flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-[10px] px-3 text-sm font-semibold whitespace-nowrap text-text-2 has-checked:bg-surface has-checked:text-text has-checked:shadow-panel has-focus-visible:outline-2 has-focus-visible:outline-focus';

/** «ظاهر»: theme and language, on the spot. */
function Look() {
  const { t, i18n } = useTranslation();
  const { t: tHr } = useTranslation('hr');
  const { mode, setMode } = useTheme();
  return (
    <SectionCard id="me-look" title={tHr('meSettings.look')} size="md">
      <div className="flex flex-col gap-4 px-5 pb-5 lg:px-8">
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 text-xs text-text-2">{t('settings.theme')}</legend>
          <div className="flex gap-1 rounded-[14px] bg-track p-1">
            {THEME_MODES.map((value) => (
              <label key={value} className={optionClass}>
                <input
                  type="radio"
                  name="me-theme"
                  value={value}
                  checked={mode === value}
                  onChange={() => setMode(value)}
                  className="sr-only"
                />
                {t(`theme.${value}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 text-xs text-text-2">{t('settings.language')}</legend>
          <div className="flex gap-1 rounded-[14px] bg-track p-1">
            {(Object.keys(LOCALES) as Locale[]).map((locale) => (
              <label key={locale} className={optionClass} lang={locale}>
                <input
                  type="radio"
                  name="me-language"
                  value={locale}
                  checked={i18n.language === locale}
                  onChange={() => void i18n.changeLanguage(locale)}
                  className="sr-only"
                />
                {LOCALES[locale].nativeName}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </SectionCard>
  );
}

const rowClass =
  'flex min-h-12 w-full items-center gap-3 px-5 text-start text-[15px] font-medium shadow-[inset_0_1px_0_var(--hair)] first:shadow-none hover:bg-canvas lg:px-8';

/** «حساب»: login and password (on the account page), the rest of the settings, signing out. */
function Account() {
  const { t } = useTranslation('hr');
  const { t: tc } = useTranslation();
  return (
    <SectionCard id="me-account" title={t('meSettings.account')} size="md">
      <div className="flex flex-col pb-2">
        <Link to="/account#account-login" className={rowClass}>
          <span className="flex-1">{t('meSettings.login')}</span>
          <Icon name="chevronStart" size={14} />
        </Link>
        <Link to="/settings" className={rowClass}>
          <span className="flex-1">{t('me.moreSettings')}</span>
          <Icon name="chevronStart" size={14} />
        </Link>
        <button type="button" onClick={() => void logout()} className={`${rowClass} text-danger`}>
          <span className="flex-1">{tc('account.logout')}</span>
          <Icon name="logout" size={16} />
        </button>
      </div>
    </SectionCard>
  );
}
