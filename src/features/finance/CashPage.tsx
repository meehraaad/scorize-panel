import { keepPreviousData, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pager } from '@/components/ui/Pager';
import { SectionCard } from '@/components/ui/SectionCard';
import { Bone } from '@/components/ui/Skeleton';
import { useFormat } from '@/lib/i18n/useFormat';
import {
  cashQuery,
  handoversQuery,
  type CashData,
  type Currency,
  type Handover,
  type HandoverState,
} from './api';
import { HandoverCard } from './components/HandoverCard';
import { sideName, useFinanceFormat } from './format';

const HandoverDialog = lazy(() => import('./components/HandoverDialog'));

const STATE_TONE: Record<HandoverState, ChipTone> = {
  waiting: 'warn',
  accepted: 'good',
  cancelled: 'neutral',
};

/**
 * «صندوق‌ها» (canvas board 7): how much cash of each currency the company holds and who holds it,
 * the handovers waiting for their receiver (mine to accept first) and every handover before. A
 * handover moves nothing until its receiver accepts; a currency's total never changes with one.
 * Django: `cash/`, `handovers/` (`can_manage_all_wallet`, or a holder's own boxes).
 */
export default function CashPage() {
  const { t } = useTranslation('finance');
  const { data } = useSuspenseQuery(cashQuery);
  const [giving, setGiving] = useState(false);
  const mine = data.waiting.filter((row) => row.may_accept);
  const others = data.waiting.filter((row) => !row.may_accept);
  const empty = data.holders.length === 0;

  return (
    <PageStack>
      <PageHeader
        title={t('cash.title')}
        subtitle={t('cash.subtitle')}
        actions={
          data.give_from.length > 0 &&
          !empty && <Button onClick={() => setGiving(true)}>{t('cash.give.open')}</Button>
        }
      />
      {empty ? (
        <EmptyState
          variant="card"
          icon="card"
          title={t('cash.empty.title')}
          action={
            <Link to="/finance/accounts" className={buttonClass('outline')}>
              {t('cash.empty.action')}
            </Link>
          }
        >
          {t('cash.empty.text')}
        </EmptyState>
      ) : (
        <>
          <Totals data={data} />
          {mine.length > 0 && (
            <section aria-label={t('cash.mineHeading')} className="flex flex-col gap-3">
              {mine.map((row) => (
                <HandoverCard key={row.id} handover={row} />
              ))}
            </section>
          )}
          <Holders data={data} />
          {others.length > 0 && (
            <SectionCard id="cash-waiting" title={t('cash.waitingHeading')} variant="panel">
              <div className="flex flex-col gap-3">
                {others.map((row) => (
                  <HandoverCard key={row.id} handover={row} />
                ))}
              </div>
            </SectionCard>
          )}
          <History />
        </>
      )}
      <p className="m-0 text-xs leading-6 text-text-2">{t('cash.note')}</p>
      <Suspense fallback={null}>
        {giving && <HandoverDialog data={data} onClose={() => setGiving(false)} />}
      </Suspense>
    </PageStack>
  );
}

