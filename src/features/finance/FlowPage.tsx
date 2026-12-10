import { useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSearchParams } from '@/lib/router/searchParams';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { PeriodFilter } from '@/components/ui/PeriodFilter';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatGrid } from '@/components/ui/StatGrid';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { calendarKind } from '@/lib/i18n/useCalendar';
import { useFormat } from '@/lib/i18n/useFormat';
import {
  EXPENSES_PERMISSIONS,
  FLOW_PERIODS,
  flowFilterOf,
  flowPeriodOf,
  flowQuery,
  type BalanceGap,
  type Currency,
  type FlowAccount,
  type FlowCheck,
  type FlowCurrency,
} from './api';
import { GapCard } from './components/GapCard';
import { useFinanceFormat } from './format';

const GapDialog = lazy(() => import('./components/GapDialog'));

const CHECK_TONE: Record<Exclude<FlowCheck, 'gap'>, ChipTone> = {
  ok: 'good',
  no_balance: 'neutral',
  no_sms: 'neutral',
};

/**
 * «گردش و مغایرت» (canvas board 6): per currency, what came in and went out of every account, and
 * whether each bank account's balance agrees with its bank's messages. An account with an open gap
 * shows the messages between the two balances that don't add up; the others are one line each.
 * Currencies are never added together. Django: `flow/` (`can_generate_payment_reports`).
 */
