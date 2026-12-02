import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ChoiceGroup, SelectField } from '@/components/ui/Choices';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pager } from '@/components/ui/Pager';
import { Sheet } from '@/components/ui/Sheet';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useSession } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import {
  EXPENSES_PERMISSIONS,
  expenseAccountsQuery,
  expenseInvoicesQuery,
  reviewQueriesOf,
  type Deposit,
  type Expense,
  type MaskedAccount,
  type ReceiptRow,
  type Scope,
} from './api';
import { DepositDetail } from './components/DepositDetail';
import { ExpenseInvoiceDetail } from './components/ExpenseInvoiceDetail';
import { ReceiptDetail } from './components/ReceiptDetail';
import { DEPOSIT_TONE, MATCH_TONE, useFinanceFormat } from './format';

/**
 * «بررسی رسیدها» (canvas board 4): every card transfer of the company waiting for a decision,
 * oldest first, each with the bank deposits that match it; only the holder of the account the
 * money went to decides, the rest read. «حساب‌های من» and the account filter narrow it. Also the
 * deposits no invoice took («واریزهای بی‌فاکتور») and, with an expense key, the expenses' invoice
 * files («فاکتورهای هزینه», read only). Wide screens show the list beside the open item; phones
 * open it in a sheet. Django: `receipts/`, `deposits/`, `expenses/?file=1`.
 */
export default function ReceiptsPage() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const user = useSession();
  const [params, setParams] = useSearchParams();
  const seesExpenses = Boolean(user && hasAnyPermission(user, EXPENSES_PERMISSIONS));
  const view = reviewQueriesOf(params, seesExpenses);
  const { tab, page, filter } = view;
  const receipts = useSuspenseQuery(view.receipts).data;
  const deposits = useSuspenseQuery(view.deposits).data;
  // Only on its tab: the other two lists load with the page.
  const expenses = useQuery({
    ...expenseInvoicesQuery(view.expenses ? view.paged : filter),
    enabled: view.expenses !== null,
  }).data;
  const expenseAccounts = useQuery({ ...expenseAccountsQuery, enabled: tab === 'expenses' }).data;
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const openId = Number(params.get('open')) || null;

  const change = (values: Record<string, string | null>) =>
    setParams(
      (current) => {
        for (const [key, value] of Object.entries(values))
          if (value === null) current.delete(key);
          else current.set(key, value);
        return current;
      },
      { replace: true },
    );
  const list = tab === 'receipts' ? receipts : tab === 'deposits' ? deposits : expenses;
  const pages = list ? Math.max(1, Math.ceil(list.count / list.page_size)) : 1;
  const onOpen = (id: number | null) => change({ open: id === null ? null : String(id) });

  const accountOptions: MaskedAccount[] =
    tab === 'expenses' ? (expenseAccounts?.results ?? []) : receipts.accounts;
  const filters = tab !== 'deposits' && (
    <ReviewFilters
      accounts={accountOptions}
      account={filter.account ?? null}
      scope={filter.scope ?? 'all'}
      mineCount={tab === 'expenses' ? expenses?.mine_count : receipts.mine_count}
      onChange={(next) => change({ ...next, page: null, open: null })}
    />
  );

  return (
    <PageStack>
      <PageHeader title={t('receipts.title')} subtitle={t('receipts.subtitle')} />
      <FilterTabs
        label={t('receipts.tabsLabel')}
        value={tab}
        onChange={(value) =>
          // Accounts differ per list (expenses include cash boxes): the account filter resets.
          change({
            tab: value === 'receipts' ? null : value,
            page: null,
            open: null,
            account: null,
          })
        }
        options={[
          { value: 'receipts', label: t('receipts.tab'), count: f.number(receipts.count) },
          { value: 'deposits', label: t('deposits.tab'), count: f.number(deposits.count) },
          ...(seesExpenses
            ? [{ value: 'expenses' as const, label: t('expenseInvoices.tab') }]
            : []),
        ]}
      />
      {filters}
      {tab === 'receipts' ? (
        <MasterDetail
          rows={receipts.results}
          openId={openId}
          desktop={desktop}
          empty={t(filter.scope === 'mine' ? 'receipts.emptyMine' : 'receipts.empty')}
          listLabel={t('receipts.list')}
          onOpen={onOpen}
          renderRow={(row) => <ReceiptLine row={row} />}
          rowLabel={(row) => row.customer?.name ?? t('receipts.noCustomer')}
          renderDetail={(row, done, inSheet) => (
            <ReceiptDetail key={row.id} receipt={row} onDone={done} inSheet={inSheet} />
          )}
        />
      ) : tab === 'deposits' ? (
        <MasterDetail
          rows={deposits.results}
          openId={openId}
          desktop={desktop}
          empty={t('deposits.empty')}
          listLabel={t('deposits.list')}
          onOpen={onOpen}
          renderRow={(row) => <DepositLine deposit={row} />}
          rowLabel={(row) => t('deposits.rowLabel', { id: f.digits(String(row.id)) })}
          renderDetail={(row, done, inSheet) => (
            <DepositDetail key={row.id} deposit={row} onDone={done} inSheet={inSheet} />
          )}
        />
      ) : expenses ? (
        <MasterDetail
          rows={expenses.results}
          openId={openId}
          desktop={desktop}
          empty={t('expenseInvoices.empty')}
          listLabel={t('expenseInvoices.list')}
          onOpen={onOpen}
          renderRow={(row) => <ExpenseLine expense={row} />}
          rowLabel={(row) => row.title}
          renderDetail={(row, _done, inSheet) => (
            <ExpenseInvoiceDetail key={row.id} expense={row} inSheet={inSheet} />
          )}
        />
      ) : (
        <Card className="h-40 animate-pulse" aria-busy="true" />
      )}
      {pages > 1 && (
        <Pager
          page={page}
          pages={pages}
          onPage={(next) => change({ page: String(next), open: null })}
        />
      )}
    </PageStack>
  );
}

