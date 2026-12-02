import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Choices';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { ApiError } from '@/lib/api/client';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import {
  ACCOUNTS_PERMISSIONS,
  ALL_ACCOUNTS_PERMISSION,
  accountsQuery,
  BANK_SMS_PERMISSION,
  devicesQuery,
  templatesQuery,
  unreadSmsQuery,
  type Currency,
  type Pairing,
  type TemplateStatus,
} from './api';
import { SideCard } from './components/AccountParts';
import { PairingCode } from './components/DevicesCard';
import { CURRENCY_TINT } from './currencyTint';
import { financeError } from './errors';
import { useFinanceFormat } from './format';
import { usePairing } from './mutations';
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
  const user = useUser();
  const { data } = useSuspenseQuery(settingsQuery);
  const mainCurrency = useMainCurrency();
  const [main, setMain] = useState(data.main_currency);
  const [changing, setChanging] = useState(false);
  const changed = main !== data.main_currency;
  const seesPhones = hasAnyPermission(user, ACCOUNTS_PERMISSIONS);
  const seesTemplates = hasAnyPermission(user, [ALL_ACCOUNTS_PERMISSION]);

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
              <RateRow
                key={rate.currency}
                rate={rate}
                main={data.main_currency}
                editable={data.can_edit}
              />
            ))}
          </ul>
        </SideCard>
        {seesPhones && <Phones />}
        {seesTemplates && <Templates />}
      </div>
    </PageStack>
  );
}

/**
 * «گوشی‌های پیامک بانک» (design board «تنظیمات»): each phone that forwards bank SMS, when it last
 * sent one and its bank, and «اتصال گوشی»: pick an account, get its one-time code here. Reconnecting
 * or revoking a phone stays on the account's own page.
 */
function Phones() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const devices = useQuery(devicesQuery);
  const accounts = useQuery(accountsQuery);
  const pairing = usePairing();
  const [picking, setPicking] = useState(false);
  const [account, setAccount] = useState('');
  const [code, setCode] = useState<Pairing | null>(null);
  // When the page opened: a phone quiet for a day since then is shown in amber.
  const [now] = useState(() => Date.now());
  if (!devices.data) return null;
  const active = devices.data.filter((device) => device.is_active);
  const pairable = (accounts.data?.results ?? []).filter(
    (item) => item.is_active && item.kind === 'account',
  );
  const day = 24 * 60 * 60 * 1000;
  const make = () =>
    pairing.mutate(
      { wallets: [Number(account)] },
      {
        onSuccess: (made) => {
          setCode(made);
          setPicking(false);
          setAccount('');
        },
        onError: (error) => toast.error(t(financeError(error))),
      },
    );
  return (
    <SideCard
      title={t('settings.phones.title')}
      action={
        pairable.length > 0 &&
        !picking &&
        !code && (
          <Button shape="rounded" onClick={() => setPicking(true)}>
            {t('settings.phones.connect')}
          </Button>
        )
      }
    >
      <p className="m-0 text-[13px] leading-6 text-text-2">{t('settings.phones.hint')}</p>
      {picking && (
        <div className="flex flex-wrap items-end gap-2 rounded-[18px] bg-canvas p-4">
          <div className="min-w-40 flex-1">
            <SelectField
              label={t('settings.phones.pickAccount')}
              value={account}
              onChange={setAccount}
              options={[
                { value: '', label: '—' },
                ...pairable.map((item) => ({ value: String(item.id), label: m.account(item) })),
              ]}
            />
          </div>
          <Button disabled={!account || pairing.isPending} onClick={make}>
            {t('settings.phones.make')}
          </Button>
          <IconButton
            icon="close"
            tone="muted"
            aria-label={t('cancel')}
            onClick={() => setPicking(false)}
          />
        </div>
      )}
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
      {code && <PairingCode pairing={code} onDone={() => setCode(null)} />}
    </SideCard>
  );
}

const TEMPLATE_TONE: Record<TemplateStatus, ChipTone> = {
  draft: 'neutral',
  active: 'good',
  archived: 'neutral',
};

/** «قالب پیامک بانک‌ها»: the messages no template read, and each template's state; the editor is
 * its own page. */
function Templates() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const user = useUser();
  const templates = useQuery(templatesQuery);
  const readsSms = hasAnyPermission(user, BANK_SMS_PERMISSION);
  const unread = useQuery({ ...unreadSmsQuery, enabled: readsSms });
  const shown = (templates.data ?? []).filter((item) => item.status !== 'archived');
  return (
    <SideCard
      title={t('settings.templates.title')}
      action={
        <Link
          to="/finance/settings/templates?template=new"
          className="inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)]"
        >
          {t('settings.templates.new')}
        </Link>
      }
    >
      {unread.data && unread.data.count > 0 && (
        <Link
          to="/finance/settings/templates"
          className="flex items-center gap-3 rounded-[16px] bg-warn-tint px-4 py-3 text-[13px] text-warn"
        >
          <span className="flex size-7 flex-none items-center justify-center rounded-full bg-amber text-[12px] font-bold text-white">
            {f.number(unread.data.count)}
          </span>
          <span className="flex-1 font-semibold">
            {t('settings.templates.unread', { n: f.number(unread.data.count) })}
          </span>
          <span className="font-bold">{t('settings.templates.teach')}</span>
        </Link>
      )}
      <ul className="m-0 flex list-none flex-col p-0">
        {shown.map((template) => (
          <li key={template.id} className="border-t border-hair first:border-t-0">
            <Link
              to={`/finance/settings/templates?template=${String(template.id)}`}
              className="flex min-h-16 items-center gap-3 py-3"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-bold">{template.name}</span>
                <span className="text-[12px] text-text-2">
                  {template.status === 'draft'
                    ? t('settings.templates.samples', { n: f.number(template.samples.length) })
                    : template.last_matched_at
                      ? t('settings.templates.read', {
                          n: f.number(template.matched_count),
                          when: f.timeAgo(template.last_matched_at),
                        })
                      : t('settings.templates.readNone', { n: f.number(template.matched_count) })}
                </span>
              </span>
              <Chip tone={TEMPLATE_TONE[template.status]} small>
                {t(`templates.status.${template.status}`)}
              </Chip>
            </Link>
          </li>
        ))}
      </ul>
    </SideCard>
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
    <li className="flex flex-col gap-3 border-t border-hair py-3">
      <div className="flex min-h-11 items-center gap-3">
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
        {editable && !open && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="min-h-11 flex-none rounded-full px-2 text-[13px] font-bold text-primary-text hover:underline"
          >
            {t('settings.rates.enterShort')}
          </button>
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