/** The one bold thing on the page: each currency's cash, on the dark luxe card. */
function Totals({ data }: { data: CashData }) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  return (
    <ul
      aria-label={t('cash.totalsHeading')}
      className="m-0 grid list-none grid-cols-2 gap-3 p-0 lg:gap-4"
    >
      {data.currencies.map((row) => (
        <li
          key={row.currency}
          className="flex min-w-0 flex-col gap-1 rounded-[20px] px-4 py-3.5 text-on-hero shadow-luxe bg-luxe lg:rounded-3xl lg:px-6 lg:py-5"
        >
          <span className="text-xs text-on-luxe-2 lg:text-sm">
            {t('cash.total', { currency: t(`currency.${row.currency}`) })}
          </span>
          <span
            dir="ltr"
            // A long amount may be cut on a phone: the whole of it is in the tip.
            title={m.money(row.total, row.currency)}
            className="truncate text-end font-display text-title font-extrabold tabular-nums"
          >
            {m.money(row.total, row.currency)}
          </span>
          <span className="text-xs text-on-luxe-2 max-lg:hidden lg:text-label">
            {row.on_the_way > 0
              ? t('cash.onTheWay', { amount: m.money(row.on_the_way, row.currency) })
              : t('cash.nothingOnTheWay')}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** «چه کسی چه دارد»: one line per holder, each currency's box beside the name. */
function Holders({ data }: { data: CashData }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const order = data.currencies.map((row) => row.currency);
  return (
    <SectionCard id="cash-holders" title={t('cash.holdersHeading')}>
      <ul className="m-0 list-none p-0">
        {data.holders.map((holder) => {
          const name = holder.holder?.name ?? t('cash.noHolder');
          const titles = f.list([...new Set(holder.boxes.map((box) => box.title))]);
          const byCurrency = new Map<Currency, number>();
          for (const box of holder.boxes)
            byCurrency.set(box.currency, (byCurrency.get(box.currency) ?? 0) + box.balance);
          return (
            <li
              key={holder.holder?.id ?? 'none'}
              className="flex items-center gap-4 border-t border-hair px-5 py-3.5 first:border-t-0 lg:px-8"
            >
              <Avatar name={name} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{name}</span>
                <span className="truncate text-xs text-text-2">{titles}</span>
              </span>
              <span className="flex flex-col items-end gap-0.5 sm:flex-row sm:gap-6">
                {order
                  .filter((currency) => byCurrency.has(currency))
                  .map((currency) => (
                    <span
                      key={currency}
                      dir="ltr"
                      className="text-end font-bold tabular-nums sm:min-w-24"
                    >
                      {m.money(byCurrency.get(currency) ?? 0, currency)}
                    </span>
                  ))}
              </span>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}

/** «سابقهٔ تحویل‌ها»: every handover, newest first, with who recorded and who accepted it. */
function History() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const [page, setPage] = useState(1);
  const history = useQuery({ ...handoversQuery({ page }), placeholderData: keepPreviousData });
  const rows = history.data?.results ?? [];
  const pages = history.data ? Math.ceil(history.data.count / history.data.page_size) : 1;

  return (
    <SectionCard id="cash-history" title={t('cash.historyHeading')}>
      {history.isPending ? (
        <div className="flex flex-col gap-3 px-5 pb-5 lg:px-8" aria-busy="true">
          <Bone className="h-5 w-full" />
          <Bone className="h-5 w-3/5" />
        </div>
      ) : history.isError ? (
        <p className="m-0 px-5 pb-5 text-sm text-danger lg:px-8">
          {t('cash.historyError')}{' '}
          <button
            type="button"
            onClick={() => void history.refetch()}
            className="font-semibold text-primary-text underline-offset-4 hover:underline"
          >
            {t('cash.retry')}
          </button>
        </p>
      ) : rows.length === 0 ? (
        <p className="m-0 px-5 pb-5 text-sm text-text-2 lg:px-8">{t('cash.historyEmpty')}</p>
      ) : (
        <>
          <div
            aria-hidden="true"
            className="grid grid-cols-[7rem_minmax(0,1.5fr)_7rem_minmax(0,1fr)_6.5rem] gap-4 bg-row-highlight px-8 py-2.5 text-xs text-text-2 max-lg:hidden"
          >
            <span>{t('cash.col.when')}</span>
            <span>{t('cash.col.who')}</span>
            <span className="text-center">{t('cash.col.amount')}</span>
            <span>{t('cash.col.by')}</span>
            <span>{t('cash.col.state')}</span>
          </div>
          <ul className="m-0 list-none p-0">
            {rows.map((row) => (
              <HistoryRow key={row.id} row={row} />
            ))}
          </ul>
          {pages > 1 && (
            <Pager
              page={page}
              pages={pages}
              onPage={setPage}
              pending={history.isFetching}
              status={t('cash.historyCount', { n: f.number(history.data.count) })}
            />
          )}
        </>
      )}
    </SectionCard>
  );
}

function HistoryRow({ row }: { row: Handover }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const by = [t('cash.recorded', { name: row.created_by.name })];
  if (row.accepted_by) by.push(t('cash.acceptedBy', { name: row.accepted_by.name }));
  if (row.cancelled_by) by.push(t('cash.cancelledBy', { name: row.cancelled_by.name }));
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-t border-hair px-5 py-3 text-sm lg:grid-cols-[7rem_minmax(0,1.5fr)_7rem_minmax(0,1fr)_6.5rem] lg:px-8">
      {/* Phones: who and how much, then when and by whom beside the state. */}
      <span className="text-text-2 tabular-nums max-lg:hidden">{f.dateShort(row.created_at)}</span>
      <span className="min-w-0 font-medium">
        {t('cash.fromTo', { from: sideName(row.from), to: sideName(row.to) })}
      </span>
      <span className="text-end font-semibold tabular-nums lg:text-center">
        {m.money(row.amount, row.currency)}
      </span>
      <span className="text-text-2 max-lg:text-xs max-lg:leading-5">
        <span className="lg:hidden">
          {t('cash.whenBy', { when: f.dateShort(row.created_at), by: f.list(by) })}
        </span>
        <span className="max-lg:hidden">{f.list(by)}</span>
      </span>
      <span className="justify-self-end lg:justify-self-start">
        <Chip tone={STATE_TONE[row.state]} small>
          {t(`cash.state.${row.state}`)}
        </Chip>
      </span>
    </li>
  );
}
