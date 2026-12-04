import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { BackLink } from '@/components/ui/BackLink';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { Pager } from '@/components/ui/Pager';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { calendarKind } from '@/lib/i18n/useCalendar';
import { useFormat } from '@/lib/i18n/useFormat';
import {
  accountsQuery,
  flowFilterOf,
  flowQuery,
  REPORTS_PERMISSION,
  type BalanceGap,
  type Currency,
} from './api';
import { ledgerQuery, overviewQuery, type LedgerRow } from './boardApi';
import { TONE_CLASS, cardTone, cardTones } from './cardTone';
import { AccountHero, DetailsCard, SaleCard } from './components/AccountParts';
import { BalanceCurve } from './components/Wallet';
import { DevicesCard } from './components/DevicesCard';
import { useFinanceFormat } from './format';

const AccountDialog = lazy(() => import('./components/AccountDialog'));
const GapDialog = lazy(() => import('./components/GapDialog'));
const PasteDialog = lazy(() => import('./components/PasteDialog'));

/** Rows of the ledger shown before «دیدن همه» (the board shows the latest few). */
const FIRST_ROWS = 8;

/**
 * «یک حساب» (design board «یک حساب»): the account as its card in its own colour (our balance, this
 * month's in and out), whether it agrees with the bank (the chain of messages and «با یک جمله
 * توضیح بدهید»), the latest of what our books moved on it with the balance after each, and three
 * side cards: sales and auto-confirm, its bank SMS (phones, pairing, senders), and its details
 * (edit, history, turning it off). Django: `accounts/<id>/`, `overview/`, `accounts/<id>/ledger/`,
 * `flow/` (the gap, with the reports key).
 */
