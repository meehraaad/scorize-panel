import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { ChoiceGroup, SelectField } from '@/components/ui/Choices';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon, type IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pager } from '@/components/ui/Pager';
import { PeriodFilter } from '@/components/ui/PeriodFilter';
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
const COLUMNS = ['when', 'account', 'what', 'amount', 'state', 'action'] as const;
/** Wide screens: one grid for the header and every row, the actions in a column of their own. */
const ROW_GRID =
  'lg:grid lg:grid-cols-[110px_minmax(0,0.9fr)_minmax(0,1.4fr)_150px_minmax(0,190px)_56px] lg:items-center lg:gap-5';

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
  const hasFilters = accounts.length > 1 || currencies.length > 1 || filter.tab === 'all';

  // Account, currency and source in one bar on top of the list; on a phone behind «فیلترها».
  const toolbar = hasFilters && (
    <div className="flex flex-col gap-3 border-b border-hair px-5 py-4 lg:px-8">
      <Button
        variant="outline"
        className="self-start lg:hidden"
        aria-expanded={showFilters || filtered}
        onClick={() => setShowFilters((shown) => !shown)}
      >
        <Icon name="settings" />
        {t('outgoing.filters')}
      </Button>
      <div
        className={`flex-wrap items-center gap-3 lg:flex ${showFilters || filtered ? 'flex' : 'hidden'}`}
      >
        {accounts.length > 1 && (
          <SelectField
            inline
            hideLabel
            label={t('outgoing.account')}
            value={filter.account ? String(filter.account) : ''}
            onChange={(value) => change({ account: value || null })}
            options={[
              { value: '', label: t('outgoing.allAccounts') },
              ...accounts.map((account) => ({ value: String(account.id), label: account.title })),
            ]}
          />
        )}
        {(currencies.length > 1 || filter.currency) && !filter.account && (
          <SelectField
            inline
            hideLabel
            label={t('outgoing.currency')}
            value={filter.currency ?? ''}
            onChange={(value) => change({ currency: value || null })}
            options={[
              { value: '', label: t('outgoing.allCurrencies') },
              ...currencies.map((value) => ({ value, label: t(`currency.${value}`) })),
            ]}
          />
        )}
        {filter.tab === 'all' && (
          <ChoiceGroup
            legend={t('outgoing.source')}
            hideLegend
            look="segmented"
            value={filter.source ?? 'all'}
            onChange={(value) => change({ source: value === 'all' ? null : value })}
            options={SOURCES.map((value) => ({ value, label: t(`outgoing.sources.${value}`) }))}
          />
        )}
      </div>
    </div>
  );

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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ChoiceGroup
          legend={t('outgoing.tabs.label')}
          hideLegend
          look="segmented"
          value={filter.tab}
          onChange={(value) => change({ tab: value === 'open' ? null : value })}
          options={[
            {
              value: 'open',
              label:
                data.open_count > 0
                  ? t('outgoing.tabs.openCount', { n: f.number(data.open_count) })
                  : t('outgoing.tabs.open'),
            },
            { value: 'all', label: t('outgoing.tabs.all') },
          ]}
        />
        <PeriodFilter
          label={t('outgoing.period')}
          value={period}
          options={OUTGOING_PERIODS.filter((value) => value !== 'range').map((value) => ({
            value,
            label: t(`outgoing.periods.${value}`),
          }))}
          onChange={(value) =>
            change({ period: value === 'any' ? null : value, from: null, to: null })
          }
          from={params.get('from') ?? ''}
          to={params.get('to') ?? ''}
          onRange={(from, to) => change({ period: 'range', from, to })}
        />
      </div>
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
        <Card aria-labelledby="outgoing-list" className="overflow-hidden">
          <h2 id="outgoing-list" className="sr-only">
            {t('outgoing.list')}
          </h2>
          {toolbar}
          <div
            aria-hidden="true"
            className={`hidden border-b border-hair px-8 py-3 text-sm text-text-2 ${ROW_GRID}`}
          >
            {COLUMNS.map((column) => (
              <span
                key={column}
                className={
                  column === 'amount' ? 'text-center' : column === 'action' ? 'sr-only' : ''
                }
              >
                {t(`outgoing.column.${column}`)}
              </span>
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

  const chip = (
    <Chip tone={STATE_TONE[state]} small>
      {t(`outgoing.state.${state}`)}
    </Chip>
  );
  return (
    <li
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-t border-hair px-5 py-4 first:border-t-0 lg:px-8 lg:py-3.5 ${ROW_GRID} ${
        row.state === 'open' ? 'bg-row-highlight' : ''
      }`}
    >
      <span className="text-sm tabular-nums max-lg:col-span-2 max-lg:row-start-3 max-lg:text-xs max-lg:text-text-2 lg:flex lg:flex-col">
        <span>{f.dateShort(row.at)}</span>
        <span className="text-xs text-text-2 max-lg:ms-1.5">{f.time(row.at)}</span>
      </span>
      <span className="flex min-w-0 flex-col text-sm max-lg:col-span-2 max-lg:row-start-4 max-lg:flex-row max-lg:gap-2 max-lg:text-xs max-lg:text-text-2">
        <span className="truncate">{m.account(row.account)}</span>
        <span className="text-xs text-text-2">
          {t(row.withdrawal ? 'outgoing.fromSms' : 'outgoing.manualSource')}
        </span>
      </span>
      <span className="flex min-w-0 flex-col text-sm max-lg:col-start-1 max-lg:row-start-2">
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
      <span className="text-lead font-bold tabular-nums max-lg:col-start-1 max-lg:row-start-1 lg:text-center lg:text-body">
        {m.signed('−', row.amount, row.currency)}
      </span>
      <span className="max-lg:col-start-2 max-lg:row-start-1 max-lg:justify-self-end">{chip}</span>
      <span className="flex justify-end max-lg:col-start-2 max-lg:row-start-2">
        {action && (
          <IconButton
            icon={action.icon}
            tone={row.ask ? 'primary' : 'muted'}
            onClick={onOpen}
            tip={action.label}
            aria-label={t('outgoing.actionFor', {
              action: action.label,
              amount: m.signed('−', row.amount, row.currency),
            })}
          />
        )}
      </span>
    </li>
  );
}
