import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Card } from '@/components/ui/Card';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { ChoiceGroup, SelectField } from '@/components/ui/Choices';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pager } from '@/components/ui/Pager';
import { PeriodFilter } from '@/components/ui/PeriodFilter';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useSession } from '@/lib/auth/session';
import { calendarKind } from '@/lib/i18n/useCalendar';
import { useFormat } from '@/lib/i18n/useFormat';
import {
  ACCOUNTS_PERMISSIONS,
  RECEIVED_PERIODS,
  accountsQuery,
  periodOf,
  receivedFilterOf,
  receivedQuery,
  type Proof,
  type ReceivedMethod,
  type ReceivedRow,
} from './api';
import { useFinanceFormat } from './format';

const ReceivedDetailDialog = lazy(() => import('./components/ReceivedDetailDialog'));

const METHODS = ['all', 'online', 'card'] as const;
const PROOF_TONE: Record<Proof['kind'], ChipTone> = {
  deposit: 'good',
  gateway: 'info',
  receipt: 'neutral',
  legacy: 'neutral',
};
const COLUMNS = ['when', 'who', 'amount', 'where', 'proof', 'invoice'] as const;
const CENTRED = new Set<string>(['amount']);

/**
 * «دریافت‌ها» (canvas board 5): money that really came in, by when it landed (the bank's time when a
 * deposit proves it, else the payment date), each currency summed apart and never mixed. A total
 * filters the list to its currency. Django: `received/` (`can_generate_payment_reports`).
 */
