import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSearchParams } from '@/lib/router/searchParams';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { PageStack } from '@/components/ui/PageColumns';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { ACCOUNTS_PERMISSIONS, type Currency } from './api';
import {
  monthQuery,
  overviewQuery,
  stepMonth,
  waitingQuery,
  type MonthData,
  type MonthLine,
  type OverviewData,
  type Waiting,
} from './boardApi';
import { AccountMark } from './components/AccountMark';
import { MonthNav } from './components/MonthNav';
import { middleOf } from './monthValue';
import { CLOSE_PERMISSION } from './nextApi';
import { CURRENCY_TINT } from './currencyTint';
import { useFinanceFormat } from './format';
import { settingsQuery } from './settingsApi';

/** The hero's two bars: money in and out, in the main currency. */
const BARS = [
  { side: 'in', bar: 'bg-[#7fd8a6]', dot: 'bg-[#7fd8a6]' },
  { side: 'out', bar: 'bg-hero-danger', dot: 'bg-hero-danger' },
] as const;

/** A change against the month before, as a whole percent (null: nothing to compare with). */
const changeOf = (now: number, before: number) =>
  before ? Math.round(((now - before) / Math.abs(before)) * 100) : null;

/**
 * «ماه» (design board «ماه در یک نگاه»): the month's profit in the main currency (each payment at
 * its own day's rate) against the same days of the month before, the same in each real currency,
 * where money came from and where it went, the accounts' balances and what waits for me. A currency
 * with no rate is named, never counted as 0. Django: `month/`, `overview/`, `me/waiting/`.
 */
export default function MonthPage() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const user = useUser();
  const [params, setParams] = useSearchParams();
  const month = params.get('month');
  const { data } = useSuspenseQuery(monthQuery(month));
  const seesAccounts = hasAnyPermission(user, ACCOUNTS_PERMISSIONS);
  const overview = useQuery({ ...overviewQuery, enabled: seesAccounts });
  const waiting = useQuery(waitingQuery);
  const go = (value: string | null) =>
    setParams(
      (current) => {
        if (value) current.set('month', value);
        else current.delete('month');
        return current;
      },
      { replace: true },
    );
  // The month still running: the next one hasn't started.
  const isThisMonth = data.until < data.last;
  const empty = data.income.length === 0 && data.costs.length === 0;

  return (
    <PageStack>
      <MonthHeader
        data={data}
        isThisMonth={isThisMonth}
        onPrevious={() => go(stepMonth(data.month, -1))}
        onNext={isThisMonth ? null : () => go(stepMonth(data.month, 1))}
      />
      {data.missing_rates.length > 0 && (
        <Notice tone="warn">
          {t('month.missingRates', {
            currencies: data.missing_rates.map((code) => t(`currency.${code}`)).join('، '),
          })}{' '}
          <Link
            to="/finance/settings"
            className="font-semibold text-primary-text underline-offset-4 hover:underline"
          >
            {t('month.enterRate')}
          </Link>
        </Notice>
      )}
      {data.unclosed && hasAnyPermission(user, [CLOSE_PERMISSION]) && (
        <Link
          to={`/finance/close/${data.unclosed}`}
          className="flex flex-wrap items-center gap-3 rounded-[20px] border border-amber/50 bg-surface px-5 py-4"
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-warn-tint text-warn">
            <Icon name="lock" size={18} />
          </span>
          <span className="flex-1 text-sm">
            <strong>{t('month.closeBanner', { month: f.month(middleOf(data.unclosed)) })}</strong>{' '}
            <span className="text-text-2">{t('month.closeBannerHint')}</span>
          </span>
          <span className="text-sm font-bold text-primary-text">
            {t('month.closeAction', { month: f.month(middleOf(data.unclosed)) })}
          </span>
        </Link>
      )}
      <Hero data={data} />
      {empty ? (
        <EmptyState variant="card" icon="chart" title={t('month.empty.title')}>
          {t('month.empty.text')}
        </EmptyState>
      ) : (
        <>
          <Highlights data={data} />
          <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
            <Lines
              id="month-in"
              title={t('month.in')}
              total={data.profit.in}
              currency={data.main_currency}
              lines={data.income}
              labelOf={(key) => t(`month.sources.${key}`, { defaultValue: key })}
              grows="good"
            />
            <Lines
              id="month-out"
              title={t('month.out')}
              total={data.profit.out}
              currency={data.main_currency}
              lines={data.costs}
              labelOf={(key) => t(`category.${key}`, { defaultValue: key })}
              grows="bad"
              footer={
                data.unexplained.count > 0 && (
                  <Link
                    to="/finance/transactions?tab=waiting"
                    className="flex min-h-16 items-center justify-between gap-3 rounded-[18px] bg-warn-tint px-4 text-sm text-warn"
                  >
                    <span className="flex items-center gap-2">
                      <Icon name="alert" size={18} />
                      {t('month.unexplained', {
                        n: f.number(data.unexplained.count),
                        amount: m.money(data.unexplained.amount, data.main_currency),
                      })}
                    </span>
                    <span className="font-bold">{t('month.explain')}</span>
                  </Link>
                )
              }
            />
          </div>
        </>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr] lg:gap-5">
        {seesAccounts && overview.data && <Balances data={overview.data} />}
        {waiting.data && <WaitingCard waiting={waiting.data} />}
      </div>
    </PageStack>
  );
}