/** The account (at the start) and «همه / حساب‌های من» above the receipts and expense invoices. */
function ReviewFilters({
  accounts,
  account,
  scope,
  mineCount,
  onChange,
}: {
  accounts: MaskedAccount[];
  account: number | null;
  scope: Scope;
  mineCount: number | undefined;
  onChange: (values: Record<string, string | null>) => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SelectField
        inline
        hideLabel
        label={t('review.account')}
        value={account === null ? '' : String(account)}
        onChange={(value) => onChange({ account: value || null })}
        options={[
          { value: '', label: t('review.allAccounts') },
          ...accounts.map((item) => ({ value: String(item.id), label: m.account(item) })),
        ]}
      />
      <ChoiceGroup
        legend={t('review.scope')}
        hideLegend
        look="segmented"
        value={scope}
        onChange={(value) => onChange({ scope: value === 'mine' ? 'mine' : null })}
        options={[
          { value: 'all', label: t('review.all') },
          {
            value: 'mine',
            label:
              mineCount === undefined
                ? t('review.mine')
                : t('review.mineCount', { n: f.number(mineCount) }),
          },
        ]}
      />
    </div>
  );
}

/**
 * The list beside the open item on wide screens, the item in a sheet on phones. The first row is
 * open on wide screens until one is picked; after a decision the next one opens.
 */
function MasterDetail<T extends { id: number }>({
  rows,
  openId,
  desktop,
  empty,
  listLabel,
  onOpen,
  renderRow,
  rowLabel,
  renderDetail,
}: {
  rows: T[];
  openId: number | null;
  desktop: boolean;
  empty: string;
  listLabel: string;
  onOpen: (id: number | null) => void;
  renderRow: (row: T) => React.ReactNode;
  rowLabel: (row: T) => string;
  /** `inSheet`: the sheet's title already names the item. */
  renderDetail: (row: T, done: () => void, inSheet: boolean) => React.ReactNode;
}) {
  const { t } = useTranslation('finance');
  if (rows.length === 0)
    return (
      <EmptyState variant="card" icon="check">
        {empty}
      </EmptyState>
    );
  const picked = rows.find((row) => row.id === openId);
  const open = picked ?? (desktop ? rows[0] : undefined);
  const next = () => {
    const index = open ? rows.indexOf(open) : -1;
    const after = rows[index + 1] ?? rows[index - 1];
    onOpen(desktop && after ? after.id : null);
  };
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-7">
      <Card aria-label={listLabel} className="overflow-hidden">
        <ul className="m-0 flex list-none flex-col p-0">
          {rows.map((row) => {
            const current = row.id === open?.id;
            return (
              <li key={row.id} className="border-t border-hair first:border-t-0">
                <button
                  type="button"
                  aria-pressed={current}
                  aria-label={rowLabel(row)}
                  onClick={() => onOpen(row.id)}
                  className={`flex min-h-16 w-full items-center gap-3 px-5 py-3 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${
                    current ? 'bg-row-highlight' : 'hover:bg-canvas'
                  }`}
                >
                  {renderRow(row)}
                </button>
              </li>
            );
          })}
        </ul>
      </Card>
      {desktop
        ? open && <Card className="p-5 lg:p-7">{renderDetail(open, next, false)}</Card>
        : open && (
            <Sheet open onClose={() => onOpen(null)} title={rowLabel(open)} closeLabel={t('close')}>
              {renderDetail(open, next, true)}
            </Sheet>
          )}
    </div>
  );
}

function ReceiptLine({ row }: { row: ReceiptRow }) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="flex items-baseline justify-between gap-3">
        <span className="truncate font-semibold">
          {row.customer?.name ?? t('receipts.noCustomer')}
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{m.toman(row.amount)}</span>
      </span>
      <span className="flex items-center justify-between gap-3">
        <span className="truncate text-sm text-text-2">
          {row.mine || !row.holder
            ? row.title || m.invoice(row.id)
            : t('receipts.holderLine', { name: row.holder })}
        </span>
        <Chip tone={MATCH_TONE[row.match.state]} small>
          {t(`match.short.${row.match.state}`)}
        </Chip>
      </span>
    </span>
  );
}

function DepositLine({ deposit }: { deposit: Deposit }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="flex items-baseline justify-between gap-3">
        <span className="truncate font-semibold">{m.account(deposit.account)}</span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">
          {m.toman(deposit.amount)}
        </span>
      </span>
      <span className="flex items-center justify-between gap-3">
        <span className="truncate text-sm text-text-2">
          {f.dateTime(deposit.occurred_at ?? deposit.received_at)}
        </span>
        <Chip tone={DEPOSIT_TONE[deposit.state]} small>
          {t(`deposits.state.${deposit.state}`)}
        </Chip>
      </span>
    </span>
  );
}

function ExpenseLine({ expense }: { expense: Expense }) {
  const f = useFormat();
  const m = useFinanceFormat();
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="flex items-baseline justify-between gap-3">
        <span className="truncate font-semibold">{expense.title}</span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">
          {m.money(expense.amount, expense.currency)}
        </span>
      </span>
      <span className="flex items-center justify-between gap-3">
        <span className="truncate text-sm text-text-2">{m.account(expense.account)}</span>
        <span className="shrink-0 text-xs text-text-2">
          {f.dateShort(expense.at ?? expense.created_at)}
        </span>
      </span>
    </span>
  );
}
