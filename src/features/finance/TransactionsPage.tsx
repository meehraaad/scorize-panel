import { useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, useMemo, useState, useTransition } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from '@/lib/router/searchParams';
import { Button } from '@/components/ui/Button';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { SelectField } from '@/components/ui/Choices';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs, SearchField } from '@/components/ui/Filters';
import { Notice } from '@/components/ui/Notice';
import { Icon } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { Pager } from '@/components/ui/Pager';
import { Sheet } from '@/components/ui/Sheet';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { toValue } from '@/lib/calendar';
import { useFormat } from '@/lib/i18n/useFormat';
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import {
  ACCOUNTS_PERMISSIONS,
  ALL_EXPENSES_PERMISSION,
  OWN_EXPENSES_PERMISSION,
  REPORTS_PERMISSION,
  type Currency,
} from './api';
import {
  transactionFilterOf,
  transactionsQuery,
  TRANSACTION_TABS,
  type Transaction,
  type TransactionStatus,
} from './boardApi';
import { DepositDetail } from './components/DepositDetail';
import { MonthPill } from './components/MonthPill';
import { ReceiptDetail } from './components/ReceiptDetail';
import { useFinanceFormat } from './format';
import { middleOf } from './monthValue';

const ExplainDialog = lazy(() => import('./components/ExplainDialog'));
const ExpenseDialog = lazy(() => import('./components/ExpenseDialog'));
const ReceivedDetailDialog = lazy(() => import('./components/ReceivedDetailDialog'));
const HandoverForm = lazy(() => import('./components/HandoverLauncher'));
const DateRangeDialog = lazy(() => import('@/components/ui/DateRangeDialog'));

/** The totals above the list (design board «تراکنش‌ها»): in and out with their counts, and the net
 * on the dark card, for the account, days and search chosen (lang's `summary`). */
const TOTALS = [
  { key: 'in', icon: 'arrowDown', tile: 'bg-good-tint text-good' },
  { key: 'out', icon: 'arrowUp', tile: 'bg-danger-tint text-danger' },
  { key: 'net', icon: 'arrowUpRight', tile: 'bg-white/10 text-[#7fd8a6]' },
] as const;

const STATUS_TONE: Record<TransactionStatus, ChipTone> = {
  waiting_me: 'primary',
  waiting_other: 'neutral',
  confirmed: 'good',
  auto: 'good',
  online: 'good',
  unexplained: 'warn',
  booked: 'neutral',
  moved: 'info',
};

type Opened =
  | { kind: 'review'; row: Transaction }
  | { kind: 'explain'; row: Transaction }
  | { kind: 'expense'; row: Transaction | null }
  | { kind: 'payment'; id: number }
  | { kind: 'handover' };

/**
 * «تراکنش‌ها» (design boards «تراکنش‌ها» and «رسید · موبایل»): what came in and went out this month,
 * newest first, day by day, and what waits for a decision whatever its month. A receipt opens beside
 * the list (a sheet on the phone, one after another: «تأیید و بعدی»); a withdrawal opens its «این
 * پول برای چه بود؟»; an expense its form; a paid payment its proof. Each row is shown only to those
 * Django lets see its kind. Django: `transactions/`.
 */
