import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { Pager } from '@/components/ui/Pager';
import { SectionCard } from '@/components/ui/SectionCard';
import { Bone } from '@/components/ui/Skeleton';
import { useFormat } from '@/lib/i18n/useFormat';
import { handoversQuery, type Handover, type HandoverState } from '../api';
import { sideName, useFinanceFormat } from '../format';

const STATE_TONE: Record<HandoverState, ChipTone> = {
  waiting: 'warn',
  accepted: 'good',
  cancelled: 'neutral',
};

/** «سابقهٔ تحویل‌ها»: every cash handover the person sees, newest first, who did what. */
export function HandoverHistory() {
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
        {row.to_currency === row.currency
          ? m.money(row.amount, row.currency)
          : t('cash.exchanged', {
              amount: m.money(row.amount, row.currency),
              received: m.money(row.received, row.to_currency),
            })}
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
