import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Choices';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { LazyDatePicker } from '@/components/ui/LazyDatePicker';
import { Notice } from '@/components/ui/Notice';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { ACCOUNTS_PERMISSIONS, accountsQuery, devicesQuery, type Currency } from './api';
import { SideCard } from './components/AccountParts';
import { RefreshRatesButton } from './components/RefreshRatesButton';
import { SetupLauncher } from './components/DevicesCard';
import { CURRENCY_TINT } from './currencyTint';
import { financeError } from './errors';
import { liveError } from './liveRates';
import { liveRatesQuery, settingsQuery, type Rate } from './settingsApi';
import { useMainCurrency, useRateReminder } from './settingsMutations';

const CURRENCIES: readonly Currency[] = ['usd', 'eur', 'cad', 'pound', 'toman'];

/** How a rate reads best: «۱۰۵٬۰۰۰ تومان = ۱ دلار» for a smaller currency, «۱ یورو = ۱٫۰۸ دلار» for a bigger one. */
const directionOf = (rate: Rate): 'per_main' | 'in_main' =>
  rate.per_main === null
    ? rate.currency === 'toman'
      ? 'per_main'
      : 'in_main'
    : rate.per_main >= 1
      ? 'per_main'
      : 'in_main';

/**
 * «تنظیمات مالی › ارز اصلی و نرخ‌ها» (canvas board «تنظیمات»): the currency every total and big
 * number of the finance panel is shown in (the dollar by default), and each other currency's rate
 * against it. Rates come from Navasan once a day at noon, nobody types them
 * (docs/finance/live-rates.md); a manager of every account sets the day to be reminded to renew
 * Navasan's key. The bank-SMS templates have their own tab. Amounts always keep their own currency.
 */
export default function SettingsPage() {
  const { t } = useTranslation('finance');
  const user = useUser();
  const { data } = useSuspenseQuery(settingsQuery);
  const mainCurrency = useMainCurrency();
  const [main, setMain] = useState(data.main_currency);
  const [changing, setChanging] = useState(false);
  const changed = main !== data.main_currency;
  const seesPhones = hasAnyPermission(user, ACCOUNTS_PERMISSIONS);

  const saveMain = () =>
    mainCurrency.mutate(main, {
      onSuccess: () => {
        toast.success(t('settings.mainSaved'));
        setChanging(false);
      },
      onError: (error) => toast.error(t(financeError(error))),
    });

  return (
    <PageStack>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitleBoard')} />
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <SideCard title={t('settings.currency.title')}>
          <div className="flex flex-col gap-3 rounded-[18px] bg-canvas p-4">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className={`flex size-11 flex-none items-center justify-center rounded-[14px] text-lg font-extrabold ${CURRENCY_TINT[data.main_currency]}`}
              >
                {t(`currencyMark.${data.main_currency}`, { defaultValue: '¤' })}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <strong>{t(`currency.${data.main_currency}`)}</strong>
                <span className="text-[12px] leading-5 text-text-2">
                  {t('settings.currency.mainHint')}
                </span>
              </span>
              {data.can_edit && !changing && (
                <Button variant="outline" shape="rounded" onClick={() => setChanging(true)}>
                  {t('settings.currency.change')}
                </Button>
              )}
            </div>
            {changing && (
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-40 flex-1">
                  <SelectField
                    label={t('settings.currency.main')}
                    value={main}
                    onChange={setMain}
                    options={CURRENCIES.map((value) => ({ value, label: t(`currency.${value}`) }))}
                  />
                </div>
                <Button onClick={saveMain} disabled={!changed || mainCurrency.isPending}>
                  {t('settings.currency.save')}
                </Button>
                <Button
                  variant="quiet"
                  onClick={() => {
                    setMain(data.main_currency);
                    setChanging(false);
                  }}
                >
                  {t('cancel')}
                </Button>
              </div>
            )}
          </div>
          <ul aria-label={t('settings.rates.list')} className="m-0 flex list-none flex-col p-0">
            {data.rates.map((rate) => (
              <RateRow key={rate.currency} rate={rate} main={data.main_currency} />
            ))}
          </ul>
        </SideCard>
        {data.can_edit && <RateKey remindOn={data.rate_key_remind_on ?? null} />}
        {seesPhones && <Phones />}
      </div>
    </PageStack>
  );
}

/**
 * «کلید نرخ ارز» (canvas «Finance live rates», board Details), managers of every account only:
 * Navasan's last good call and last failure, the day's refreshes left, and the day the free key
 * (three months long) should be renewed: from then on the bubble warns and a task opens.
 */