export default function AccountPage() {
  const { t, i18n } = useTranslation('finance');
  const m = useFinanceFormat();
  const user = useUser();
  const { id } = useParams();
  const { data: accounts } = useSuspenseQuery(accountsQuery);
  const overview = useQuery(overviewQuery);
  const account = accounts.results.find((item) => String(item.id) === id);
  const [page, setPage] = useState(1);
  const [all, setAll] = useState(false);
  const ledger = useQuery({ ...ledgerQuery(Number(id), page), enabled: account !== undefined });
  const seesReports = hasAnyPermission(user, [REPORTS_PERMISSION]);
  const flow = useQuery({
    ...flowQuery(flowFilterOf(new URLSearchParams(), calendarKind(i18n.language))),
    enabled: seesReports && account !== undefined,
  });
  const [editing, setEditing] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const [pasting, setPasting] = useState(false);

  if (!account)
    return (
      <PageStack>
        <BackLink to="/finance/accounts?view=accounts">{t('assets.title')}</BackLink>
        <EmptyState variant="card" icon="card" title={t('account.missing')}>
          {t('account.missingText')}
        </EmptyState>
      </PageStack>
    );

  const row = overview.data?.accounts.find((item) => item.account.id === account.id);
  // The same colour as its card on «حساب‌ها و صندوق‌ها»: worked out over the same cards.
  const tone =
    (overview.data &&
      cardTones(overview.data.accounts.map((item) => item.account)).get(account.id)) ||
    cardTone(account);
  const flowRow = flow.data?.accounts.find((item) => item.account.id === account.id);
  const gap = flowRow?.gaps.find((item) => item.state === 'open');
  const pages = ledger.data ? Math.max(1, Math.ceil(ledger.data.count / ledger.data.page_size)) : 1;
  const rows = ledger.data
    ? all
      ? ledger.data.results
      : ledger.data.results.slice(0, FIRST_ROWS)
    : [];

  const mayPaste = account.kind === 'account' && account.is_active && account.currency === 'toman';
  return (
    <PageStack>
      <BackLink to="/finance/accounts?view=accounts">{t('assets.title')}</BackLink>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-6">
        <div className="flex min-w-0 flex-col gap-5">
          <AccountHero
            account={account}
            row={row}
            main={overview.data?.main_currency}
            tone={TONE_CLASS[tone]}
          />
          {row && row.balance < 0 && (
            <section
              aria-labelledby="account-below"
              className="flex flex-wrap items-start gap-4 rounded-[26px] border border-danger/30 bg-surface p-5 lg:p-6"
            >
              <span
                aria-hidden="true"
                className="flex size-12 flex-none items-center justify-center rounded-2xl bg-danger-tint text-danger"
              >
                <Icon name="alert" size={24} />
              </span>
              <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-1.5">
                <h2 id="account-below" className="m-0 text-[17px] font-extrabold">
                  {t('account.belowTitle', {
                    amount: m.short('', -row.balance, account.currency),
                  })}
                </h2>
                <p className="m-0 text-sm leading-7 text-text-2">{t('account.belowText')}</p>
                {mayPaste && row.check !== 'gap' && (
                  <div className="mt-2 flex flex-wrap gap-2.5">
                    <Button variant="dark" onClick={() => setPasting(true)}>
                      {t('account.paste')}
                    </Button>
                  </div>
                )}
              </div>
            </section>
          )}
          {row?.trend && row.trend.length > 1 && (
            <BalanceCurve values={row.trend} currency={account.currency} />
          )}
          {row?.check === 'gap' && (
            <section
              aria-labelledby="account-gap"
              className="flex flex-col gap-4 rounded-[26px] border border-warn/40 bg-surface p-5 lg:p-6"
            >
              <div className="flex flex-col gap-1">
                <h2
                  id="account-gap"
                  className="m-0 flex items-center gap-2.5 text-[17px] font-extrabold"
                >
                  <span className="size-2.5 flex-none rounded-full bg-amber" aria-hidden="true" />
                  {(row.difference ?? 0) > 0
                    ? t('account.gapMore', {
                        amount: m.money(Math.abs(row.difference ?? 0), account.currency),
                      })
                    : t('account.gapLess', {
                        amount: m.money(Math.abs(row.difference ?? 0), account.currency),
                      })}
                </h2>
                <p className="m-0 text-sm leading-6 text-text-2">
                  {t('assets.gapWhy', { holder: row.holder?.name ?? t('assets.theHolder') })}
                </p>
              </div>
              {gap && <Chain gap={gap} currency={account.currency} />}
              <div className="flex flex-wrap justify-end gap-2.5">
                {gap && flowRow && gap.may_explain && (
                  <Button variant="outline" onClick={() => setExplaining(true)}>
                    {t('account.explainGap')}
                  </Button>
                )}
                {mayPaste && (
                  <Button variant="dark" onClick={() => setPasting(true)}>
                    {t('account.paste')}
                  </Button>
                )}
              </div>
            </section>
          )}
          {mayPaste && row?.check !== 'gap' && !(row && row.balance < 0) && (
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setPasting(true)}>
                {t('account.paste')}
              </Button>
            </div>
          )}
          <section
            aria-labelledby="account-ledger"
            className="flex flex-col overflow-hidden rounded-[26px] border border-hair bg-surface"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-4 lg:px-6">
              <h2 id="account-ledger" className="m-0 font-display text-[17px] font-extrabold">
                {t('account.ledger')}
              </h2>
              <Link
                to={`/finance/transactions?account=${String(account.id)}`}
                className="text-sm font-semibold text-primary-text underline-offset-4 hover:underline"
              >
                {t('account.allInTransactions')}
              </Link>
            </div>
            {ledger.isPending ? (
              <div className="p-5">
                <SkeletonRows rows={4} />
              </div>
            ) : !ledger.data || ledger.data.results.length === 0 ? (
              <p className="m-0 px-5 pb-5 text-sm text-text-2 lg:px-6">{t('account.noLedger')}</p>
            ) : (
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-canvas text-[12px] text-text-2">
                    <th scope="col" className="px-5 py-2.5 text-start font-semibold lg:px-6">
                      {t('account.columns.what')}
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-end font-semibold">
                      {t('account.columns.amount')}
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-2.5 text-end font-semibold max-sm:hidden lg:px-6"
                    >
                      {t('account.columns.balance')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((item) => (
                    <LedgerLine
                      key={`${item.kind}${String(item.id)}`}
                      item={item}
                      currency={account.currency}
                    />
                  ))}
                </tbody>
              </table>
            )}
            {ledger.data && !all && ledger.data.count > FIRST_ROWS && (
              <button
                type="button"
                onClick={() => setAll(true)}
                className="min-h-12 border-t border-hair text-sm font-semibold text-primary-text hover:bg-canvas"
              >
                {t('account.showAll')}
              </button>
            )}
          </section>
          {all && pages > 1 && (
            <Pager page={page} pages={pages} pending={ledger.isFetching} onPage={setPage} />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <SaleCard
            key={`sale-${String(account.id)}`}
            account={account}
            managesAll={accounts.manages_all}
          />
          {account.kind === 'account' && (
            <DevicesCard
              key={account.id}
              account={account}
              accounts={accounts.results}
              managesAll={accounts.manages_all}
            />
          )}
          <DetailsCard
            key={`details-${String(account.id)}`}
            account={account}
            accounts={accounts.results}
            managesAll={accounts.manages_all}
            onEdit={() => setEditing(true)}
          />
        </div>
      </div>
      <Suspense fallback={null}>
        {editing && (
          <AccountDialog
            account={account}
            manager={accounts.manages_all}
            onClose={() => setEditing(false)}
          />
        )}
        {pasting && <PasteDialog account={account} onClose={() => setPasting(false)} />}
        {explaining && gap && flowRow && (
          <GapDialog gap={gap} account={flowRow} onClose={() => setExplaining(false)} />
        )}
      </Suspense>
    </PageStack>
  );
}

function LedgerLine({ item, currency }: { item: LedgerRow; currency: Currency }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const incoming = item.direction === 'in';
  return (
    <tr className="border-t border-hair">
      <td className="px-5 py-3 lg:px-6">
        <span className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={`flex size-10 flex-none items-center justify-center rounded-[12px] ${
              incoming ? 'bg-good-tint text-good' : 'bg-danger-tint text-danger'
            }`}
          >
            <Icon name={incoming ? 'arrowDown' : 'arrowUp'} size={18} />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-bold">{item.title}</span>
            <span className="text-[12px] text-text-2">
              {f.dayOrDate(item.at)} · {f.time(item.at)} · {t(`account.sources.${item.source}`)}
            </span>
          </span>
        </span>
      </td>
      <td
        className={`px-4 py-3 text-end font-extrabold tabular-nums ${incoming ? 'text-good' : ''}`}
      >
        {m.short(incoming ? '+' : '−', item.amount, currency)}
      </td>
      <td className="px-5 py-3 text-end text-[13px] text-text-2 tabular-nums max-sm:hidden lg:px-6">
        {m.money(item.balance, currency)}
      </td>
    </tr>
  );
}

/** The board's chain: the last balance that matched, the messages since, ours, and the bank's. */
function Chain({ gap, currency }: { gap: BalanceGap; currency: Currency }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const when = (at: string) => `${f.dayOrDate(at)} ${f.time(at)}`;
  const steps: {
    key: string;
    mark: string;
    tone: string;
    title: string;
    note: string;
    value: string;
    valueTone?: string;
  }[] = [
    {
      key: 'before',
      mark: '✓',
      tone: 'bg-good-tint text-good',
      title: t('account.chain.matched'),
      note: when(gap.before.at),
      value: m.short('', gap.before.balance, currency),
    },
    ...gap.steps.map((step) => ({
      key: `step-${String(step.id)}`,
      mark: step.direction === 'in' ? '+' : '−',
      tone: 'bg-canvas text-text-2',
      title: t(step.direction === 'in' ? 'account.chain.in' : 'account.chain.out'),
      note: when(step.at),
      value: m.short(step.direction === 'in' ? '+' : '−', step.amount, currency),
    })),
    {
      key: 'expected',
      mark: '=',
      tone: 'bg-canvas text-text-2',
      title: t('account.chain.expected'),
      note: t('account.chain.expectedNote'),
      value: m.short('', gap.expected, currency),
    },
    {
      key: 'after',
      mark: '!',
      tone: 'bg-warn-tint text-warn',
      title: t('account.chain.bank'),
      note: when(gap.after.at),
      value: m.short('', gap.observed, currency),
      valueTone: 'text-warn',
    },
  ];
  return (
    <ol
      aria-label={t('flow.gap.chain')}
      className="relative m-0 flex list-none flex-col p-0 before:absolute before:inset-y-4 before:start-[11px] before:w-0.5 before:bg-hair"
    >
      {steps.map((step) => (
        <li key={step.key} className="relative flex items-center gap-3.5 py-2.5">
          <span
            aria-hidden="true"
            className={`relative flex size-6 flex-none items-center justify-center rounded-full text-[12px] font-bold ${step.tone}`}
          >
            {step.mark}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-bold">{step.title}</span>
            <span className="text-[12px] text-text-2">{step.note}</span>
          </span>
          <span className={`font-extrabold tabular-nums ${step.valueTone ?? ''}`}>
            {step.value}
          </span>
        </li>
      ))}
      {gap.more_steps && <li className="py-2 ps-10 text-sm text-text-2">{t('flow.gap.more')}</li>}
    </ol>
  );
}
