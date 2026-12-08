import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import type { HistoryRow } from '../api';
import { dayOf } from '../format';
import { firstDayOf } from '../pay/api';

const FILTERS = ['all', 'pay', 'moves', 'disputes', 'documents'] as const;
type Filter = (typeof FILTERS)[number];

/** Which chip a row is under. */
const GROUP: Record<HistoryRow['kind'], Exclude<Filter, 'all'>> = {
  contract: 'pay',
  salary: 'pay',
  rule: 'pay',
  joined: 'moves',
  entry: 'moves',
  exit: 'moves',
  left: 'moves',
  form: 'moves',
  dispute: 'disputes',
  document: 'documents',
};

const ICON: Record<HistoryRow['kind'], IconName> = {
  contract: 'document',
  salary: 'cash',
  rule: 'target',
  joined: 'userPlus',
  entry: 'userPlus',
  exit: 'logout',
  left: 'logout',
  form: 'formDone',
  dispute: 'chat',
  document: 'upload',
};

/**
 * HR's «تاریخچه» (canvas StaffHistory): what happened to the file, newest first, grouped by Persian
 * month and narrowed by kind (contract and pay, joining and leaving, objections, documents).
 */
export function HistoryTimeline({ rows }: { rows: HistoryRow[] }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const [filter, setFilter] = useState<Filter>('all');
  const text = useRowText();
  const shown = rows.filter((row) => filter === 'all' || GROUP[row.kind] === filter);
  const months: { key: string; title: string; rows: HistoryRow[] }[] = [];
  for (const row of shown) {
    const day = dayOf(row.at.slice(0, 10));
    const title = f.monthYear(day);
    const last = months.at(-1);
    if (last?.title === title) last.rows.push(row);
    else months.push({ key: `${title}-${row.at}`, title, rows: [row] });
  }
  return (
    <section aria-label={t('person.tab.history')} className="flex flex-col gap-4">
      <FilterTabs
        label={t('historyTab.filter')}
        value={filter}
        onChange={setFilter}
        options={FILTERS.map((value) => ({ value, label: t(`historyTab.${value}`) }))}
      />
      {months.length === 0 ? (
        <EmptyState variant="card">{t('historyTab.empty')}</EmptyState>
      ) : (
        <div className="flex flex-col gap-5 rounded-card-sm bg-surface p-5 shadow-panel lg:rounded-card lg:px-7 lg:py-6">
          {months.map((month) => (
            <div key={month.key} className="flex flex-col gap-2">
              <h2 className="m-0 text-small font-bold text-text-2">{month.title}</h2>
              <ol className="m-0 flex list-none flex-col p-0">
                {month.rows.map((row, index) => {
                  const [title, sub] = text(row);
                  const meta = [row.by, f.dateShort(dayOf(row.at.slice(0, 10)))]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <li
                      key={`${row.kind}-${row.at}-${String(index)}`}
                      className="flex items-start gap-3 border-t border-hair py-3 first:border-t-0"
                    >
                      <span
                        aria-hidden="true"
                        className="flex size-9 flex-none items-center justify-center rounded-xl bg-canvas text-text-2"
                      >
                        <Icon name={ICON[row.kind]} size={17} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-[15px] font-medium">{title}</span>
                        {sub && <span className="text-small text-text-2">{sub}</span>}
                        <span className="text-caption text-text-2 sm:hidden">{meta}</span>
                      </span>
                      <span className="hidden flex-none text-caption text-text-2 sm:block">
                        {meta}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** A row's line and the smaller line under it. */
function useRowText() {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const toman = (amount: number) => t('toman', { amount: f.number(amount) });
  const monthName = (month: { year: number; month: number }) => f.monthYear(firstDayOf(month));
  return (row: HistoryRow): [string, string] => {
    switch (row.kind) {
      case 'contract':
        return [
          t('history.contract', { kind: t(`contract.${row.contract ?? 'fixed'}`) }),
          row.end
            ? t('person.range', {
                from: f.date(dayOf(row.at.slice(0, 10))),
                to: f.date(dayOf(row.end)),
              })
            : t('person.from', { from: f.date(dayOf(row.at.slice(0, 10))) }),
        ];
      case 'salary':
        return [t('history.salary', { amount: toman(row.amount ?? 0) }), row.note ?? ''];
      case 'entry':
      case 'exit':
        return [
          t(`history.${row.kind}`, {
            status: t(`move.status.${(row.status ?? 'open') as 'open' | 'done' | 'cancelled'}`),
          }),
          [row.total ? t('historyTab.steps', { n: f.number(row.total) }) : '', row.reason ?? '']
            .filter(Boolean)
            .join(' · '),
        ];
      case 'form':
        return [t('historyTab.form'), t('historyTab.formHint')];
      case 'document':
        return [t('historyTab.document', { name: row.name ?? '' }), ''];
      case 'dispute': {
        const status = (row.status ?? 'open') as 'open' | 'accepted' | 'rejected';
        return [
          t(`historyTab.dispute.${status}`, { name: row.name ?? '' }),
          status === 'accepted' && row.value != null && row.new_value != null && row.month
            ? t('historyTab.disputeRaised', {
                month: monthName(row.month),
                from: f.number(row.value),
                to: f.number(row.new_value),
              })
            : row.month
              ? monthName(row.month)
              : '',
        ];
      }
      case 'rule':
        return [
          t(`historyTab.rule.${row.effect ?? 'reward'}`, { name: row.name ?? '' }),
          [
            row.starts &&
              (row.ends
                ? t('historyTab.months', {
                    from: monthName(row.starts),
                    to: monthName(row.ends),
                  })
                : t('historyTab.fromMonth', { from: monthName(row.starts) })),
            row.replaces && t('historyTab.replaces'),
            row.reason,
          ]
            .filter(Boolean)
            .join(' · '),
        ];
      default:
        return [t(`history.${row.kind}`), row.reason ?? ''];
    }
  };
}
