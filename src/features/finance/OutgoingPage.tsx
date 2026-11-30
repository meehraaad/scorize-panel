import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { SelectField } from '@/components/ui/Choices';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon, type IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { LazyDatePicker } from '@/components/ui/LazyDatePicker';
import { Notice } from '@/components/ui/Notice';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pager } from '@/components/ui/Pager';
import { hasAnyPermission, hasPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { calendarKind } from '@/lib/i18n/useCalendar';
import { useFormat } from '@/lib/i18n/useFormat';
import {
  ALL_EXPENSES_PERMISSION,
  CURRENCY_CODE,
  OUTGOING_PERIODS,
  OWN_EXPENSES_PERMISSION,
  expenseAccountsQuery,
  outgoingFilterOf,
  outgoingPeriodOf,
  outgoingQuery,
  type Currency,
  type Explanation,
  type OutgoingRow,
} from './api';
import { useFinanceFormat } from './format';

const ExplainDialog = lazy(() => import('./components/ExplainDialog'));
const ExpenseDialog = lazy(() => import('./components/ExpenseDialog'));

const SOURCES = ['all', 'sms', 'manual'] as const;
const CURRENCIES = Object.keys(CURRENCY_CODE) as Currency[];
const COLUMNS = ['when', 'account', 'amount', 'what', 'state'] as const;
const ROW_GRID =
  'lg:grid lg:grid-cols-[120px_minmax(0,1fr)_150px_minmax(0,1.4fr)_minmax(0,200px)] lg:items-center lg:gap-4';

type Open = { kind: 'explain'; ask: Explanation } | { kind: 'expense'; row: OutgoingRow | null };

/**
 * «خروجی‌ها» (canvas board 4): every withdrawal the bank texted about and every expense booked by
 * hand, in one list, newest first. «نیاز به توضیح» holds the withdrawals no one has explained yet:
 * they aren't expenses in the reports until their holder (or finance) says what they were for.
 * Amounts stay in each account's own currency, never added together. Django: `outgoing/`,
 * `expenses/` (the expense keys; own-key holders see and book only on accounts they hold).
 */
export default function OutgoingPage() {
  const { t, i18n } = useTranslation('finance');
  const f = useFormat();
  const user = useUser();
  const [params, setParams] = useSearchParams();
  const filter = outgoingFilterOf(params, calendarKind(i18n.language));
  const period = outgoingPeriodOf(params);
  const { data } = useSuspenseQuery(outgoingQuery(filter));
  const accountsQuery = useQuery(expenseAccountsQuery);
  const accounts = accountsQuery.data?.results ?? [];
  // A currency filter only when there is a choice: more than one in use, no account picked.
  const currencies = CURRENCIES.filter((value) => accounts.some((item) => item.currency === value));
  const [open, setOpen] = useState<Open | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const books = hasAnyPermission(user, [ALL_EXPENSES_PERMISSION, OWN_EXPENSES_PERMISSION]);
  const answersAll = hasPermission(user, ALL_EXPENSES_PERMISSION);
  const pages = Math.max(1, Math.ceil(data.count / data.page_size));
  const filtered = Boolean(
    filter.account ?? filter.currency ?? filter.source ?? filter.from ?? filter.to,
  );

  const change = (values: Record<string, string | null>) =>
    setParams(
      (current) => {
        for (const [key, value] of Object.entries(values))
          if (value === null) current.delete(key);
          else current.set(key, value);
        if (!('page' in values)) current.delete('page');
        return current;
      },
      { replace: true },
    );
  const mayExplain = (ask: Explanation) => answersAll || ask.holder?.id === user.staff?.id;

  return (
    <PageStack>
      <PageHeader
        title={t('outgoing.title')}
        subtitle={t('outgoing.subtitle')}
        actions={
          books && (
            <Button onClick={() => setOpen({ kind: 'expense', row: null })}>
              <Icon name="plus" />
              {t('outgoing.book')}
            </Button>
          )
        }
      />

      <FilterTabs
        label={t('outgoing.tabs.label')}
        value={filter.tab}
        onChange={(value) => change({ tab: value === 'open' ? null : value })}
        options={[
          {
            value: 'open',
            label: t('outgoing.tabs.open'),
            ...(data.open_count > 0 ? { count: f.number(data.open_count) } : {}),
          },
          { value: 'all', label: t('outgoing.tabs.all') },
        ]}
      />

      <div className="flex flex-col gap-3">
        <Button
          variant="outline"
          className="self-start lg:hidden"
          aria-expanded={showFilters || filtered}
          onClick={() => setShowFilters((shown) => !shown)}
        >
          <Icon name="settings" />
          {t('outgoing.filters')}
        </Button>
        {accountsQuery.isError && (
          <Notice tone="error">
            {t('outgoing.accountsError')}{' '}
            <button
              type="button"
              onClick={() => void accountsQuery.refetch()}
              className="font-semibold text-primary-text underline-offset-4 hover:underline"
            >
              {t('expense.retry')}
            </button>
          </Notice>
        )}
        <div className={`flex-col gap-3 lg:flex ${showFilters || filtered ? 'flex' : 'hidden'}`}>
          <div className="flex flex-wrap items-end gap-3">
            {accounts.length > 1 && (
              <div className="min-w-52">
                <SelectField
                  label={t('outgoing.account')}
                  value={filter.account ? String(filter.account) : ''}
                  onChange={(value) => change({ account: value || null })}
                  options={[
                    { value: '', label: t('outgoing.allAccounts') },
                    ...accounts.map((account) => ({
                      value: String(account.id),
                      label: account.title,
                    })),
                  ]}
                />
              </div>
            )}
            {(currencies.length > 1 || filter.currency) && !filter.account && (
              <div className="min-w-40">
                <SelectField
                  label={t('outgoing.currency')}
                  value={filter.currency ?? ''}
                  onChange={(value) => change({ currency: value || null })}
                  options={[
                    { value: '', label: t('outgoing.allCurrencies') },
                    ...currencies.map((value) => ({ value, label: t(`currency.${value}`) })),
                  ]}
                />
              </div>
            )}
            {filter.tab === 'all' && (
              <FilterTabs
                look="pills"
                label={t('outgoing.source')}
                value={filter.source ?? 'all'}
                onChange={(value) => change({ source: value === 'all' ? null : value })}
                options={SOURCES.map((value) => ({ value, label: t(`outgoing.sources.${value}`) }))}
              />
            )}
          </div>
          <FilterTabs
            look="pills"
            label={t('outgoing.period')}
            value={period}
            onChange={(value) => change({ period: value === 'any' ? null : value })}
            options={OUTGOING_PERIODS.map((value) => ({
              value,
              label: t(`outgoing.periods.${value}`),
            }))}
          />
          {period === 'range' && (
            <div className="grid gap-3 sm:grid-cols-2 lg:max-w-xl">
              <LazyDatePicker
                label={t('outgoing.from')}
                value={params.get('from') ?? ''}
                onChange={(value) => change({ from: value || null })}
                clearable
              />
              <LazyDatePicker
                label={t('outgoing.to')}
                value={params.get('to') ?? ''}
                onChange={(value) => change({ to: value || null })}
                clearable
              />
            </div>
          )}
        </div>
      </div>

      {data.results.length === 0 ? (
        filter.tab === 'open' && !filtered ? (
          <EmptyState
            variant="card"
            icon="check"
            title={t('outgoing.emptyOpen.title')}
            action={
              <Button variant="outline" onClick={() => change({ tab: 'all' })}>
                {t('outgoing.seeAll')}
              </Button>
            }
          >
            {t('outgoing.emptyOpen.text')}
          </EmptyState>
        ) : (
          <EmptyState variant="card" icon="list">
            {t('outgoing.empty')}
          </EmptyState>
        )
      ) : (
        <Card aria-labelledby="outgoing-list">
          <h2 id="outgoing-list" className="sr-only">
            {t('outgoing.list')}
          </h2>
          <div
            aria-hidden="true"
            className={`hidden px-8 pt-5 pb-2 text-[13px] text-text-2 ${ROW_GRID}`}
          >
            {COLUMNS.map((column) => (
              <span key={column}>{t(`outgoing.column.${column}`)}</span>
            ))}
          </div>
          <ul className="m-0 list-none p-0">
            {data.results.map((row) => (
              <OutgoingLine
                key={row.key}
                row={row}
                mayExplain={row.ask ? mayExplain(row.ask) : false}
                onOpen={() =>
                  setOpen(row.ask ? { kind: 'explain', ask: row.ask } : { kind: 'expense', row })
                }
              />
            ))}
          </ul>
        </Card>
      )}
      {pages > 1 && (
        <Pager
          page={filter.page ?? 1}
          pages={pages}
          onPage={(page) => change({ page: page > 1 ? String(page) : null })}
        />
      )}
      <p className="m-0 text-xs leading-6 text-text-2">{t('outgoing.note')}</p>

      <Suspense fallback={null}>
        {open?.kind === 'explain' && <ExplainDialog ask={open.ask} onClose={() => setOpen(null)} />}
        {open?.kind === 'expense' && (
          <ExpenseDialog expense={open.row?.expense ?? null} onClose={() => setOpen(null)} />
        )}
      </Suspense>
    </PageStack>
  );
}

const STATE_TONE: Record<'open' | 'suggested' | 'explained' | 'manual', ChipTone> = {
  open: 'warn',
  suggested: 'info',
  explained: 'good',
  manual: 'neutral',
};

function OutgoingLine({
  row,
  mayExplain,
  onOpen,
}: {
  row: OutgoingRow;
  mayExplain: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const state = row.ask?.match ? 'suggested' : row.state;
  const expense = row.expense;
  const what = row.ask
    ? row.ask.match
      ? t('outgoing.maybe', {
          title: row.ask.match.title || t(`category.${row.ask.match.category}`),
        })
      : row.ask.holder
        ? t('outgoing.holder', { name: row.ask.holder.name })
        : t('outgoing.noHolder')
    : null;
  // Known actions as icons, named by their tip and label: explain (a pen), check a suggested
  // match, or see an expense's details.
  const action: { icon: IconName; label: string } | null = row.ask
    ? mayExplain
      ? row.ask.match
        ? { icon: 'fileCheck', label: t('outgoing.review') }
        : { icon: 'pen', label: t('outgoing.explain') }
      : null
    : { icon: 'eye', label: t('outgoing.open') };

  return (
    <li
      className={`flex flex-col gap-2 px-5 py-4 shadow-[inset_0_1px_0_var(--hair)] lg:px-8 lg:py-3.5 ${ROW_GRID} ${
        row.state === 'open' ? 'bg-row-highlight' : ''
      }`}
    >
      <span className="order-2 flex items-center gap-2 text-sm text-text-2 tabular-nums lg:order-none lg:flex-col lg:items-start lg:gap-0 lg:text-text">
        <span>{f.dateShort(row.at)}</span>
        <span className="text-xs text-text-2">{f.time(row.at)}</span>
      </span>
      <span className="order-2 flex flex-wrap items-center gap-x-2 text-sm lg:order-none lg:flex-col lg:items-start lg:gap-0">
        <span>{m.account(row.account)}</span>
        <span className="text-xs text-text-2">
          {t(row.withdrawal ? 'outgoing.fromSms' : 'outgoing.manualSource')}
        </span>
      </span>
      <span className="order-1 flex items-center justify-between gap-3 lg:order-none">
        <span className="text-lead font-bold tabular-nums lg:text-body">
          {t('explain.out', { amount: m.money(row.amount, row.currency) })}
        </span>
        <span className="lg:hidden">
          <Chip tone={STATE_TONE[state]} small>
            {t(`outgoing.state.${state}`)}
          </Chip>
        </span>
      </span>
      <span className="order-3 flex min-w-0 flex-col text-sm lg:order-none">
        {expense ? (
          <>
            <span className="truncate">
              <span className="font-semibold">{t(`category.${expense.category}`)}</span>
              {expense.title && <span>{t('outgoing.titleOf', { title: expense.title })}</span>}
            </span>
            {expense.by && (
              <span className="text-xs text-text-2">
                {t(row.state === 'explained' ? 'outgoing.explainedBy' : 'outgoing.bookedBy', {
                  name: expense.by.name,
                })}
              </span>
            )}
          </>
        ) : (
          <span className={row.ask?.match ? 'text-info' : 'text-text-2'}>{what}</span>
        )}
      </span>
      <span className="order-4 flex items-center justify-between gap-3 lg:order-none lg:justify-start">
        <span className="hidden lg:inline">
          <Chip tone={STATE_TONE[state]} small>
            {t(`outgoing.state.${state}`)}
          </Chip>
        </span>
        {action && (
          <IconButton
            icon={action.icon}
            tone={row.ask ? 'primary' : 'muted'}
            className={row.ask ? '' : 'lg:ms-auto'}
            onClick={onOpen}
            tip={action.label}
            aria-label={t('outgoing.actionFor', {
              action: action.label,
              amount: t('explain.out', { amount: m.money(row.amount, row.currency) }),
            })}
          />
        )}
      </span>
    </li>
  );
}
