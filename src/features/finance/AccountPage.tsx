import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';
import { BackLink } from '@/components/ui/BackLink';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { Pager } from '@/components/ui/Pager';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { calendarKind } from '@/lib/i18n/useCalendar';
import { useFormat } from '@/lib/i18n/useFormat';
import { AccountHero, AccountSettings, type Section } from './components/AccountParts';
import { accountsQuery, flowFilterOf, flowQuery, REPORTS_PERMISSION } from './api';
import { ledgerQuery, overviewQuery } from './boardApi';
import { DevicesCard } from './components/DevicesCard';
import { useFinanceFormat } from './format';

/** The account's figures under its card: ours now, and this month's in and out. */
const STATS = ['balance', 'in', 'out'] as const;

const AccountDialog = lazy(() => import('./components/AccountDialog'));
const GapDialog = lazy(() => import('./components/GapDialog'));

/**
 * «یک حساب» (design board «یک حساب»): one account's card, our balance and this month's in and out,
 * whether it agrees with the bank (and a gap's «با یک جمله توضیح بدهید»), what our books moved on
 * it with the balance after each, and its settings, bank-SMS senders, phones and history. Django:
 * `accounts/<id>/`, `overview/`, `accounts/<id>/ledger/`, `flow/` (the gap, with the reports key).
 */
export default function AccountPage() {
  const { t, i18n } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const user = useUser();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { data: accounts } = useSuspenseQuery(accountsQuery);
  const overview = useQuery(overviewQuery);
  const account = accounts.results.find((item) => String(item.id) === id);
  const [page, setPage] = useState(1);
  const ledger = useQuery({ ...ledgerQuery(Number(id), page), enabled: account !== undefined });
  const seesReports = hasAnyPermission(user, [REPORTS_PERMISSION]);
  const flow = useQuery({
    ...flowQuery(flowFilterOf(new URLSearchParams(), calendarKind(i18n.language))),
    enabled: seesReports && account !== undefined,
  });
  const [editing, setEditing] = useState(false);
  const [explaining, setExplaining] = useState(false);

  if (!account)
    return (
      <PageStack>
        <BackLink to="/finance/accounts">{t('assets.title')}</BackLink>
        <EmptyState variant="card" icon="card" title={t('account.missing')}>
          {t('account.missingText')}
        </EmptyState>
      </PageStack>
    );

  const row = overview.data?.accounts.find((item) => item.account.id === account.id);
  const flowRow = flow.data?.accounts.find((item) => item.account.id === account.id);
  const gap = flowRow?.gaps.find((item) => item.state === 'open');
  const sections: Section[] = [
    'settings',
    ...(account.kind === 'account' ? (['senders', 'phones'] as const) : []),
    'history',
  ];
  const asked = params.get('section') as Section | null;
  const section = asked && sections.includes(asked) ? asked : 'settings';
  const pages = ledger.data ? Math.max(1, Math.ceil(ledger.data.count / ledger.data.page_size)) : 1;

  return (
    <PageStack>
      <BackLink to="/finance/accounts">{t('assets.title')}</BackLink>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-7">
        <div className="flex min-w-0 flex-col gap-5">
          <AccountHero account={account} onEdit={() => setEditing(true)} />
          {row && (
            <dl className="m-0 grid grid-cols-3 gap-2 rounded-card bg-surface p-2">
              {STATS.map((key) => (
                <div key={key} className="flex flex-col gap-0.5 rounded-2xl px-3 py-2">
                  <dt className="text-[13px] text-text-2">{t(`account.stats.${key}`)}</dt>
                  <dd
                    className={`m-0 text-lg font-extrabold tabular-nums ${key === 'in' ? 'text-good' : ''}`}
                  >
                    {m.money(row[key], account.currency)}
                  </dd>
                  {key === 'balance' &&
                    row.in_main !== null &&
                    overview.data &&
                    account.currency !== overview.data.main_currency && (
                      <span className="text-[12px] text-text-3 tabular-nums">
                        ≈ {m.money(row.in_main, overview.data.main_currency)}
                      </span>
                    )}
                </div>
              ))}
            </dl>
          )}
          {row?.check === 'gap' && (
            <section
              aria-labelledby="account-gap"
              className="flex flex-col gap-3 rounded-card border border-warn/50 bg-surface p-5"
            >
              <h2
                id="account-gap"
                className="m-0 flex items-center gap-2 text-base font-bold text-warn"
              >
                <Icon name="alert" size={18} />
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
              {gap && flowRow && gap.may_explain && (
                <Button
                  variant="outline"
                  className="self-start"
                  onClick={() => setExplaining(true)}
                >
                  {t('account.explainGap')}
                </Button>
              )}
            </section>
          )}
          <section aria-labelledby="account-ledger" className="flex flex-col gap-3">
            <h2 id="account-ledger" className="m-0 font-display text-section font-bold">
              {t('account.ledger')}
            </h2>
            <Card className="overflow-hidden">
              {ledger.isPending ? (
                <div className="p-5">
                  <SkeletonRows rows={4} />
                </div>
              ) : !ledger.data || ledger.data.results.length === 0 ? (
                <p className="m-0 p-5 text-sm text-text-2">{t('account.noLedger')}</p>
              ) : (
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="text-[12px] text-text-2">
                      <th scope="col" className="px-4 py-2.5 text-start font-semibold">
                        {t('account.columns.what')}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-end font-semibold">
                        {t('account.columns.amount')}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-end font-semibold max-sm:hidden">
                        {t('account.columns.balance')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.data.results.map((item) => (
                      <tr key={`${item.kind}${String(item.id)}`} className="border-t border-hair">
                        <td className="px-4 py-3">
                          <span className="block font-semibold">{item.title}</span>
                          <span className="text-[12px] text-text-2">
                            {f.dateTime(item.at)} · {t(`account.sources.${item.source}`)}
                          </span>
                        </td>
                        <td
                          dir="ltr"
                          className={`px-4 py-3 text-end font-bold tabular-nums ${
                            item.direction === 'in' ? 'text-good' : ''
                          }`}
                        >
                          {m.signed(
                            item.direction === 'in' ? '+' : '−',
                            item.amount,
                            account.currency,
                          )}
                        </td>
                        <td className="px-4 py-3 text-end text-text-2 tabular-nums max-sm:hidden">
                          {m.money(item.balance, account.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
            {pages > 1 && (
              <Pager page={page} pages={pages} pending={ledger.isFetching} onPage={setPage} />
            )}
          </section>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <FilterTabs
            label={t('accounts.sections')}
            value={section}
            onChange={(value) =>
              setParams(
                (current) => {
                  if (value === 'settings') current.delete('section');
                  else current.set('section', value);
                  return current;
                },
                { replace: true },
              )
            }
            options={sections.map((value) => ({ value, label: t(`accounts.section.${value}`) }))}
          />
          {section === 'phones' ? (
            <DevicesCard
              key={account.id}
              account={account}
              accounts={accounts.results}
              managesAll={accounts.manages_all}
            />
          ) : (
            <AccountSettings
              key={account.id}
              section={section}
              account={account}
              accounts={accounts.results}
              managesAll={accounts.manages_all}
            />
          )}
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
        {explaining && gap && flowRow && (
          <GapDialog gap={gap} account={flowRow} onClose={() => setExplaining(false)} />
        )}
      </Suspense>
    </PageStack>
  );
}