function MonthHeader({
  data,
  isThisMonth,
  onPrevious,
  onNext,
}: {
  data: MonthData;
  isThisMonth: boolean;
  onPrevious: () => void;
  onNext: (() => void) | null;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const settings = useQuery(settingsQuery);
  // The toman's rate first: most of the money is in tomans.
  const rates = (settings.data?.rates ?? [])
    .filter((rate) => rate.currency !== data.main_currency)
    .sort((a, b) => Number(b.currency === 'toman') - Number(a.currency === 'toman'));
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <MonthNav onPrevious={onPrevious} onNext={onNext}>
          <h1
            className="m-0 px-1 font-display text-[26px] font-extrabold lg:text-[30px]"
            aria-live="polite"
          >
            {f.monthYear(`${data.first}T12:00:00`)}
          </h1>
        </MonthNav>
        <span className="text-sm text-text-2">
          {isThisMonth
            ? t('month.soFar', { day: f.number(data.days), days: f.number(data.month_days) })
            : t('month.whole', { days: f.number(data.month_days) })}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {rates.length > 0 && (
          <span className="text-[13px] text-text-2">
            {t('month.rates', {
              rates: rates
                .slice(0, 2)
                .map((rate) =>
                  rate.currency === 'toman' && rate.per_main
                    ? t('month.ratePer', {
                        amount: f.number(Math.round(rate.per_main)),
                        unit: t(`currency.${rate.currency}`),
                        main: t(`currency.${data.main_currency}`),
                      })
                    : rate.in_main
                      ? t('month.rateIn', {
                          amount: f.number(Math.round(rate.in_main * 100) / 100),
                          unit: t(`currency.${rate.currency}`),
                          main: t(`currency.${data.main_currency}`),
                        })
                      : null,
                )
                .filter(Boolean)
                .join(' · '),
            })}
          </span>
        )}
        <Link to="/finance/settings">
          <Chip tone="good">
            {t('settings.currency.mainIs', { currency: t(`currency.${data.main_currency}`) })}
          </Chip>
        </Link>
      </div>
    </header>
  );
}