export default function TransactionsPage() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const user = useUser();
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const [params, setParams] = useSearchParams();
  const filter = transactionFilterOf(params);
  const { data, isFetching } = useSuspenseQuery(transactionsQuery(filter));
  const seesReports = hasAnyPermission(user, [REPORTS_PERMISSION]);
  const totals = data.summary;
  // A new account, period or search loads in a transition: the old list stays, the totals don't.
  const [loading, startLoading] = useTransition();
  const [picking, setPicking] = useState(false);
  const booksExpenses = hasAnyPermission(user, [ALL_EXPENSES_PERMISSION, OWN_EXPENSES_PERMISSION]);
  const handsOver = hasAnyPermission(user, ACCOUNTS_PERMISSIONS);
  // `?open=<row key>` (`r48217`, `w12`): that row opens with the page.
  const [dialog, setDialog] = useState<Opened | null>(null);
  const filterKey = JSON.stringify(filter);
  const [selection, setSelection] = useState({ filter: filterKey, key: params.get('open') });
  const selected =
    selection.filter === filterKey && data.results.find((row) => row.key === selection.key);
  const opened = dialog ?? (selected ? openingOf(selected) : null);
  const select = (key: string | null) => setSelection({ filter: filterKey, key });
  const [search, setSearch] = useState(filter.q);
  const pages = Math.max(1, Math.ceil(data.count / data.page_size));
  const change = (values: Record<string, string | null>) => {
    select(null);
    startLoading(() => {
      setParams(
        (current) => {
          if (!('open' in values)) current.delete('open');
          for (const [key, value] of Object.entries(values))
            if (value === null || value === '') current.delete(key);
            else current.set(key, value);
          return current;
        },
        { replace: true },
      );
    });
  };
  const ranged = data.period.kind === 'range';
  const waitingMine = data.results.filter((row) => row.status === 'waiting_me');
  // A receipt or deposit opens in the pane beside the list; anything else opens its dialog over
  // the page, so the pane keeps what it showed (the receipt waiting for me and its warning).
  const open = (row: Transaction) => {
    const opening = openingOf(row);
    if (opening?.kind === 'review') select(row.key);
    else if (opening) setDialog(opening);
  };
  const clear = () => {
    if (dialog) setDialog(null);
    else select(null);
  };
  // On a desktop the side pane is never empty while something waits for me: the first one shows.
  const firstMine = waitingMine.find((row) => row.kind === 'receipt' || row.kind === 'deposit');
  const reviewing = selected && openingOf(selected)?.kind === 'review' ? selected : null;
  const receipt = reviewing || (desktop ? (firstMine ?? null) : null);
  /** A receipt or deposit decided: the next one waiting for me (the phone's «تأیید و بعدی»), or none. */
  const next = () => {
    const index = receipt ? waitingMine.findIndex((row) => row.key === receipt.key) : -1;
    const after = waitingMine[index + 1];
    select(after?.key ?? null);
  };
  /** The sheet names what it holds (the detail doesn't repeat it); on the phone's run of my
   * receipts, which one of how many. */
  const sheetTitle = (row: Transaction) => {
    const name =
      row.kind === 'deposit'
        ? t('deposits.rowLabel', { id: f.digits(String(row.id)) })
        : row.party || t('receipts.noCustomer');
    const index = waitingMine.findIndex((item) => item.key === row.key);
    return index >= 0 && waitingMine.length > 1
      ? t('transactions.receiptStep', {
          name,
          n: f.number(index + 1),
          total: f.number(waitingMine.length),
        })
      : name;
  };
  const review = (row: Transaction, inSheet: boolean) =>
    row.receipt ? (
      <ReceiptDetail key={row.key} receipt={row.receipt} onDone={next} inSheet={inSheet} />
    ) : row.deposit ? (
      <DepositDetail key={row.key} deposit={row.deposit} onDone={next} inSheet={inSheet} />
    ) : null;
  const days = useMemo(() => groupByDay(data.results), [data.results]);

  return (
    <PageStack>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="m-0 font-display text-[26px] font-extrabold lg:text-[30px]">
            {t('transactions.title')}
          </h1>
          {filter.tab !== 'waiting' && (
            <div className="flex flex-wrap items-center gap-2">
              <MonthPill
                value={data.period.month ?? data.month}
                quiet={ranged}
                onChange={(value) => change({ month: value, from: null, to: null, page: null })}
              />
              <button
                type="button"
                aria-pressed={ranged}
                aria-haspopup="dialog"
                onClick={() => setPicking(true)}
                className={`inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-focus ${
                  ranged
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)]'
                }`}
              >
                <Icon name="calendar" size={16} />
                {ranged
                  ? data.period.from === data.period.to
                    ? f.dateShort(data.period.from)
                    : t('transactions.range', {
                        from: f.dateShort(data.period.from),
                        to: f.dateShort(data.period.to),
                      })
                  : t('transactions.customRange')}
              </button>
              {ranged && (
                <button
                  type="button"
                  aria-label={t('transactions.clearRange')}
                  onClick={() => change({ from: null, to: null, page: null })}
                  className="inline-flex size-11 items-center justify-center rounded-full text-text-2 hover:bg-track focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <Icon name="close" size={16} />
                </button>
              )}
              {picking && (
                <Suspense fallback={null}>
                  <DateRangeDialog
                    from={filter.from}
                    to={filter.to}
                    max={toValue(new Date(), false)}
                    onPick={(from, to) => change({ month: null, from, to, page: null })}
                    onClose={() => setPicking(false)}
                  />
                </Suspense>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {handsOver && (
            <Button variant="outline" onClick={() => setDialog({ kind: 'handover' })}>
              <Icon name="swap" size={18} />
              {t('transactions.handover')}
            </Button>
          )}
          {booksExpenses && (
            <Button onClick={() => setDialog({ kind: 'expense', row: null })}>
              <Icon name="plus" size={18} />
              {t('transactions.newExpense')}
            </Button>
          )}
        </div>
      </header>

      {!!totals?.missing_rates.length && !loading && (
        <Notice tone="warn">
          {t('month.missingRates', {
            currencies: totals.missing_rates.map((code) => t(`currency.${code}`)).join('، '),
          })}
        </Notice>
      )}
      {totals && (
        <dl className="m-0 grid grid-cols-3 gap-2 sm:gap-3" aria-busy={loading}>
          {TOTALS.map(({ key, icon, tile }) => (
            <div
              key={key}
              className={`flex min-w-0 items-center gap-3.5 rounded-[18px] px-3 py-3 sm:rounded-[22px] sm:px-5 sm:py-4 ${
                key === 'net' ? 'bg-money-hero text-on-hero' : 'border border-hair bg-surface'
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex size-11 flex-none items-center justify-center rounded-[14px] max-sm:hidden ${tile}`}
              >
                <Icon name={icon} size={18} />
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <dt className={`text-[12px] ${key === 'net' ? 'text-on-hero-2' : 'text-text-2'}`}>
                  {key === 'net'
                    ? t('transactions.net')
                    : t(`transactions.totals.${key}`, {
                        n: loading ? '…' : f.number(totals[key].count),
                      })}
                </dt>
                <dd className="m-0 truncate text-[15px] leading-tight font-extrabold tabular-nums sm:text-[22px]">
                  {loading ? (
                    <span
                      aria-hidden="true"
                      className={`block h-6 w-24 animate-pulse rounded-lg ${key === 'net' ? 'bg-white/15' : 'bg-track'}`}
                    />
                  ) : (
                    <TotalAmount
                      amount={key === 'net' ? totals.net : totals[key].amount}
                      currency={totals.main_currency}
                      signed={key === 'net'}
                    />
                  )}
                </dd>
              </div>
            </div>
          ))}
        </dl>
      )}
      {totals && !loading && (
        <p className="m-0 text-[12px] text-text-2">
          {t('transactions.scope', {
            account:
              data.accounts.find((item) => String(item.id) === filter.account)?.name ??
              t('transactions.everyAccount'),
            period: ranged
              ? t('transactions.range', {
                  from: f.dateShort(data.period.from),
                  to: f.dateShort(data.period.to),
                })
              : f.monthYear(middleOf(data.period.month ?? data.month)),
          })}
          {totals.pending.count > 0 &&
            ` ${t('transactions.pending', { n: f.number(totals.pending.count) })}`}
        </p>
      )}
      {!totals && !seesReports && filter.tab !== 'waiting' && (
        <p className="m-0 text-[12px] text-text-2">{t('transactions.noTotals')}</p>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs
          look="pills"
          label={t('transactions.tabsLabel')}
          value={filter.tab}
          onChange={(value) => change({ tab: value === 'all' ? null : value, page: null })}
          options={TRANSACTION_TABS.map((value) => ({
            value,
            label: t(`transactions.tabs.${value}`),
            count: f.number(data.counts[value]),
          }))}
        />
        <div className="flex flex-wrap items-center gap-2">
          <SearchField
            label={t('transactions.search')}
            placeholder={t('transactions.searchHint')}
            value={search}
            maxLength={60}
            onChange={setSearch}
            onEnter={() => change({ q: search.trim() || null, page: null })}
            className="lg:w-72"
          />
          {data.accounts.length > 1 && (
            <SelectField
              inline
              hideLabel
              label={t('review.account')}
              value={filter.account}
              onChange={(value) => change({ account: value, page: null })}
              options={[
                { value: '', label: t('review.allAccounts') },
                ...data.accounts.map((item) => ({ value: String(item.id), label: item.name })),
              ]}
            />
          )}
        </div>
      </div>

      {data.results.length === 0 ? (
        <EmptyState variant="card" icon="check" title={t(`transactions.empty.${filter.tab}`)}>
          {t('transactions.emptyText')}
        </EmptyState>
      ) : (
        <div
          className={`grid items-start gap-5 ${receipt && desktop ? 'lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]' : ''}`}
        >
          <div
            className="flex flex-col overflow-hidden rounded-[26px] border border-hair bg-surface [&>section+section>div:first-child]:border-t"
            aria-busy={isFetching}
          >
            {days.map((day) => (
              <section key={day.key} aria-label={day.label(f)}>
                <div className="flex items-baseline justify-between border-b border-hair bg-canvas px-5 py-2.5 text-[12px] text-text-2">
                  <h2 className="m-0 text-[12px] font-semibold">{day.label(f)}</h2>
                  <DayNet totals={day.net} />
                </div>
                <ul className="m-0 flex list-none flex-col p-0">
                  {day.rows.map((row) => (
                    <li key={row.key} className="border-t border-hair first:border-t-0">
                      <Row row={row} current={receipt?.key === row.key} onOpen={() => open(row)} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          {receipt &&
            (desktop ? (
              <div className="sticky top-4 rounded-[26px] border border-hair bg-surface p-5 lg:p-6">
                {review(receipt, false)}
              </div>
            ) : (
              <Sheet open onClose={clear} title={sheetTitle(receipt)} closeLabel={t('close')}>
                {review(receipt, true)}
              </Sheet>
            ))}
        </div>
      )}
      {pages > 1 && (
        <Pager
          page={filter.page}
          pages={pages}
          pending={isFetching}
          onPage={(value) => change({ page: value > 1 ? String(value) : null })}
        />
      )}
      <Suspense fallback={null}>
        {opened?.kind === 'explain' && opened.row.outgoing?.ask && (
          <ExplainDialog ask={opened.row.outgoing.ask} onClose={clear} />
        )}
        {opened?.kind === 'expense' && (
          <ExpenseDialog expense={opened.row?.outgoing?.expense ?? null} onClose={clear} />
        )}
        {opened?.kind === 'payment' && <ReceivedDetailDialog id={opened.id} onClose={clear} />}
        {opened?.kind === 'handover' && <HandoverForm onClose={clear} />}
      </Suspense>
    </PageStack>
  );
}

/** What a row opens: a receipt or deposit beside the list, a withdrawal's question, an expense's
 * form, a payment's proof (an income opens nothing). */
function openingOf(row: Transaction): Opened | null {
  if ((row.kind === 'receipt' && row.receipt) || (row.kind === 'deposit' && row.deposit))
    return { kind: 'review', row };
  if (row.kind === 'withdrawal' && row.outgoing?.ask) return { kind: 'explain', row };
  if (row.kind === 'expense' && row.outgoing?.expense) return { kind: 'expense', row };
  if (row.kind === 'payment') return { kind: 'payment', id: row.id };
  return null;
}

function TotalAmount({
  amount,
  currency,
  signed,
}: {
  amount: number;
  currency: Currency;
  signed: boolean;
}) {
  const m = useFinanceFormat();
  return (
    <>
      {signed
        ? m.signed(amount < 0 ? '−' : '+', Math.abs(amount), currency)
        : `≈ ${m.money(amount, currency)}`}
    </>
  );
}

interface Day {
  key: string;
  label: (f: ReturnType<typeof useFormat>) => string;
  rows: Transaction[];
  net: Map<Currency, number>;
}

/** The page's rows by the day they happened (Tehran), each day's net per currency. */
const tehranDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' });

function groupByDay(rows: Transaction[]): Day[] {
  const days = new Map<string, Day>();
  for (const row of rows) {
    const at = row.at ? new Date(row.at) : null;
    const key = at ? tehranDay.format(at) : 'none';
    let day = days.get(key);
    if (!day) {
      day = {
        key,
        label: (f) => (at ? f.dayOrDate(at) : '—'),
        rows: [],
        net: new Map(),
      };
      days.set(key, day);
    }
    day.rows.push(row);
    if (row.status !== 'waiting_me' && row.status !== 'waiting_other')
      day.net.set(
        row.currency,
        (day.net.get(row.currency) ?? 0) + (row.direction === 'in' ? row.amount : -row.amount),
      );
  }
  return [...days.values()];
}

function DayNet({ totals }: { totals: Map<Currency, number> }) {
  const m = useFinanceFormat();
  const { t } = useTranslation('finance');
  const parts = [...totals.entries()].filter(([, amount]) => amount !== 0);
  if (parts.length === 0) return null;
  return (
    <span className="tabular-nums">
      {t('transactions.pageSubtotal')}{' '}
      {parts
        .map(([currency, amount]) => m.short(amount < 0 ? '−' : '+', Math.abs(amount), currency))
        .join(' · ')}
    </span>
  );
}

function Row({ row, current, onOpen }: { row: Transaction; current: boolean; onOpen: () => void }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const incoming = row.direction === 'in';
  const opens = row.kind !== 'income';
  const title =
    row.kind === 'withdrawal'
      ? t('transactions.withdrawalFrom', { account: m.account(row.account) })
      : row.kind === 'deposit'
        ? t('transactions.depositTo', { account: m.account(row.account) })
        : [row.party, row.title].filter(Boolean).join(' · ') || t('transactions.untitled');
  const meta = [
    // A bank message's title already names its account.
    row.kind === 'withdrawal' || row.kind === 'deposit' ? null : m.account(row.account),
    row.kind === 'withdrawal' && row.suggestion
      ? t('transactions.maybe', { title: row.suggestion })
      : t(`transactions.kinds.${row.kind}`),
    row.at ? f.time(row.at) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const status =
    row.status === 'waiting_other' && row.holder
      ? t('transactions.waitingFor', { name: row.holder })
      : row.kind === 'deposit' && row.status === 'waiting_me'
        ? t('transactions.depositWaiting')
        : t(`transactions.status.${row.status}`);
  const body = (
    <>
      {current && (
        <span aria-hidden="true" className="absolute inset-y-0 start-0 w-[3px] bg-primary" />
      )}
      <span
        aria-hidden="true"
        className={`flex size-10 flex-none items-center justify-center rounded-[12px] ${
          incoming ? 'bg-good-tint text-good' : 'bg-danger-tint text-danger'
        }`}
      >
        <Icon name={incoming ? 'arrowDown' : 'arrowUp'} size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-bold">{title}</span>
          {row.deposit?.pasted && (
            <span className="flex-none rounded-full bg-info-tint px-2 py-0.5 text-[11px] font-bold text-info">
              {t('paste.chip')}
            </span>
          )}
        </span>
        <span className="truncate text-[12px] text-text-2">{meta}</span>
      </span>
      <span
        className={`hidden size-9 flex-none items-center justify-center rounded-[10px] md:flex ${
          row.has_file ? 'bg-tint text-primary-text' : 'bg-canvas text-text-3 opacity-60'
        }`}
        title={row.has_file ? t('transactions.hasFile') : undefined}
      >
        <Icon name="document" size={16} />
        {row.has_file && <span className="sr-only">{t('transactions.hasFile')}</span>}
      </span>
      <span className="hidden w-32 flex-none justify-center sm:flex">
        <Chip tone={STATUS_TONE[row.status]} small>
          {status}
        </Chip>
      </span>
      <span className="flex min-w-20 flex-none flex-col items-end gap-1">
        <strong className={`tabular-nums ${incoming ? 'text-good' : 'text-text'}`}>
          {m.short(incoming ? '+' : '−', row.amount, row.currency)}
        </strong>
        <span className="sm:hidden">
          <Chip tone={STATUS_TONE[row.status]} small>
            {status}
          </Chip>
        </span>
      </span>
    </>
  );
  const className = `relative flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-start lg:px-5 ${
    current ? 'bg-row-highlight' : ''
  }`;
  return opens ? (
    <button
      type="button"
      onClick={onOpen}
      aria-pressed={row.kind === 'receipt' || row.kind === 'deposit' ? current : undefined}
      className={`${className} hover:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus`}
    >
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  );
}
