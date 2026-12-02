import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { PageStack } from '@/components/ui/PageColumns';
import { SectionCard } from '@/components/ui/SectionCard';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { ALL_ACCOUNTS_PERMISSION, accountsQuery } from './api';
import { overviewQuery, type OverviewAccount, type OverviewData } from './boardApi';
import { HandoverCard } from './components/HandoverCard';
import { HandoverHistory } from './components/HandoverHistory';
import { useFinanceFormat } from './format';

const AccountDialog = lazy(() => import('./components/AccountDialog'));
const HandoverDialog = lazy(() => import('./components/HandoverDialog'));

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
  const user = useUser();
  const { data } = useSuspenseQuery(overviewQuery);
  const managesAll = hasAnyPermission(user, [ALL_ACCOUNTS_PERMISSION]);
  const [adding, setAdding] = useState(false);
  const [giving, setGiving] = useState(false);
  const boxes = data.cash.holders.reduce((sum, holder) => sum + holder.boxes.length, 0);
  const gaps = data.accounts.filter((row) => row.check === 'gap');
  const forMe = data.cash.waiting.filter((handover) => handover.may_accept);
  const onTheWay = data.cash.waiting.filter((handover) => !handover.may_accept);
  const accounts = useQuery({ ...accountsQuery, enabled: managesAll });
  const off = (accounts.data?.results ?? []).filter((account) => !account.is_active);
  const main = data.main_currency;

  return (
    <PageStack>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 font-display text-[26px] font-extrabold lg:text-[28px]">
            {t('assets.title')}
          </h1>
          <p className="m-0 text-sm text-text-2">
            {t(managesAll ? 'assets.allNow' : 'assets.allMine')}{' '}
            <strong className="text-base text-text tabular-nums">
              ≈ {m.money(data.total, main)}
            </strong>{' '}
            ·{' '}
            {t('assets.counts', {
              accounts: f.number(data.accounts.length),
              boxes: f.number(boxes),
            })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {data.cash.give_from.length > 0 && (
            <Button variant="outline" onClick={() => setGiving(true)}>
              <Icon name="cash" size={18} />
              {t('transactions.handover')}
            </Button>
          )}
          {managesAll && (
            <Button onClick={() => setAdding(true)}>
              <Icon name="plus" size={18} />
              {t('assets.add')}
            </Button>
          )}
        </div>
      </header>

      {data.missing_rates.length > 0 && (
        <Notice tone="warn">
          {t('month.missingRates', {
            currencies: data.missing_rates.map((code) => t(`currency.${code}`)).join('، '),
          })}
        </Notice>
      )}

      {gaps.map((row) => (
        <Link
          key={row.account.id}
          to={`/finance/accounts/${String(row.account.id)}`}
          className="flex flex-wrap items-center gap-3 rounded-card border border-warn/50 bg-surface px-5 py-3.5"
        >
          <span className="flex size-9 flex-none items-center justify-center rounded-xl bg-warn-tint text-warn">
            <Icon name="alert" size={18} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <strong>
              {t('assets.gap', {
                name: row.account.name,
                amount: m.money(Math.abs(row.difference ?? 0), row.account.currency),
              })}
            </strong>
            <span className="text-sm text-text-2">
              {t('assets.gapWhy', { holder: row.holder?.name ?? t('assets.theHolder') })}
            </span>
          </span>
          <span className="text-sm font-bold text-primary-text">{t('assets.check.look')}</span>
        </Link>
      ))}

      {forMe.length > 0 && (
        <section aria-label={t('assets.waitingHandovers')} className="flex flex-col gap-3">
          {forMe.map((handover) => (
            <HandoverCard key={handover.id} handover={handover} />
          ))}
        </section>
      )}

      <section aria-labelledby="assets-banks" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="assets-banks" className="m-0 font-display text-section font-bold">
            {t('assets.banks')}
          </h2>
          <BankTotals data={data} />
        </div>
        {data.accounts.length === 0 ? (
          <EmptyState variant="card" icon="card">
            {t('assets.noBanks')}
          </EmptyState>
        ) : (
          <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2 xl:grid-cols-3">
            {data.accounts.map((row) => (
              <li key={row.account.id}>
                <BankCard row={row} main={main} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="assets-cash" id="cash" className="flex scroll-mt-24 flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="assets-cash" className="m-0 font-display text-section font-bold">
            {t('assets.cash')}
          </h2>
          <span className="text-[13px] text-text-2">{t('assets.cashRule')}</span>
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
        <section aria-labelledby="assets-off" className="flex flex-col gap-2">
          <h2 id="assets-off" className="m-0 text-sm font-bold text-text-2">
            {t('assets.off')}
          </h2>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {off.map((account) => (
              <li key={account.id}>
                <Link
                  to={`/finance/accounts/${String(account.id)}`}
                  className="inline-flex min-h-11 items-center rounded-full bg-surface px-4 text-sm text-text-2 hover:text-text"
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

function BankTotals({ data }: { data: OverviewData }) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const byCurrency = new Map<string, { total: number; main: number }>();
  for (const row of data.accounts) {
    const sum = byCurrency.get(row.account.currency) ?? { total: 0, main: 0 };
    sum.total += row.balance;
    sum.main += row.in_main ?? 0;
    byCurrency.set(row.account.currency, sum);
  }
  return (
    <span className="text-[13px] text-text-2">
      {[...byCurrency.entries()]
        .map(([currency, sum]) =>
          t('assets.sum', {
            amount: m.money(sum.total, currency as OverviewAccount['account']['currency']),
          }),
        )
        .join(' · ')}
    </span>
  );
}

function BankCard({ row, main }: { row: OverviewAccount; main: OverviewData['main_currency'] }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const { account } = row;
  const state =
    row.check === 'gap'
      ? t('assets.gapShort', { amount: m.money(Math.abs(row.difference ?? 0), account.currency) })
      : row.check === 'ok' && row.last_sms_at
        ? t('assets.okSince', { when: f.timeAgo(row.last_sms_at) })
        : t(`assets.check.${row.check}`);
  const tags = [
    row.sellable && t('assets.tags.sellable'),
    row.auto_settle
      ? t('assets.tags.auto', { amount: m.toman(row.auto_settle_max) })
      : t('assets.tags.manual'),
    row.phones > 0 && t('assets.tags.phones', { n: f.number(row.phones) }),
  ].filter(Boolean) as string[];
  return (
    <Link
      to={`/finance/accounts/${String(account.id)}`}
      className="flex h-full flex-col gap-4 rounded-card bg-surface p-3 transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-focus"
    >
      <div className="flex flex-col gap-4 rounded-[20px] p-5 text-on-hero shadow-luxe bg-luxe">
        <div className="flex items-start justify-between gap-3">
          <span className="flex min-w-0 flex-col">
            <strong className="truncate text-lg">{account.name}</strong>
            <span className="truncate text-[13px] text-on-luxe-2">
              {[account.bank, row.holder?.name].filter(Boolean).join(' · ')}
            </span>
          </span>
          {row.is_default && (
            <span className="rounded-full bg-on-hero/15 px-2.5 py-1 text-[12px]">
              {t('assets.default')}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-0.5">
          <strong className="text-[26px] leading-tight font-extrabold tabular-nums">
            {m.money(row.balance, account.currency)}
          </strong>
          {account.currency !== main && row.in_main !== null && (
            <span className="text-[13px] text-on-luxe-2 tabular-nums">
              ≈ {m.money(row.in_main, main)}
            </span>
          )}
        </div>
        {account.tail && (
          <span
            dir="ltr"
            className="text-end text-sm tracking-[0.18em] text-on-luxe-2 tabular-nums"
          >
            •••• {f.digits(account.tail)}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-3 px-2 pb-2">
        <span
          className={`flex items-center gap-1.5 text-[13px] ${
            row.check === 'gap'
              ? 'font-semibold text-warn'
              : row.check === 'ok'
                ? 'text-good'
                : 'text-text-2'
          }`}
        >
          <Icon
            name={row.check === 'gap' ? 'alert' : row.check === 'ok' ? 'check' : 'info'}
            size={15}
          />
          {state}
        </span>
        <dl className="m-0 grid grid-cols-2 gap-2">
          <div className="flex flex-col">
            <dt className="text-[12px] text-text-2">{t('assets.inThisMonth')}</dt>
            <dd className="m-0 font-semibold text-good tabular-nums">
              {m.money(row.in, account.currency)}
            </dd>
          </div>
          <div className="flex flex-col">
            <dt className="text-[12px] text-text-2">{t('assets.outThisMonth')}</dt>
            <dd className="m-0 font-semibold tabular-nums">{m.money(row.out, account.currency)}</dd>
          </div>
        </dl>
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {tags.map((tag) => (
            <li
              key={tag}
              className="rounded-full bg-neutral-tint px-2.5 py-1 text-[12px] text-neutral"
            >
              {tag}
            </li>
          ))}
        </ul>
      </div>
    </Link>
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
      className="flex h-full flex-col gap-3 rounded-card bg-surface p-5"
    >
      <div className="flex items-center gap-3">
        <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-good-tint font-bold text-good">
          {t(`currencyMark.${currency}`, { defaultValue: '¤' })}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <strong>{t('assets.cashOf', { currency: t(`currency.${currency}`) })}</strong>
          {total && total.on_the_way > 0 && (
            <span className="text-[12px] text-text-2">
              {t('assets.onTheWay', { amount: m.money(total.on_the_way, currency) })}
            </span>
          )}
        </span>
        <span className="flex flex-col items-end">
          <strong className="text-lg tabular-nums">{m.money(total?.total ?? 0, currency)}</strong>
          {currency !== data.main_currency && total?.in_main != null && (
            <span className="text-[12px] text-text-3 tabular-nums">
              ≈ {m.money(total.in_main, data.main_currency)}
            </span>
          )}
        </span>
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {rows.map(({ holder, box }) => {
          const name = holder.holder?.name ?? t('cash.noHolder');
          return (
            <li key={box.id} className="flex items-center gap-3 border-t border-hair py-2.5">
              <Avatar name={name} size="sm" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">{box.name}</span>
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