function Hero({ data }: { data: MonthData }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const main = data.main_currency;
  const { profit } = data;
  const change = changeOf(profit.net, profit.before.net);
  const kept = profit.in > 0 ? Math.round((profit.net / profit.in) * 100) : null;
  const widest = Math.max(profit.in, profit.out, 1);
  return (
    <section
      aria-label={t('month.heroLabel', { currency: t(`currency.${main}`) })}
      className="flex flex-col gap-6 rounded-[28px] bg-money-hero p-5 text-on-hero lg:px-8 lg:py-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-6">
        <div className="flex min-w-64 flex-1 flex-col gap-3">
          <span className="text-[13px] text-on-hero-2">
            {t('month.profitLabel', { currency: t(`currency.${main}`) })}
          </span>
          <strong className="text-[40px] leading-none font-extrabold tabular-nums lg:text-[56px]">
            {m.signed(profit.net < 0 ? '−' : '+', Math.abs(profit.net), main)}
          </strong>
          <div className="flex flex-wrap gap-2">
            {change !== null && (
              <span
                className={`rounded-full px-3 py-1 text-[13px] font-semibold ${
                  change >= 0 ? 'bg-hero-raised text-good-tint' : 'bg-hero-raised text-hero-danger'
                }`}
              >
                {t(change >= 0 ? 'month.better' : 'month.worse', {
                  percent: f.number(Math.abs(change)),
                  days: f.number(data.days),
                })}
              </span>
            )}
            {kept !== null && kept >= 0 && (
              <span className="rounded-full bg-hero-raised px-3 py-1 text-[13px] text-on-hero-2">
                {t('month.kept', {
                  kept: f.number(kept),
                  currency: t(`currency.${main}`),
                })}
              </span>
            )}
          </div>
        </div>
        <dl className="m-0 flex min-w-72 flex-1 flex-col gap-4">
          {BARS.map(({ side, bar, dot }) => {
            const amount = profit[side];
            return (
              <div key={side} className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-[13px] text-on-hero-2">
                  <dt className="flex items-center gap-2">
                    <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
                    {t(`month.${side}Short`)}
                  </dt>
                  <dd className="m-0 font-bold text-on-hero tabular-nums">
                    {m.money(amount, main)}
                  </dd>
                </div>
                <div className="h-3 rounded-full bg-white/10" aria-hidden="true">
                  <div
                    className={`h-full rounded-full ${bar}`}
                    style={{ width: `${String(Math.max(2, (amount / widest) * 100))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </dl>
      </div>
      {data.currencies.length > 0 && (
        <div className="flex flex-col gap-3 border-t border-hero-line pt-4">
          <span className="text-[13px] text-on-hero-2">{t('month.real')}</span>
          <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2 lg:grid-cols-4">
            {data.currencies.map((row) => (
              <li
                key={row.currency}
                className="flex flex-col gap-2 rounded-[18px] border border-white/10 bg-white/[0.06] px-4 py-3"
              >
                <span className="flex items-baseline justify-between gap-2 text-[12px] text-on-hero-2">
                  <span>{t(`currency.${row.currency}`)}</span>
                  <span className="truncate">
                    {t('month.inOut', {
                      in: m.money(row.in, row.currency),
                      out: m.money(row.out, row.currency),
                    })}
                  </span>
                </span>
                <strong className="text-[20px] font-extrabold tabular-nums">
                  {m.signed(row.net < 0 ? '−' : '+', Math.abs(row.net), row.currency)}
                </strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

const HIGHLIGHT = {
  topIn: { icon: 'trophy', tone: 'bg-good-tint text-good' },
  growing: { icon: 'trendUp', tone: 'bg-tint text-primary-text' },
  topOut: { icon: 'userPlus', tone: 'bg-danger-tint text-danger' },
} as const;

function Highlights({ data }: { data: MonthData }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const topIn = data.income[0];
  const topOut = data.costs[0];
  const growing = [...data.income]
    .filter((line) => line.before > 0 && line.amount > line.before)
    .sort((a, b) => b.amount / b.before - a.amount / a.before)[0];
  const share = (line: MonthLine, total: number) =>
    total ? f.number(Math.round((line.amount / total) * 100)) : f.number(0);
  const cards = [
    topIn && {
      key: 'topIn',
      value: t('month.highlight.share', {
        name: t(`month.sources.${topIn.key}`, { defaultValue: topIn.key }),
        share: share(topIn, data.profit.in),
      }),
    },
    growing && {
      key: 'growing',
      value: t('month.highlight.growth', {
        name: t(`month.sources.${growing.key}`, { defaultValue: growing.key }),
        percent: f.number(changeOf(growing.amount, growing.before) ?? 0),
      }),
    },
    topOut && {
      key: 'topOut',
      value: t('month.highlight.share', {
        name: t(`category.${topOut.key}`, { defaultValue: topOut.key }),
        share: share(topOut, data.profit.out),
      }),
    },
  ].filter(Boolean) as { key: keyof typeof HIGHLIGHT; value: string }[];
  if (cards.length === 0) return null;
  return (
    <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-3">
      {cards.map((card) => (
        <li
          key={card.key}
          className="flex items-center gap-3.5 rounded-[22px] border border-hair bg-surface px-5 py-4"
        >
          <span
            className={`flex size-11 flex-none items-center justify-center rounded-[14px] ${HIGHLIGHT[card.key].tone}`}
          >
            <Icon name={HIGHLIGHT[card.key].icon} size={20} />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[12px] text-text-2">{t(`month.highlight.${card.key}`)}</span>
            <strong className="truncate text-[15px] font-bold">{card.value}</strong>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Lines({
  id,
  title,
  total,
  currency,
  lines,
  labelOf,
  grows,
  footer,
}: {
  id: string;
  title: string;
  total: number;
  currency: Currency;
  lines: MonthLine[];
  labelOf: (key: string) => string;
  /** Whether growth is good news (money in) or bad (money out). */
  grows: 'good' | 'bad';
  footer?: React.ReactNode;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const shown = lines.filter((line) => line.amount > 0 || line.real.length > 0);
  const widest = Math.max(...shown.map((line) => line.amount), 1);
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-5 rounded-[26px] border border-hair bg-surface p-5 lg:p-6"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className="m-0 font-display text-section font-bold">
          {title}
        </h2>
        <span className="text-[13px] text-text-2 tabular-nums">{m.money(total, currency)}</span>
      </div>
      {shown.length === 0 ? (
        <p className="m-0 text-sm text-text-2">{t('month.nothing')}</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-5 p-0">
          {shown.map((line, index) => {
            const change = changeOf(line.amount, line.before);
            const good = change !== null && (grows === 'good' ? change > 0 : change < 0);
            const share = total ? Math.round((line.amount / total) * 100) : 0;
            const others = line.real.filter((amount) => amount.currency !== currency);
            return (
              <li key={line.key} className="flex flex-col gap-2">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex size-8 flex-none items-center justify-center rounded-[10px] text-[13px] font-bold tabular-nums ${
                      grows === 'good' ? 'bg-tint text-primary-text' : 'bg-warn-tint text-warn'
                    }`}
                  >
                    {f.number(index + 1)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-bold">{labelOf(line.key)}</span>
                    {line.real.length > 0 && (others.length > 0 || line.real.length > 1) && (
                      <span className="truncate text-[12px] text-text-2">
                        {line.real
                          .map((amount) => m.money(amount.amount, amount.currency))
                          .join(' · ')}
                      </span>
                    )}
                  </span>
                  <span
                    className={`w-14 flex-none text-[12px] font-semibold tabular-nums ${
                      change === null || change === 0
                        ? 'text-text-3'
                        : good
                          ? 'text-good'
                          : 'text-danger'
                    }`}
                  >
                    {change === null || change === 0
                      ? '–'
                      : t(change > 0 ? 'month.up' : 'month.down', {
                          percent: f.number(Math.abs(change)),
                        })}
                  </span>
                  <strong className="min-w-20 text-end tabular-nums">
                    {m.money(line.amount, currency)}
                  </strong>
                </div>
                <div className="flex items-center gap-3">
                  <div className="ms-11 h-2 flex-1 rounded-full bg-track" aria-hidden="true">
                    <div
                      className={`h-full rounded-full ${grows === 'good' ? 'bg-primary' : 'bg-amber'}`}
                      style={{ width: `${String(Math.max(2, (line.amount / widest) * 100))}%` }}
                    />
                  </div>
                  <span className="w-9 flex-none text-end text-[12px] text-text-2 tabular-nums">
                    {t('month.sharePercent', { share: f.number(share) })}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {footer}
    </section>
  );
}

/** The cash boxes on «دارایی‌ها». */
const CASH_LINK = '/finance/accounts?view=accounts#cash';

function Balances({ data }: { data: OverviewData }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const main = data.main_currency;
  // The board's groups: bank accounts by currency, then each currency's cash boxes.
  const groups = new Map<Currency, OverviewData['accounts']>();
  for (const row of data.accounts) {
    groups.set(row.account.currency, [...(groups.get(row.account.currency) ?? []), row]);
  }
  const sumMain = (values: (number | null)[]) => {
    const known = values.filter((value): value is number => value !== null);
    return known.length === values.length ? known.reduce((sum, value) => sum + value, 0) : null;
  };
  const head = (label: string, total: number | null, key: string) => (
    <li
      key={key}
      className="flex items-center justify-between gap-3 bg-canvas px-5 py-2.5 text-[12px] font-semibold text-text-2 lg:px-6"
    >
      <span>{label}</span>
      {total !== null && <span className="tabular-nums">≈ {m.money(total, main)}</span>}
    </li>
  );
  const row = (
    key: string,
    to: string,
    mark: React.ReactNode,
    name: string,
    hint: React.ReactNode,
    amount: string,
    approx: string | null,
  ) => (
    <li key={key} className="border-t border-hair first:border-t-0">
      <Link
        to={to}
        className="flex min-h-16 items-center gap-3 px-5 py-2.5 hover:bg-canvas lg:px-6"
      >
        {mark}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-bold">{name}</span>
          <span className="truncate text-[12px]">{hint}</span>
        </span>
        <span className="flex flex-col items-end">
          <strong className="tabular-nums">{amount}</strong>
          {approx && <span className="text-[12px] text-text-3 tabular-nums">≈ {approx}</span>}
        </span>
      </Link>
    </li>
  );
  return (
    <section
      aria-labelledby="month-balances"
      className="flex flex-col overflow-hidden rounded-[26px] border border-hair bg-surface"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3 px-5 pt-5 pb-4 lg:px-6">
        <span className="flex flex-wrap items-baseline gap-2">
          <h2 id="month-balances" className="m-0 font-display text-section font-bold">
            {t('month.balances')}
          </h2>
          <span className="text-[13px] text-text-2">
            {t('month.allAbout')} <strong className="text-text">{m.money(data.total, main)}</strong>
          </span>
        </span>
        <Link
          to="/finance/accounts?view=accounts"
          className="text-sm font-semibold text-primary-text underline-offset-4 hover:underline"
        >
          {t('month.allAccounts')}
        </Link>
      </div>
      <ul className="m-0 flex list-none flex-col p-0 pb-2">
        {[...groups.entries()].flatMap(([currency, rows]) => [
          head(
            t('month.groupAccounts', {
              currency: t(`currency.${currency}`),
              n: f.number(rows.length),
            }),
            sumMain(rows.map((item) => item.in_main)),
            `head-${currency}`,
          ),
          ...rows.map((item) =>
            row(
              `account-${String(item.account.id)}`,
              `/finance/accounts/${String(item.account.id)}`,
              <AccountMark account={item.account} />,
              [item.account.name, item.holder?.name].filter(Boolean).join(' · '),
              <span
                className={
                  item.check === 'gap'
                    ? 'text-warn'
                    : item.check === 'ok'
                      ? 'text-good'
                      : 'text-text-2'
                }
              >
                {item.check === 'gap' && item.difference !== null
                  ? t('assets.gapShort', {
                      amount: m.money(Math.abs(item.difference), item.account.currency),
                    })
                  : t(`assets.check.${item.check}`)}
              </span>,
              m.money(item.balance, item.account.currency),
              item.account.currency !== main && item.in_main !== null
                ? m.money(item.in_main, main)
                : null,
            ),
          ),
        ])}
        {data.cash.currencies.flatMap((cash) => {
          const boxes = data.cash.holders.flatMap((holder) =>
            holder.boxes
              .filter((box) => box.currency === cash.currency && box.is_active)
              .map((box) => ({ holder, box })),
          );
          return [
            head(
              t('month.groupCash', {
                currency: t(`currency.${cash.currency}`),
                n: f.number(cash.boxes),
              }),
              cash.in_main,
              `cash-${cash.currency}`,
            ),
            ...boxes.map(({ holder, box }) =>
              row(
                `box-${String(box.id)}`,
                CASH_LINK,
                <span
                  className={`flex size-10 flex-none items-center justify-center rounded-xl font-bold ${CURRENCY_TINT[cash.currency]}`}
                  aria-hidden="true"
                >
                  {t(`currencyMark.${cash.currency}`, { defaultValue: '¤' })}
                </span>,
                holder.holder && holder.holder.name !== box.name
                  ? `${box.name} · ${holder.holder.name}`
                  : box.name,
                <span className="text-text-2">
                  {box.on_the_way > 0
                    ? t('assets.onTheWay', { amount: m.money(box.on_the_way, cash.currency) })
                    : t('month.cashBox')}
                </span>,
                m.money(box.balance, cash.currency),
                null,
              ),
            ),
          ];
        })}
      </ul>
    </section>
  );
}

const WAITING_ROWS = [
  { key: 'receipts', to: '/finance/transactions?tab=waiting', tone: 'bg-primary' },
  { key: 'withdrawals', to: '/finance/transactions?tab=waiting', tone: 'bg-warn' },
  // Open gaps are explained on «گردش و مغایرت», whatever its period.
  { key: 'gaps', to: '/finance/flow', tone: 'bg-danger' },
  { key: 'handovers', to: '/finance/accounts?view=accounts#cash', tone: 'bg-info' },
] as const;

function WaitingCard({ waiting }: { waiting: Waiting }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const rows = WAITING_ROWS.filter((row) => waiting[row.key] > 0);
  return (
    <section
      aria-labelledby="month-waiting"
      className="flex flex-col gap-4 self-start rounded-[26px] border border-hair bg-surface p-5 lg:p-6"
    >
      <h2 id="month-waiting" className="m-0 font-display text-section font-bold">
        {t('month.waiting')}
      </h2>
      {rows.length === 0 ? (
        <p className="m-0 flex items-center gap-2 text-sm font-semibold text-good">
          <Icon name="check" size={18} />
          {t('month.nothingWaiting')}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {rows.map((row) => (
            <li key={row.key}>
              <Link
                to={row.to}
                className="flex min-h-[52px] items-center gap-3 rounded-[16px] bg-canvas px-4 hover:brightness-[0.98]"
              >
                <span
                  className={`size-2.5 flex-none rounded-full ${row.tone}`}
                  aria-hidden="true"
                />
                <span className="flex-1">{t(`month.waitingRows.${row.key}`)}</span>
                <strong className="text-lg tabular-nums">{f.number(waiting[row.key])}</strong>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