function RateKey({ remindOn }: { remindOn: string | null }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const live = useQuery(liveRatesQuery);
  const reminder = useRateReminder();
  const [day, setDay] = useState(remindOn ?? '');
  // Another manager (or this one's save) moved the date: an untouched draft follows it.
  const [shown, setShown] = useState(remindOn);
  if (remindOn !== shown) {
    setShown(remindOn);
    if (day === (shown ?? '')) setDay(remindOn ?? '');
  }
  const data = live.data;
  const error = liveError(data?.error ?? null);
  const save = () =>
    reminder.mutate(day || null, {
      onSuccess: () => toast.success(t('rateKey.saved')),
      onError: (error) => toast.error(t(financeError(error))),
    });
  return (
    <SideCard title={t('rateKey.title')} anchor="rate-key">
      {data?.status === 'not_configured' && (
        <Notice tone="warn">{t('rateKey.notConfigured')}</Notice>
      )}
      {data?.source === 'tgju' && <Notice tone="info">{t('rateKey.tgju')}</Notice>}
      {data && data.source === 'navasan' && data.status !== 'not_configured' && (
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone={data.fetched_at ? 'good' : 'neutral'}>
            {data.fetched_at
              ? t('rateKey.lastFetch', { when: f.timeAgo(data.fetched_at) })
              : t('rateKey.noFetch')}
          </Chip>
          {data.refreshes_left !== null && (
            <Chip tone="neutral">
              {t('rateKey.refreshesLeft', { n: f.number(data.refreshes_left) })}
            </Chip>
          )}
        </div>
      )}
      {data?.status === 'failing' && data.error_at && (
        <Notice tone="error">
          {t('rateKey.lastError', {
            when: f.timeAgo(data.error_at),
            reason: error ? t(`live.errors.${error}`) : t('live.failing'),
          })}
        </Notice>
      )}
      {/* Here too: before any rate is stored the header has no bubble to refresh from. */}
      {data?.can_refresh && (
        <div>
          <RefreshRatesButton data={data} />
        </div>
      )}
      <LazyDatePicker
        label={t('rateKey.remind')}
        value={day}
        onChange={setDay}
        clearable
        hint={t('rateKey.hint')}
      />
      <div>
        <Button
          onClick={save}
          disabled={reminder.isPending || day === (remindOn ?? '')}
          shape="rounded"
        >
          {t('rateKey.save')}
        </Button>
      </div>
    </SideCard>
  );
}

/**
 * «گوشی‌های پیامک بانک» (design board «تنظیمات»): each phone that forwards bank SMS, when it last
 * sent one and its bank, and «اتصال گوشی»: the setup popup, whose first step asks which account. Reconnecting
 * or revoking a phone stays on the account's own page.
 */
function Phones() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const devices = useQuery(devicesQuery);
  const accounts = useQuery(accountsQuery);
  const [setting, setSetting] = useState(false);
  // When the page opened: a phone quiet for a day since then is shown in amber.
  const [now] = useState(() => Date.now());
  if (!devices.data) return null;
  const active = devices.data.filter((device) => device.is_active);
  const pairable = (accounts.data?.results ?? []).filter(
    (item) => item.is_active && item.kind === 'account',
  );
  const day = 24 * 60 * 60 * 1000;
  return (
    <SideCard
      title={t('settings.phones.title')}
      action={
        pairable.length > 0 && (
          <Button shape="rounded" onClick={() => setSetting(true)}>
            {t('settings.phones.connect')}
          </Button>
        )
      }
    >
      <p className="m-0 text-[13px] leading-6 text-text-2">{t('settings.phones.hint')}</p>
      {active.length === 0 ? (
        <p className="m-0 text-sm text-text-2">{t('settings.phones.none')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {active.map((device) => {
            const quiet =
              !device.last_seen_at || now - new Date(device.last_seen_at).getTime() > day;
            const first = device.wallets[0];
            return (
              <li key={device.id}>
                <Link
                  to={
                    first
                      ? `/finance/accounts/${String(first.id)}`
                      : '/finance/accounts?view=accounts'
                  }
                  className="flex items-center gap-3 rounded-[18px] bg-canvas p-3.5 hover:brightness-[0.98]"
                >
                  <span
                    aria-hidden="true"
                    className="flex size-10 flex-none items-center justify-center rounded-xl bg-surface"
                  >
                    <Icon name="tablet" size={18} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-bold">{device.name}</span>
                    <span
                      className={`flex items-center gap-1.5 text-[12px] ${quiet ? 'text-warn' : 'text-good'}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`size-1.5 rounded-full ${quiet ? 'bg-warn' : 'bg-good'}`}
                      />
                      {device.last_seen_at
                        ? t('settings.phones.last', { when: f.timeAgo(device.last_seen_at) })
                        : t('settings.phones.never')}
                    </span>
                  </span>
                  <span className="max-w-32 truncate text-[12px] text-text-2">
                    {f.list(device.wallets.map((wallet) => wallet.name))}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {setting && <SetupLauncher choices={pairable} onClose={() => setSetting(false)} />}
    </SideCard>
  );
}

/** One currency's latest rate against the main one, as it reads best, and when it came. */
function RateRow({ rate, main }: { rate: Rate; main: Currency }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const name = (currency: Currency) => t(`currency.${currency}`);
  const one = f.number(1);
  const shown =
    rate.per_main === null || rate.in_main === null
      ? t('settings.rates.none')
      : directionOf(rate) === 'per_main'
        ? t('settings.rates.equals', {
            left: `${f.number(rate.per_main)} ${name(rate.currency)}`,
            right: `${one} ${name(main)}`,
          })
        : t('settings.rates.equals', {
            left: `${one} ${name(rate.currency)}`,
            right: `${f.number(rate.in_main)} ${name(main)}`,
          });

  return (
    <li className="flex min-h-11 items-center gap-3 border-t border-hair py-3">
      <span aria-hidden="true" className="w-6 flex-none text-center font-extrabold text-text-2">
        {t(`currencyMark.${rate.currency}`, { defaultValue: '¤' })}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-baseline justify-between gap-2">
          <span className="font-semibold">{name(rate.currency)}</span>
          <span className="text-[13px] font-extrabold tabular-nums">{shown}</span>
        </span>
        {rate.at && (
          <span className="text-[12px] text-text-2">
            {rate.by
              ? t('settings.rates.whenBy', { when: f.timeAgo(rate.at), name: rate.by })
              : f.timeAgo(rate.at)}
            {rate.source === 'manual' && ` · ${t('settings.rates.manual')}`}
          </span>
        )}
      </span>
    </li>
  );
}