export default function ReceivedPage() {
  const { t, i18n } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const [params, setParams] = useSearchParams();
  const filter = receivedFilterOf(params, calendarKind(i18n.language));
  const { data } = useSuspenseQuery(receivedQuery(filter));
  const period = periodOf(params);
  const user = useSession();
  // The account filter lists the accounts only for those who may see them.
  const accounts = useQuery({
    ...accountsQuery,
    enabled: Boolean(user && hasAnyPermission(user, ACCOUNTS_PERMISSIONS)),
  }).data;
  const pages = Math.max(1, Math.ceil(data.count / data.page_size));
  const openId = Number(params.get('open')) || null;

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

  return (
    <PageStack>
      <PageHeader title={t('received.title')} subtitle={t('received.subtitle')} />
      <div role="group" aria-label={t('received.totals')} className="grid gap-3 sm:grid-cols-3">
        {data.totals.length === 0 ? (
          <Card className="p-5 text-sm text-text-2">{t('received.noTotals')}</Card>
        ) : (
          data.totals.map((total) => {
            const on = filter.currency === total.currency;
            return (
              <button
                key={total.currency}
                type="button"
                aria-pressed={on}
                onClick={() => change({ currency: on ? null : total.currency })}
                className={`flex flex-col gap-1 rounded-3xl bg-surface p-5 text-start shadow-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  on ? 'shadow-[inset_0_0_0_2px_var(--primary)]' : ''
                }`}
              >
                <span className="text-sm text-text-2">{t(`currency.${total.currency}`)}</span>
                <span className="font-display text-2xl font-bold tabular-nums">
                  {m.money(total.amount, total.currency)}
                </span>
                <span className="text-xs text-text-2">
                  {t('received.count', { n: f.number(total.count) })}
                </span>
              </button>
            );
          })
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {accounts && accounts.results.length > 0 && (
          <SelectField
            inline
            hideLabel
            label={t('received.account')}
            value={filter.account ? String(filter.account) : ''}
            onChange={(value) => change({ account: value || null })}
            options={[
              { value: '', label: t('received.allAccounts') },
              ...accounts.results.map((account) => ({
                value: String(account.id),
                label: account.title,
              })),
            ]}
          />
        )}
        <ChoiceGroup
          legend={t('received.method')}
          hideLegend
          look="segmented"
          value={filter.method ?? 'all'}
          onChange={(value) => change({ method: value === 'all' ? null : value })}
          options={METHODS.map((value) => ({ value, label: t(`received.methods.${value}`) }))}
        />
        <span className="hidden flex-1 lg:block" />
        <PeriodFilter
          label={t('received.period')}
          value={period}
          options={RECEIVED_PERIODS.filter((value) => value !== 'range').map((value) => ({
            value,
            label: t(`received.periods.${value}`),
          }))}
          onChange={(value) =>
            change({ period: value === 'month' ? null : value, from: null, to: null })
          }
          from={params.get('from') ?? ''}
          to={params.get('to') ?? ''}
          onRange={(from, to) => change({ period: 'range', from, to })}
        />
      </div>

      {data.results.length === 0 ? (
        <EmptyState variant="card" icon="chart">
          {t('received.empty')}
        </EmptyState>
      ) : (
        <Card aria-labelledby="received-list">
          <h2 id="received-list" className="sr-only">
            {t('received.list')}
          </h2>
          <div className="relative overflow-x-auto pb-2">
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr className="text-[13px] text-text-2">
                  {COLUMNS.map((column) => (
                    <th
                      key={column}
                      scope="col"
                      className={`px-3 py-3 font-medium first:ps-5 last:pe-5 lg:first:ps-8 lg:last:pe-8 ${CENTRED.has(column) ? 'text-center' : 'text-start'}`}
                    >
                      {t(`received.column.${column}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.results.map((row) => (
                  <ReceivedLine
                    key={row.id}
                    row={row}
                    onOpen={() => change({ open: String(row.id), page: params.get('page') })}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {pages > 1 && (
        <Pager
          page={filter.page ?? 1}
          pages={pages}
          onPage={(page) => change({ page: page > 1 ? String(page) : null })}
        />
      )}
      <p className="m-0 text-xs leading-6 text-text-2">{t('received.note')}</p>
      {openId !== null && (
        <Suspense fallback={null}>
          <ReceivedDetailDialog
            id={openId}
            onClose={() => change({ open: null, page: params.get('page') })}
          />
        </Suspense>
      )}
    </PageStack>
  );
}

/** A row opens its payment (`?open=`): the whole row for a pointer, the invoice number for the keyboard. */
function ReceivedLine({ row, onOpen }: { row: ReceivedRow; onOpen: () => void }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const when = row.received_at ?? row.payment_date;
  const method: ReceivedMethod = row.method;
  return (
    <tr
      onClick={onOpen}
      className="cursor-pointer shadow-[inset_0_1px_0_var(--hair)] hover:bg-row-highlight"
    >
      <td className="px-3 py-3 ps-5 text-sm lg:ps-8">
        {when ? (
          <span className="flex flex-col">
            <span className="tabular-nums">{f.dateShort(when)}</span>
            <span className="text-xs text-text-2 tabular-nums">
              {t(row.received_known ? 'received.timeBank' : 'received.timePaid', {
                time: f.time(when),
              })}
            </span>
          </span>
        ) : (
          <span className="text-text-2">{t('received.noTime')}</span>
        )}
      </td>
      <td className="px-3 py-3 text-sm">
        <span className="flex flex-col">
          <span className="font-semibold">{row.customer?.name ?? t('receipts.noCustomer')}</span>
          <span className="text-xs text-text-2">
            {f.list(row.items.map((item) => t(`items.${item}`)))}
          </span>
        </span>
      </td>
      <td className="px-3 py-3 text-center text-sm font-semibold tabular-nums">
        {m.money(row.amount, row.currency)}
      </td>
      <td className="px-3 py-3 text-sm">
        <span className="flex flex-col">
          <span>{m.account(row.account)}</span>
          <span className="text-xs text-text-2">
            {t(`received.methods.${method === 'unknown' ? 'unknown' : method}`)}
          </span>
        </span>
      </td>
      <td className="px-3 py-3">
        <Chip tone={PROOF_TONE[row.proof.kind]} small>
          {t(`proof.${row.proof.kind}`, {
            ref: f.digits(row.proof.ref ?? ''),
            name: row.proof.by ?? t('decision.system'),
          })}
        </Chip>
      </td>
      <td className="px-3 py-3 pe-5 text-sm tabular-nums lg:pe-8">
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={t('receivedDetail.open', { invoice: m.invoice(row.id) })}
          onClick={(event) => {
            event.stopPropagation();
            onOpen();
          }}
          className="-mx-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 font-semibold text-primary-text hover:bg-tint focus-visible:outline-2 focus-visible:outline-focus"
        >
          {m.invoice(row.id)}
          <Icon name="chevronEnd" size={16} />
        </button>
      </td>
    </tr>
  );
}
