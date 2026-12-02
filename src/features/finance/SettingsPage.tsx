import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SelectField } from '@/components/ui/Choices';
import { Chip } from '@/components/ui/Chip';
import { Notice } from '@/components/ui/Notice';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { ApiError } from '@/lib/api/client';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { ACCOUNTS_PERMISSIONS, devicesQuery, type Currency } from './api';
import { financeError } from './errors';
import { settingsQuery, type Rate } from './settingsApi';
import { useMainCurrency, useNewRate, type RateWrite } from './settingsMutations';

const CURRENCIES: readonly Currency[] = ['usd', 'eur', 'cad', 'pound', 'toman'];

/** How a rate reads best: «۱۰۵٬۰۰۰ تومان = ۱ دلار» for a smaller currency, «۱ یورو = ۱٫۰۸ دلار» for a bigger one. */
const directionOf = (rate: Rate): RateWrite['direction'] =>
  rate.per_main === null
    ? rate.currency === 'toman'
      ? 'per_main'
      : 'in_main'
    : rate.per_main >= 1
      ? 'per_main'
      : 'in_main';

/**
 * «تنظیمات مالی › ارز اصلی و نرخ‌ها» (canvas board «تنظیمات»): the currency every total and big
 * number of the finance panel is shown in, and each other currency's rate against it. Rates come
 * from tgju every 15 minutes; a manager of every account can enter the day's own rate, which the
 * month's report then uses for payments of that moment. Amounts always keep their own currency.
 */
export default function SettingsPage() {
  const { t } = useTranslation('finance');
  const { data } = useSuspenseQuery(settingsQuery);
  const mainCurrency = useMainCurrency();
  const [main, setMain] = useState(data.main_currency);
  const changed = main !== data.main_currency;

  const saveMain = () =>
    mainCurrency.mutate(main, {
      onSuccess: () => toast.success(t('settings.mainSaved')),
      onError: (error) => toast.error(t(financeError(error))),
    });

  return (
    <PageStack>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
      <Card
        aria-labelledby="currency-title"
        className="flex flex-col gap-5 p-5 lg:max-w-3xl lg:p-7"
      >
        <div className="flex flex-col gap-1">
          <h2 id="currency-title" className="m-0 font-display text-lg font-bold">
            {t('settings.currency.title')}
          </h2>
          <p className="m-0 text-sm leading-7 text-text-2">{t('settings.currency.hint')}</p>
        </div>
        {data.can_edit ? (
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-48 flex-1">
              <SelectField
                label={t('settings.currency.main')}
                value={main}
                onChange={setMain}
                options={CURRENCIES.map((value) => ({ value, label: t(`currency.${value}`) }))}
              />
            </div>
            {changed && (
              <Button onClick={saveMain} disabled={mainCurrency.isPending}>
                {t('settings.currency.save')}
              </Button>
            )}
          </div>
        ) : (
          <p className="m-0 font-semibold">
            {t('settings.currency.mainIs', { currency: t(`currency.${data.main_currency}`) })}
          </p>
        )}
        <ul aria-label={t('settings.rates.list')} className="m-0 flex list-none flex-col p-0">
          {data.rates.map((rate) => (
            <RateRow
              key={rate.currency}
              rate={rate}
              main={data.main_currency}
              editable={data.can_edit}
            />
          ))}
        </ul>
      </Card>
      <Phones />
    </PageStack>
  );
}

/**
 * «گوشی‌های پیامک بانک» (canvas board «تنظیمات»): each phone that forwards bank SMS, when it last
 * sent one and the accounts it reads. Pairing a phone and revoking one stay on the account's own
 * page (`accounts/<id>?section=phones`), where the account it is for is clear.
 */
