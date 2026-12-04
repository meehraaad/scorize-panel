import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { PageStack } from '@/components/ui/PageColumns';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { SectionCard } from '@/components/ui/SectionCard';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import {
  ACCOUNTS_PERMISSIONS,
  ALL_ACCOUNTS_PERMISSION,
  REPORTS_PERMISSION,
  accountsQuery,
  type Currency,
} from './api';
import { overviewQuery, type OverviewAccount, type OverviewData } from './boardApi';
import { HandoverCard } from './components/HandoverCard';
import { HandoverHistory } from './components/HandoverHistory';
import { HoldingCard, NetWorthHero, PricesCard } from './components/Holdings';
import { assetsQuery, netWorthQuery, type Asset } from './nextApi';
import { assetView, ASSET_VIEWS } from './pages';
import { TONE_CLASS, cardTones } from './cardTone';
import { CURRENCY_TINT } from './currencyTint';
import { useFinanceFormat } from './format';
import { MoneyRail, NeedTile, WalletCard } from './components/Wallet';
import { useBalance } from './useBalance';

const AccountDialog = lazy(() => import('./components/AccountDialog'));
const HandoverDialog = lazy(() => import('./components/HandoverDialog'));
const AddAssetDialog = lazy(() =>
  import('./components/Holdings').then((module) => ({ default: module.AddAssetDialog })),
);
const SellDialog = lazy(() =>
  import('./components/Holdings').then((module) => ({ default: module.SellDialog })),
);

/** The board's three views of «دارایی‌ها». */
type View = (typeof ASSET_VIEWS)[number];

/**
 * «حساب‌ها و صندوق‌ها» (design boards «حساب‌ها و صندوق‌ها» and «حساب‌ها · موبایل»): all the
 * company's money now, each bank account as a card (its name big; bank, number's tail, holder,
 * balance, this month's in and out, whether it agrees with the bank, its sales settings) and the
 * cash boxes by currency and holder. A gap or a handover waiting for me comes first. A card opens
 * the account's own page. Django: `overview/` (an account's holder sees their own).
 */