export default function FlowPage() {
  const { t, i18n } = useTranslation('finance');
  const user = useUser();
  const [params, setParams] = useSearchParams();
  const period = flowPeriodOf(params);
  const { data } = useSuspenseQuery(flowQuery(flowFilterOf(params, calendarKind(i18n.language))));
  const [explaining, setExplaining] = useState<{ gap: BalanceGap; account: FlowAccount } | null>(
    null,
  );
  const asked = params.get('currency');
  const total = data.currencies.find((row) => row.currency === asked) ?? data.currencies[0];
  const accounts = total
    ? data.accounts.filter((row) => row.account.currency === total.currency)
    : [];
  const withGaps = accounts.filter((row) => row.check === 'gap');
  const others = accounts.filter((row) => row.check !== 'gap');
  const seesOutgoing = hasAnyPermission(user, EXPENSES_PERMISSIONS);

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

  return (
    <PageStack>
      <PageHeader title={t('flow.title')} subtitle={t('flow.subtitle')} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        {total && data.currencies.length > 1 ? (
          <CurrencySwitch
            value={total.currency}
            options={data.currencies}
            onChange={(value) =>
              change({ currency: value === data.currencies[0]?.currency ? null : value })
            }
          />
        ) : (
          <span />
        )}
        <PeriodFilter
          label={t('flow.period')}
          value={period}
          options={FLOW_PERIODS.filter((value) => value !== 'range').map((value) => ({
            value,
            label: t(`flow.periods.${value}`),
          }))}
          onChange={(value) =>
            change({ period: value === 'month' ? null : value, from: null, to: null })
          }
          from={params.get('from') ?? ''}
          to={params.get('to') ?? ''}
          onRange={(from, to) => change({ period: 'range', from, to })}
        />
      </div>

      {!total ? (
        <EmptyState variant="card" icon="chart" title={t('flow.empty.title')}>
          {t('flow.empty.text')}
        </EmptyState>
      ) : (
        <>
          <Totals total={total} />

          {withGaps.length === 0 ? (
            others.some((row) => row.check === 'ok') && (
              <p className="m-0 flex items-center gap-2 text-sm font-semibold text-good">
                {t('flow.allFit')}
              </p>
            )
          ) : (
            <section aria-labelledby="flow-gaps" className="flex flex-col gap-4">
              <h2 id="flow-gaps" className="sr-only">
                {t('flow.gapsHeading')}
              </h2>
              {withGaps.map((row) => (
                <GapCard
                  key={row.account.id}
                  row={row}
                  onExplain={(gap) => setExplaining({ gap, account: row })}
                />
              ))}
            </section>
          )}

          {others.length > 0 && (
            <section aria-labelledby="flow-accounts" className="flex flex-col gap-3">
              <h2 id="flow-accounts" className="m-0 font-display text-section font-bold">
                {t('flow.accountsHeading')}
              </h2>
              <ul className="m-0 grid list-none gap-3 p-0 lg:grid-cols-2">
                {others.map((row) => (
                  <AccountLine key={row.account.id} row={row} seesOutgoing={seesOutgoing} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      <p className="m-0 text-xs leading-6 text-text-2">{t('flow.note')}</p>

      <Suspense fallback={null}>
        {explaining && (
          <GapDialog
            gap={explaining.gap}
            account={explaining.account}
            onClose={() => setExplaining(null)}
          />
        )}
      </Suspense>
    </PageStack>
  );
}

/**
 * Which currency's money the page sums: one dark track, the open balance gaps of each currency on
 * its part. Currencies are never added together.
 */
function CurrencySwitch({
  value,
  options,
  onChange,
}: {
  value: Currency;
  options: FlowCurrency[];
  onChange: (value: Currency) => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  return (
    <div
      role="group"
      aria-label={t('flow.currency')}
      className="inline-flex gap-0.5 rounded-full bg-hero p-1 max-sm:w-full"
    >
      {options.map((row) => (
        <button
          key={row.currency}
          type="button"
          aria-pressed={row.currency === value}
          onClick={() => onChange(row.currency)}
          className="flex min-h-11 flex-auto items-center justify-center gap-1.5 rounded-full px-3 text-[15px] font-bold whitespace-nowrap text-on-hero-2 hover:text-on-hero focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus aria-pressed:bg-on-hero aria-pressed:text-hero sm:gap-2 sm:px-5"
        >
          {t(`currency.${row.currency}`)}
          {row.open_gaps > 0 && (
            <span className="rounded-full bg-hero-current px-2 text-xs leading-5 font-bold text-hero">
              {t('flow.gapCount', { n: f.number(row.open_gaps) })}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

function Totals({ total }: { total: FlowCurrency }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const signed = m.signed;
  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-sm font-semibold text-text-2">
        {t('flow.totals', { currency: t(`currency.${total.currency}`) })}
      </p>
      <StatGrid
        compact
        label={t('flow.totals', { currency: t(`currency.${total.currency}`) })}
        stats={[
          { label: t('flow.stat.in'), value: signed('+', total.in), tone: 'good' },
          { label: t('flow.stat.out'), value: signed('−', total.out - total.unexplained) },
          {
            label: t('flow.stat.unexplained'),
            value: signed('−', total.unexplained),
            ...(total.unexplained ? { tone: 'urgent' as const } : {}),
          },
          {
            label: t('flow.stat.gaps'),
            value: f.number(total.open_gaps),
            unit: t('flow.stat.gapsUnit'),
            ...(total.open_gaps ? { tone: 'urgent' as const } : {}),
          },
        ]}
      />
      {total.moved > 0 && (
        <p className="m-0 text-sm text-text-2">
          {t('flow.moved', { amount: m.money(total.moved, total.currency) })}
        </p>
      )}
    </div>
  );
}

function AccountLine({ row, seesOutgoing }: { row: FlowAccount; seesOutgoing: boolean }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const money = (amount: number) => m.money(amount, row.account.currency);
  const check = row.check === 'gap' ? 'ok' : row.check;
  const closed = row.gaps.filter((gap) => gap.state !== 'open');
  return (
    <li className="flex flex-col gap-3 rounded-card-sm bg-surface px-5 py-4 shadow-panel">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className="flex min-w-0 flex-col">
          <span className="font-semibold">
            {row.kind === 'cash' ? row.account.title : m.account(row.account)}
          </span>
          {!row.active && <span className="text-xs text-text-2">{t('flow.inactive')}</span>}
        </span>
        <Chip tone={CHECK_TONE[check]} small>
          {t(`flow.check.${check}`)}
        </Chip>
      </div>
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
        <Figure
          label={t('flow.in')}
          value={m.signed('+', row.in.total, row.account.currency)}
          tone="text-good"
        />
        <Figure label={t('flow.out')} value={m.signed('−', row.out.total, row.account.currency)} />
        {(row.transfers.in > 0 || row.transfers.out > 0) && (
          <Figure
            label={t('flow.transfers')}
            value={t('flow.transfersValue', {
              into: money(row.transfers.in),
              out: money(row.transfers.out),
            })}
          />
        )}
        {row.bank && (
          <>
            <Figure label={t('flow.bankBalance')} value={money(row.bank.balance)} />
            <Figure label={t('flow.ourBalance')} value={money(row.bank.ledger)} />
          </>
        )}
      </dl>
      {row.bank && row.bank.difference !== 0 && (
        <p className="m-0 text-xs leading-5 text-text-2">
          {t('flow.ledgerDifference', {
            amount: money(Math.abs(row.bank.difference)),
            when: f.dateShort(row.bank.at),
          })}
        </p>
      )}
      {row.open_asks > 0 &&
        (seesOutgoing ? (
          <Link
            to="/finance/outgoing"
            className="text-sm font-semibold text-primary-text underline-offset-4 hover:underline"
          >
            {t('flow.asks', { n: f.number(row.open_asks) })}
          </Link>
        ) : (
          <p className="m-0 text-sm text-warn">{t('flow.asks', { n: f.number(row.open_asks) })}</p>
        ))}
      {closed.map((gap) => (
        <p key={gap.id} className="m-0 text-xs leading-5 text-text-2">
          {gap.state === 'resolved'
            ? t('flow.resolved', { when: f.dateShort(gap.after.at) })
            : t('flow.explained', { note: gap.note, name: gap.by?.name ?? '—' })}
        </p>
      ))}
    </li>
  );
}

function Figure({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-text-2">{label}</dt>
      <dd className={`m-0 font-semibold tabular-nums ${tone}`}>{value}</dd>
    </div>
  );
}
