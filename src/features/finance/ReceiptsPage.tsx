import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pager } from '@/components/ui/Pager';
import { Sheet } from '@/components/ui/Sheet';
import { useFormat } from '@/lib/i18n/useFormat';
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { depositsQuery, receiptsQuery, type Deposit, type ReceiptRow } from './api';
import { DepositDetail } from './components/DepositDetail';
import { ReceiptDetail } from './components/ReceiptDetail';
import { DEPOSIT_TONE, MATCH_TONE, useFinanceFormat } from './format';

type Tab = 'receipts' | 'deposits';

/**
 * «بررسی رسیدها» (canvas board 4): card transfers waiting for a decision, oldest first, each with the
 * bank deposits that match it, and the deposits no invoice took («واریزهای بی‌فاکتور»). Wide screens
 * show the list beside the open item; phones open it in a sheet. Django: `receipts/`, `deposits/`.
 */
export default function ReceiptsPage() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'deposits' ? 'deposits' : 'receipts';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const receipts = useSuspenseQuery(receiptsQuery(tab === 'receipts' ? page : 1)).data;
  const deposits = useSuspenseQuery(depositsQuery(tab === 'deposits' ? page : 1)).data;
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
  const list = tab === 'receipts' ? receipts : deposits;
  const pages = Math.max(1, Math.ceil(list.count / list.page_size));

  return (
    <PageStack>
      <PageHeader title={t('receipts.title')} subtitle={t('receipts.subtitle')} />
      <FilterTabs
        label={t('receipts.tabsLabel')}
        value={tab}
        onChange={(value) =>
          change({ tab: value === 'receipts' ? null : value, page: null, open: null })
        }
        options={[
          { value: 'receipts', label: t('receipts.tab'), count: f.number(receipts.count) },
          { value: 'deposits', label: t('deposits.tab'), count: f.number(deposits.count) },
        ]}
      />
      {tab === 'receipts' ? (
        <MasterDetail
          rows={receipts.results}
          openId={openId}
          desktop={desktop}
          empty={t('receipts.empty')}
          listLabel={t('receipts.list')}
          onOpen={(id) => change({ open: id === null ? null : String(id) })}
          renderRow={(row) => <ReceiptLine row={row} />}
          rowLabel={(row) => row.customer?.name ?? t('receipts.noCustomer')}
          renderDetail={(row, done) => (
            <ReceiptDetail key={row.id} receipt={row} deposits={deposits.results} onDone={done} />
          )}
        />
      ) : (
        <MasterDetail
          rows={deposits.results}
          openId={openId}
          desktop={desktop}
          empty={t('deposits.empty')}
          listLabel={t('deposits.list')}
          onOpen={(id) => change({ open: id === null ? null : String(id) })}
          renderRow={(row) => <DepositLine deposit={row} />}
          rowLabel={(row) => t('deposits.rowLabel', { id: f.digits(String(row.id)) })}
          renderDetail={(row, done, inSheet) => (
            <DepositDetail key={row.id} deposit={row} onDone={done} inSheet={inSheet} />
          )}
        />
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
        <span className="truncate text-sm text-text-2">{row.title || m.invoice(row.id)}</span>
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