export default function AssetsPage() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const balance = useBalance();
  const user = useUser();
  const managesAll = hasAnyPermission(user, [ALL_ACCOUNTS_PERMISSION]);
  const seesAccounts = hasAnyPermission(user, ACCOUNTS_PERMISSIONS);
  const seesWorth = hasAnyPermission(user, [REPORTS_PERMISSION]);
  const seesHoldings = seesWorth || managesAll;
  const [params, setParams] = useSearchParams();
  const view = assetView(params.get('view'), seesAccounts, seesWorth, managesAll);
  const overview = useQuery({ ...overviewQuery, enabled: seesAccounts && view !== 'stores' });
  const data = overview.data;
  const [adding, setAdding] = useState(false);
  const [giving, setGiving] = useState(false);
  const accounts = useQuery({ ...accountsQuery, enabled: managesAll && view === 'accounts' });
  const off = (accounts.data?.results ?? []).filter((account) => !account.is_active);
  const main = data?.main_currency ?? 'usd';
  const boxes = data?.cash.holders.reduce((sum, holder) => sum + holder.boxes.length, 0) ?? 0;
  const holdings = useQuery({ ...assetsQuery, enabled: seesHoldings && view !== 'accounts' });
  const worth = useQuery({ ...netWorthQuery, enabled: seesWorth && view === 'all' });
  const [addingAsset, setAddingAsset] = useState(false);
  const [selling, setSelling] = useState<Asset | null>(null);
  const pick = (value: View) =>
    setParams(
      (current) => {
        current.set('view', value);
        return current;
      },
      { replace: true },
    );
  const tabs = seesHoldings && (
    <div
      role="group"
      aria-label={t('stores.tabs')}
      className="flex gap-1 rounded-full bg-surface p-1 shadow-[inset_0_0_0_1px_var(--hair)]"
    >
      {ASSET_VIEWS.filter(
        (value) => (value !== 'all' || seesWorth) && (value !== 'accounts' || seesAccounts),
      ).map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          onClick={() => pick(value)}
          className={`h-10 rounded-full px-4 text-sm font-semibold whitespace-nowrap ${
            view === value ? 'bg-hero text-on-hero' : 'text-text-2 hover:text-text'
          }`}
        >
          {t(`stores.tab.${value}`)}
        </button>
      ))}
    </div>
  );

  if (view !== 'accounts')
    return (
      <PageStack>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="m-0 font-display text-[26px] font-extrabold lg:text-[30px]">
            {t('stores.pageTitle')}
          </h1>
          {tabs}
          {holdings.data?.may_change ? (
            <Button onClick={() => setAddingAsset(true)}>
              <Icon name="plus" size={18} />
              {t('stores.add')}
            </Button>
          ) : (
            <span />
          )}
        </header>
        {view === 'all' && worth.data && <NetWorthHero worth={worth.data} />}
        {view === 'all' && data && (
          <AccountsSummary data={data} boxes={boxes} onAll={() => pick('accounts')} />
        )}
        <section aria-labelledby="holdings" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="holdings" className="m-0 font-display text-section font-bold">
              {t('stores.title')}
            </h2>
            <span className="text-[13px] text-text-2">{t('stores.hint')}</span>
          </div>
          {holdings.data?.missing_rates.length ? (
            <Notice tone="warn">
              {t('month.missingRates', {
                currencies: holdings.data.missing_rates
                  .map((code) => t(`currency.${code}`))
                  .join('، '),
              })}
            </Notice>
          ) : null}
          {holdings.isPending ? (
            <SkeletonRows rows={3} />
          ) : holdings.data?.results.length === 0 ? (
            <EmptyState variant="card" icon="folder">
              {t('stores.none')}
            </EmptyState>
          ) : (
            <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2 xl:grid-cols-4">
              {(holdings.data?.results ?? []).map((asset) => (
                <li key={asset.id}>
                  <HoldingCard
                    asset={asset}
                    main={holdings.data?.main_currency ?? main}
                    mayChange={holdings.data?.may_change ?? false}
                    onSell={setSelling}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
        {view === 'stores' && <PricesCard mayChange={holdings.data?.may_change ?? false} />}
        <Suspense fallback={null}>
          {addingAsset && <AddAssetDialog onClose={() => setAddingAsset(false)} />}
          {selling && <SellDialog asset={selling} onClose={() => setSelling(null)} />}
        </Suspense>
      </PageStack>
    );

  if (overview.isError) throw overview.error;
  if (!data) return <SkeletonRows rows={3} />;
  const below = data.accounts.filter((row) => row.balance < 0);
  const gaps = data.accounts.filter((row) => row.check === 'gap' && row.balance >= 0);
  const forMe = data.cash.waiting.filter((handover) => handover.may_accept);
  const onTheWay = data.cash.waiting.filter((handover) => !handover.may_accept);
  const tones = cardTones(data.accounts.map((row) => row.account));
  // Every currency in its own money: the bank accounts and the cash of each.
  const byCurrency = new Map<Currency, number>();
  for (const row of data.accounts)
    byCurrency.set(row.account.currency, (byCurrency.get(row.account.currency) ?? 0) + row.balance);
  for (const cash of data.cash.currencies)
    byCurrency.set(cash.currency, (byCurrency.get(cash.currency) ?? 0) + cash.total);
  const needs = below.length + gaps.length + forMe.length;
  return (
    <PageStack>
      {tabs && <div className="flex justify-center">{tabs}</div>}
      <section aria-labelledby="assets-total" className="flex flex-col gap-6 pt-2 lg:gap-7 lg:pt-6">
        <h1 className="sr-only">{t('assets.title')}</h1>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h2
              id="assets-total"
              className="m-0 text-[13px] font-medium text-text-2 lg:text-[15px]"
            >
              {t(managesAll ? 'assets.nowAll' : 'assets.nowMine')}
            </h2>
            <p className="m-0 text-[56px] leading-none font-extralight tracking-tight tabular-nums sm:text-[80px] lg:text-[104px]">
              {balance(data.total, main)}
            </p>
            <p className="m-0 text-[13px] text-text-2">
              {t('assets.counts', {
                accounts: f.number(data.accounts.length),
                boxes: f.number(boxes),
              })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {byCurrency.size > 1 && (
              <ul
                aria-label={t('assets.byCurrency')}
                className="m-0 flex list-none flex-wrap gap-2.5 p-0"
              >
                {[...byCurrency.entries()].map(([currency, amount]) => (
                  <li
                    key={currency}
                    className="flex min-w-[130px] flex-col gap-0.5 rounded-[18px] border border-hair bg-surface px-4 py-2.5"
                  >
                    <span className="text-[12px] text-text-2">{t(`currency.${currency}`)}</span>
                    <strong className="text-[17px] font-semibold tabular-nums">
                      {currency === 'toman'
                        ? m.short(amount < 0 ? '−' : '', Math.abs(amount), currency)
                        : balance(amount, currency)}
                    </strong>
                  </li>
                ))}
              </ul>
            )}
            {managesAll && (
              <Button variant="dark" onClick={() => setAdding(true)}>
                <Icon name="plus" size={18} />
                {t('assets.add')}
              </Button>
            )}
          </div>
        </div>
        <MoneyRail data={data} tones={tones} />
      </section>

      {data.missing_rates.length > 0 && (
        <Notice tone="warn">
          {t('month.missingRates', {
            currencies: data.missing_rates.map((code) => t(`currency.${code}`)).join('، '),
          })}
        </Notice>
      )}

      {needs > 0 && (
        <section aria-labelledby="assets-needs" className="flex flex-col gap-3.5">
          <h2 id="assets-needs" className="m-0 font-display text-section font-bold">
            {t('assets.needs')}
          </h2>
          {below.length + gaps.length > 0 && (
            <ul className="m-0 grid list-none gap-3.5 p-0 md:grid-cols-2 xl:grid-cols-3">
              {below.map((row) => (
                <li key={`below-${String(row.account.id)}`}>
                  <NeedTile
                    to={`/finance/accounts/${String(row.account.id)}`}
                    tone="danger"
                    icon="alert"
                    title={t('assets.below', { name: row.account.name })}
                    text={t('assets.belowHow', {
                      amount: m.short('', -row.balance, row.account.currency),
                    })}
                  />
                </li>
              ))}
              {gaps.map((row) => (
                <li key={`gap-${String(row.account.id)}`}>
                  <NeedTile
                    to={`/finance/accounts/${String(row.account.id)}`}
                    tone="warn"
                    icon="bank"
                    title={t('assets.gapTile', { name: row.account.name })}
                    text={t('assets.gapTileHow', {
                      amount: m.short('', Math.abs(row.difference ?? 0), row.account.currency),
                      side: t((row.difference ?? 0) >= 0 ? 'assets.more' : 'assets.less'),
                    })}
                  />
                </li>
              ))}
            </ul>
          )}
          {forMe.map((handover) => (
            <HandoverCard key={handover.id} handover={handover} strip />
          ))}
        </section>
      )}

      <section aria-labelledby="assets-banks" className="flex flex-col gap-4">
        <h2 id="assets-banks" className="m-0 font-display text-section font-bold">
          {t('assets.banks')}
        </h2>
        {data.accounts.length === 0 ? (
          <EmptyState variant="card" icon="card">
            {t('assets.noBanks')}
          </EmptyState>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(320px,1fr))] sm:gap-x-6 sm:gap-y-7">
            {data.accounts.map((row, index) => (
              <li
                key={row.account.id}
                // On a phone the cards stack like a wallet: each shows its top edge over the one before.
                className={index > 0 ? 'max-sm:-mt-[144px]' : ''}
              >
                <WalletCard
                  row={row}
                  main={main}
                  tone={TONE_CLASS[tones.get(row.account.id) ?? 'wine']}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="assets-cash" id="cash" className="flex scroll-mt-24 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="assets-cash" className="m-0 font-display text-section font-bold">
            {t('assets.cashNow')}
          </h2>
          {data.cash.give_from.length > 0 && (
            <Button variant="outline" onClick={() => setGiving(true)}>
              <Icon name="cash" size={18} />
              {t('transactions.handover')}
            </Button>
          )}
        </div>
        {data.cash.currencies.length === 0 ? (
          <EmptyState variant="card" icon="cash">
            {t('assets.noCash')}
          </EmptyState>
        ) : (
          <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">
            {data.cash.currencies.map((currency) => (
              <li key={currency.currency}>
                <CashCard data={data} currency={currency.currency} />
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 text-[13px] text-text-2">{t('assets.cashRule')}</p>
        {onTheWay.length > 0 && (
          <SectionCard id="assets-on-the-way" title={t('cash.waitingHeading')} variant="panel">
            <div className="flex flex-col gap-3">
              {onTheWay.map((handover) => (
                <HandoverCard key={handover.id} handover={handover} />
              ))}
            </div>
          </SectionCard>
        )}
        <HandoverHistory />
      </section>

      {off.length > 0 && (
        <section aria-labelledby="assets-off" className="flex flex-wrap items-center gap-2.5">
          <h2 id="assets-off" className="m-0 text-[13px] font-medium text-text-2">
            {t('assets.off')}
          </h2>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {off.map((account) => (
              <li key={account.id}>
                <Link
                  to={`/finance/accounts/${String(account.id)}`}
                  className="inline-flex min-h-11 items-center rounded-full border border-hair bg-surface px-4 text-sm text-text-2 hover:text-text"
                >
                  {account.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Suspense fallback={null}>
        {adding && <AccountDialog account={null} manager onClose={() => setAdding(false)} />}
        {giving && <HandoverDialog data={data.cash} onClose={() => setGiving(false)} />}
      </Suspense>
    </PageStack>
  );
}

/**
 * «همه»: every bank account and each currency's cash, open like the holdings below them (a tile
 * each: the account's name and balance on its card colour, the cash total on its currency's tint).
 * A tile opens the account's page; the cash ones and «همه» open the accounts view.
 */
function AccountsSummary({
  data,
  boxes,
  onAll,
}: {
  data: OverviewData;
  boxes: number;
  onAll: () => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const main = data.main_currency;
  const tones = cardTones(data.accounts.map((row) => row.account));
  return (
    <section aria-labelledby="assets-summary" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="assets-summary" className="m-0 font-display text-section font-bold">
          {t('stores.accountsRow')}
        </h2>
        <span className="flex items-baseline gap-3 text-[13px] text-text-2">
          <span>
            {t('stores.accountsRowHint', {
              accounts: f.number(data.accounts.length),
              boxes: f.number(boxes),
            })}{' '}
            · <strong className="text-text tabular-nums">≈ {m.money(data.total, main)}</strong>
          </span>
          <button
            type="button"
            onClick={onAll}
            className="inline-flex min-h-11 items-center gap-1 font-semibold text-primary-text"
          >
            {t('stores.accountsAll')}
            <Icon name="chevronEnd" size={16} />
          </button>
        </span>
      </div>
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-4">
        {data.accounts.map((row) => (
          <li key={row.account.id}>
            <Link
              to={`/finance/accounts/${String(row.account.id)}`}
              className={`flex h-full min-h-[104px] flex-col justify-between gap-2 rounded-[20px] px-4 py-3.5 text-white transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-focus ${TONE_CLASS[tones.get(row.account.id) ?? 'wine']}`}
            >
              <span className="flex items-center justify-between gap-2">
                <strong className="min-w-0 truncate text-sm font-extrabold">
                  {row.account.name}
                </strong>
                {row.check === 'gap' && (
                  <span className="flex-none">
                    <Icon name="alert" size={16} />
                    <span className="sr-only">{t('assets.check.gap')}</span>
                  </span>
                )}
              </span>
              <span className="flex flex-col">
                <strong className="text-xl leading-tight font-extrabold tabular-nums">
                  {m.money(row.balance, row.account.currency)}
                </strong>
                <span className="truncate text-[12px] text-white/75">
                  {[
                    row.account.currency !== main && row.in_main !== null
                      ? `≈ ${m.money(row.in_main, main)}`
                      : null,
                    row.account.bank || null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
            </Link>
          </li>
        ))}
        {data.cash.currencies.map((cash) => (
          <li key={`cash-${cash.currency}`}>
            <button
              type="button"
              onClick={onAll}
              className="flex h-full min-h-[104px] w-full flex-col justify-between gap-2 rounded-[20px] border border-hair bg-surface px-4 py-3.5 text-start transition-shadow hover:shadow-lg"
            >
              <span className="flex items-center gap-2">
                <span
                  className={`flex size-7 flex-none items-center justify-center rounded-lg text-sm font-extrabold ${CURRENCY_TINT[cash.currency]}`}
                  aria-hidden="true"
                >
                  {t(`currencyMark.${cash.currency}`, { defaultValue: '¤' })}
                </span>
                <strong className="min-w-0 truncate text-sm">
                  {t('assets.cashOf', { currency: t(`currency.${cash.currency}`) })}
                </strong>
              </span>
              <span className="flex flex-col">
                <strong className="text-xl leading-tight font-extrabold tabular-nums">
                  {m.money(cash.total, cash.currency)}
                </strong>
                {cash.currency !== main && cash.in_main != null && (
                  <span className="text-[12px] text-text-2 tabular-nums">
                    ≈ {m.money(cash.in_main, main)}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CashCard({
  data,
  currency,
}: {
  data: OverviewData;
  currency: OverviewAccount['account']['currency'];
}) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const total = data.cash.currencies.find((row) => row.currency === currency);
  const rows = data.cash.holders.flatMap((holder) =>
    holder.boxes
      .filter((box) => box.currency === currency && box.is_active)
      .map((box) => ({ holder, box })),
  );
  return (
    <section
      aria-label={t('assets.cashOf', { currency: t(`currency.${currency}`) })}
      className="flex h-full flex-col gap-3 rounded-[26px] border border-hair bg-surface p-5"
    >
      <div className="flex items-center gap-3 pb-1">
        <span
          className={`flex size-12 flex-none items-center justify-center rounded-2xl text-lg font-extrabold ${CURRENCY_TINT[currency]}`}
        >
          {t(`currencyMark.${currency}`, { defaultValue: '¤' })}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[13px] text-text-2">
            {t('assets.cashOf', { currency: t(`currency.${currency}`) })}
          </span>
          <strong className="text-[22px] leading-tight font-extrabold tabular-nums">
            {m.money(total?.total ?? 0, currency)}
          </strong>
          {(total?.on_the_way ?? 0) > 0 ||
          (currency !== data.main_currency && total?.in_main != null) ? (
            <span className="text-[12px] text-text-2 tabular-nums">
              {[
                currency !== data.main_currency && total?.in_main != null
                  ? `≈ ${m.money(total.in_main, data.main_currency)}`
                  : null,
                total && total.on_the_way > 0
                  ? t('assets.onTheWay', { amount: m.money(total.on_the_way, currency) })
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          ) : null}
        </span>
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {rows.map(({ holder, box }) => {
          const name = holder.holder?.name ?? t('cash.noHolder');
          return (
            <li key={box.id} className="flex items-center gap-3 border-t border-hair py-2.5">
              <Avatar name={name} size="sm" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">
                  {box.name === name ? name : `${name} · ${box.name}`}
                </span>
                {box.on_the_way > 0 && (
                  <span className="text-[12px] text-text-2">
                    {t('assets.onTheWay', { amount: m.money(box.on_the_way, currency) })}
                  </span>
                )}
              </span>
              <strong className="tabular-nums">{m.money(box.balance, currency)}</strong>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