function Phones() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const user = useUser();
  const sees = hasAnyPermission(user, ACCOUNTS_PERMISSIONS);
  const devices = useQuery({ ...devicesQuery, enabled: sees });
  // When the page opened: a phone quiet for a day since then is shown in amber.
  const [now] = useState(() => Date.now());
  if (!sees || !devices.data) return null;
  const active = devices.data.filter((device) => device.is_active);
  const day = 24 * 60 * 60 * 1000;
  return (
    <Card aria-labelledby="phones-title" className="flex flex-col gap-4 p-5 lg:max-w-3xl lg:p-7">
      <div className="flex flex-col gap-1">
        <h2 id="phones-title" className="m-0 font-display text-lg font-bold">
          {t('settings.phones.title')}
        </h2>
        <p className="m-0 text-sm leading-7 text-text-2">{t('settings.phones.hint')}</p>
      </div>
      {active.length === 0 ? (
        <p className="m-0 text-sm text-text-2">{t('settings.phones.none')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {active.map((device) => {
            const quiet =
              !device.last_seen_at || now - new Date(device.last_seen_at).getTime() > day;
            const first = device.wallets[0];
            return (
              <li
                key={device.id}
                className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 border-t border-hair py-3 first:border-t-0"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold">{device.name}</span>
                  <span className={`text-[13px] ${quiet ? 'text-warn' : 'text-good'}`}>
                    {device.last_seen_at
                      ? t('settings.phones.last', { when: f.timeAgo(device.last_seen_at) })
                      : t('settings.phones.never')}
                  </span>
                </span>
                <span className="text-sm text-text-2">
                  {f.list(device.wallets.map((wallet) => wallet.name))}
                </span>
                {first && (
                  <Link
                    to={`/finance/accounts/${String(first.id)}?section=phones`}
                    className="text-sm font-semibold text-primary-text underline-offset-4 hover:underline"
                  >
                    {t('settings.phones.manage')}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function RateRow({ rate, main, editable }: { rate: Rate; main: Currency; editable: boolean }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const newRate = useNewRate();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<number | null>(null);
  const [far, setFar] = useState(false);
  const direction = directionOf(rate);
  const name = (currency: Currency) => t(`currency.${currency}`);
  const one = f.number(1);

  const shown =
    rate.per_main === null || rate.in_main === null
      ? t('settings.rates.none')
      : direction === 'per_main'
        ? t('settings.rates.equals', {
            left: `${f.number(rate.per_main)} ${name(rate.currency)}`,
            right: `${one} ${name(main)}`,
          })
        : t('settings.rates.equals', {
            left: `${one} ${name(rate.currency)}`,
            right: `${f.number(rate.in_main)} ${name(main)}`,
          });

  const close = () => {
    setOpen(false);
    setValue(null);
    setFar(false);
  };
  const send = (confirm: boolean) => {
    if (value === null || value <= 0) return;
    newRate.mutate(
      { currency: rate.currency, rate: value, direction, confirm },
      {
        onSuccess: () => {
          toast.success(t('settings.rates.saved'));
          close();
        },
        onError: (error) => {
          if (
            error instanceof ApiError &&
            (error.body as { code?: unknown } | null)?.code === 'far'
          )
            setFar(true);
          else toast.error(t(financeError(error)));
        },
      },
    );
  };

  return (
    <li className="flex flex-col gap-3 border-t border-hair py-3 first:border-t-0">
      <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1">
        <span className="w-24 font-semibold">{name(rate.currency)}</span>
        <span className="flex-1 font-semibold">{shown}</span>
        {rate.at && (
          <span className="text-[13px] text-text-2">
            {rate.by
              ? t('settings.rates.whenBy', { when: f.timeAgo(rate.at), name: rate.by })
              : f.timeAgo(rate.at)}
          </span>
        )}
        {rate.source === 'manual' && (
          <Chip tone="info" small>
            {t('settings.rates.manual')}
          </Chip>
        )}
        {editable && !open && (
          <Button variant="outline" onClick={() => setOpen(true)}>
            {t('settings.rates.enter')}
          </Button>
        )}
      </div>
      {open && (
        <div className="flex flex-col gap-3 rounded-2xl bg-canvas p-4">
          <AmountField
            label={
              direction === 'per_main'
                ? t('settings.rates.perMain', { currency: name(rate.currency), main: name(main) })
                : t('settings.rates.inMain', { currency: name(rate.currency), main: name(main) })
            }
            value={value}
            onChange={(next) => {
              setValue(next);
              setFar(false);
            }}
            decimals={direction === 'per_main' && rate.currency === 'toman' ? 0 : 4}
          />
          {far && <Notice tone="warn">{t('settings.rates.far')}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => send(far)}
              disabled={newRate.isPending || value === null || value <= 0}
            >
              {far ? t('settings.rates.saveAnyway') : t('settings.rates.save')}
            </Button>
            <Button variant="outline" onClick={close} disabled={newRate.isPending}>
              {t('cancel')}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
