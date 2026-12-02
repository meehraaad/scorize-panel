import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { SelectField } from '@/components/ui/Choices';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs, SearchField } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { PageStack } from '@/components/ui/PageColumns';
import { Pager } from '@/components/ui/Pager';
import { Sheet } from '@/components/ui/Sheet';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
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
  monthQuery,
  stepMonth,
  transactionFilterOf,
  transactionsQuery,
  TRANSACTION_TABS,
  type Transaction,
  type TransactionStatus,
} from './boardApi';
import { DepositDetail } from './components/DepositDetail';
import { ReceiptDetail } from './components/ReceiptDetail';
import { useFinanceFormat } from './format';

const ExplainDialog = lazy(() => import('./components/ExplainDialog'));
const ExpenseDialog = lazy(() => import('./components/ExpenseDialog'));
const ReceivedDetailDialog = lazy(() => import('./components/ReceivedDetailDialog'));
const HandoverForm = lazy(() => import('./components/HandoverLauncher'));

/** The month's totals above the list: in, out (with their counts) and the net. */
const TOTALS = [
  { key: 'in', tone: 'text-good' },
  { key: 'out', tone: 'text-text' },
  { key: 'net', tone: 'text-good' },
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
  const month = useQuery({ ...monthQuery(filter.month), enabled: seesReports });
  const booksExpenses = hasAnyPermission(user, [ALL_EXPENSES_PERMISSION, OWN_EXPENSES_PERMISSION]);
  const handsOver = hasAnyPermission(user, ACCOUNTS_PERMISSIONS);
  // `?open=<row key>` (`r48217`, `w12`): that row opens with the page.
  const [opened, setOpened] = useState<Opened | null>(() => {
    const row = data.results.find((item) => item.key === params.get('open'));
    return row ? openingOf(row) : null;
  });
  const [search, setSearch] = useState(filter.q);
  const pages = Math.max(1, Math.ceil(data.count / data.page_size));
  const change = (values: Record<string, string | null>) =>
    setParams(
      (current) => {
        for (const [key, value] of Object.entries(values))
          if (value === null || value === '') current.delete(key);
          else current.set(key, value);
        return current;
      },
      { replace: true },
    );
  const waitingMine = data.results.filter((row) => row.status === 'waiting_me');
  const open = (row: Transaction) => setOpened(openingOf(row));
  const receipt = opened?.kind === 'review' ? opened.row : null;
  /** A receipt or deposit decided: the next one waiting for me (the phone's «تأیید و بعدی»), or none. */
  const next = () => {
    const index = receipt ? waitingMine.findIndex((row) => row.key === receipt.key) : -1;
    const after = waitingMine[index + 1];
    setOpened(after ? { kind: 'review', row: after } : null);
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
  const days = groupByDay(data.results);

  return (
    <PageStack>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          <h1 className="m-0 font-display text-[26px] font-extrabold lg:text-[28px]">
            {t('transactions.title')}
          </h1>
          {filter.tab !== 'waiting' && (
            <span className="ms-2 flex items-center gap-1">
              <IconButton
                icon="chevronEnd"
                aria-label={t('month.previous')}
                onClick={() => change({ month: stepMonth(data.month, -1), page: null })}
              />
              <span className="text-sm font-semibold text-text-2">
                {month.data ? f.monthYear(`${month.data.first}T12:00:00`) : data.month}
              </span>
              <IconButton
                icon="chevronStart"
                aria-label={t('month.next')}
                disabled={filter.month === null}
                onClick={() => change({ month: stepMonth(data.month, 1), page: null })}
              />
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {handsOver && (
            <Button variant="outline" onClick={() => setOpened({ kind: 'handover' })}>
              <Icon name="cash" size={18} />
              {t('transactions.handover')}
            </Button>
          )}
          {booksExpenses && (
            <Button onClick={() => setOpened({ kind: 'expense', row: null })}>
              <Icon name="plus" size={18} />
              {t('transactions.newExpense')}
            </Button>
          )}
        </div>
      </header>

      {month.data && filter.tab !== 'waiting' && (
        <dl className="m-0 grid grid-cols-3 gap-2 rounded-card bg-surface p-2 lg:max-w-2xl">
          {TOTALS.map(({ key, tone }) => (
            <div key={key} className="flex flex-col gap-0.5 rounded-2xl px-3 py-2">
              <dt className="text-[13px] text-text-2">
                {key === 'net'
                  ? t('transactions.net')
                  : t(`transactions.totals.${key}`, { n: f.number(data.counts[key]) })}
              </dt>
              <dd className={`m-0 text-lg font-extrabold tabular-nums ${tone}`}>
                <TotalAmount
                  amount={month.data.profit[key]}
                  currency={month.data.main_currency}
                  signed={key === 'net'}
                />
              </dd>
            </div>
          ))}
        </dl>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs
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
          <SearchField
            label={t('transactions.search')}
            placeholder={t('transactions.searchHint')}
            value={search}
            maxLength={60}
            onChange={setSearch}
            onEnter={() => change({ q: search.trim() || null, page: null })}
            className="lg:w-72"
          />
        </div>
      </div>

      {data.results.length === 0 ? (
        <EmptyState variant="card" icon="check" title={t(`transactions.empty.${filter.tab}`)}>
          {t('transactions.emptyText')}
        </EmptyState>
      ) : (
        <div
          className={`grid items-start gap-4 ${receipt && desktop ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]' : ''}`}
        >
          <div className="flex flex-col gap-4" aria-busy={isFetching}>
            {days.map((day) => (
              <section key={day.key} aria-label={day.label(f)} className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between px-2 text-[13px] text-text-2">
                  <h2 className="m-0 text-[13px] font-semibold">{day.label(f)}</h2>
                  <DayNet totals={day.net} />
                </div>
                <Card className="overflow-hidden">
                  <ul className="m-0 flex list-none flex-col p-0">
                    {day.rows.map((row) => (
                      <li key={row.key} className="border-t border-hair first:border-t-0">
                        <Row
                          row={row}
                          current={receipt?.key === row.key}
                          onOpen={() => open(row)}
                        />
                      </li>
                    ))}
                  </ul>
                </Card>
              </section>
            ))}
          </div>
          {receipt &&
            (desktop ? (
              <Card className="sticky top-4 p-5 lg:p-6">{review(receipt, false)}</Card>
            ) : (
              <Sheet
                open
                onClose={() => setOpened(null)}
                title={sheetTitle(receipt)}
                closeLabel={t('close')}
              >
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
          <ExplainDialog ask={opened.row.outgoing.ask} onClose={() => setOpened(null)} />
        )}
        {opened?.kind === 'expense' && (
          <ExpenseDialog
            expense={opened.row?.outgoing?.expense ?? null}
            onClose={() => setOpened(null)}
          />
        )}
        {opened?.kind === 'payment' && (
          <ReceivedDetailDialog id={opened.id} onClose={() => setOpened(null)} />
        )}
        {opened?.kind === 'handover' && <HandoverForm onClose={() => setOpened(null)} />}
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
function groupByDay(rows: Transaction[]): Day[] {
  const days = new Map<string, Day>();
  for (const row of rows) {
    const at = row.at ? new Date(row.at) : null;
    const key = at ? at.toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' }) : 'none';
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
  const parts = [...totals.entries()].filter(([, amount]) => amount !== 0);
  if (parts.length === 0) return null;
  return (
    <span className="tabular-nums">
      {parts
        .map(([currency, amount]) => m.signed(amount < 0 ? '−' : '+', Math.abs(amount), currency))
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
      <span
        aria-hidden="true"
        className={`flex size-10 flex-none items-center justify-center rounded-xl ${
          incoming ? 'bg-good-tint text-good' : 'bg-danger-tint text-danger'
        }`}
      >
        <Icon name={incoming ? 'arrowDown' : 'arrowUp'} size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-semibold">{title}</span>
        <span className="truncate text-[13px] text-text-2">{meta}</span>
      </span>
      <span className="hidden flex-none sm:inline-flex">
        <Chip tone={STATUS_TONE[row.status]} small>
          {status}
        </Chip>
      </span>
      {row.has_file && (
        <span className="hidden flex-none text-text-3 md:inline" title={t('transactions.hasFile')}>
          <Icon name="paperclip" size={16} />
          <span className="sr-only">{t('transactions.hasFile')}</span>
        </span>
      )}
      <span className="flex flex-none flex-col items-end gap-1">
        <strong className={`tabular-nums ${incoming ? 'text-good' : 'text-text'}`} dir="ltr">
          {m.signed(incoming ? '+' : '−', row.amount, row.currency)}
        </strong>
        <span className="sm:hidden">
          <Chip tone={STATUS_TONE[row.status]} small>
            {status}
          </Chip>
        </span>
      </span>
    </>
  );
  const className = `flex min-h-16 w-full items-center gap-3 px-4 py-3 text-start lg:px-5 ${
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
