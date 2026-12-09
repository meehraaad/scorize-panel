import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSearchParams } from '@/lib/router/searchParams';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Card } from '@/components/ui/Card';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { SelectField } from '@/components/ui/Choices';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs, SearchField } from '@/components/ui/Filters';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pager } from '@/components/ui/Pager';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useWide } from '@/components/ui/useWide';
import { ApiError } from '@/lib/api/client';
import { pagesOf } from '@/lib/api/page';
import { useDisplayName } from '@/lib/i18n/useDisplayName';
import { useFormat } from '@/lib/i18n/useFormat';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import {
  CONTRACT_STATUSES,
  contractRegisterQuery,
  registerFilters,
  type ContractStatus,
  type RegisterContract,
} from '../api';
import { useSalesFormat } from '../format';
import { customerPath } from '../paths';

/** Board R3Contracts: pending amber, active green, on hold grey, rejected red, terminated red ring,
 * finished blue, end of contract blue ring. */
const TONE: Record<ContractStatus, { tone: ChipTone; outline?: boolean }> = {
  1: { tone: 'warn' },
  2: { tone: 'good' },
  3: { tone: 'danger' },
  4: { tone: 'danger', outline: true },
  5: { tone: 'neutral' },
  6: { tone: 'info' },
  7: { tone: 'info', outline: true },
};
const COLUMNS = ['contract', 'customer', 'seller', 'start', 'amount', 'status'] as const;
/** From this width the list is a table; below it one card per contract. */
const TABLE_WIDTH = 860;

function StatusChip({ status }: { status: RegisterContract['status'] }) {
  const look = TONE[status.code];
  return (
    <Chip tone={look.tone} outline={look.outline ?? false} small>
      {status.label}
    </Chip>
  );
}

/**
 * Every customer's contract with its status today (round 3, phase 5), for the sales manager: read
 * only; a status changes where it always has. Status, seller and page are in the address; the
 * search box searches a name, a phone or a contract number.
 */
export default function ContractRegisterPage() {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const named = useDisplayName();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const typed = useDebouncedValue(search.trim());
  const { data, error, isPlaceholderData, refetch } = useQuery(
    contractRegisterQuery(params, typed),
  );
  const { status, seller, page } = registerFilters(params);
  const pages = pagesOf(data);
  const box = useRef<HTMLDivElement>(null);
  const wide = useWide(box, TABLE_WIDTH);

  /** Sets (or with null drops) address values; any change but the page starts at page 1. */
  const update = (values: Record<string, string | null>) =>
    setParams(
      (current) => {
        for (const [key, value] of Object.entries(values)) {
          if (value === null) current.delete(key);
          else current.set(key, value);
        }
        if (!('page' in values)) current.delete('page');
        return current;
      },
      { replace: true },
    );
  const filtered = status !== null || seller !== null || typed !== '';
  const clear = () => {
    setSearch('');
    update({ status: null, seller: null });
  };
  const amount = (row: RegisterContract) =>
    row.amount === null ? (row.amount_text ?? '') : s.millions(row.amount);
  const sellerName = (row: RegisterContract) => row.seller?.name || t('manager.register.noSeller');

  let body;
  if (error && !data) {
    const code = error instanceof ApiError && error.status >= 500 ? error.requestId : null;
    body = (
      <EmptyState
        variant="card"
        title={t('manager.register.error')}
        icon="alert"
        action={
          <Button variant="primary" className="self-start" onClick={() => void refetch()}>
            {t('manager.register.retry')}
          </Button>
        }
      >
        {t('manager.register.errorHint')}
        {code && (
          <>
            {' '}
            {t('manager.register.code')}{' '}
            <span dir="ltr" className="font-mono tabular-nums">
              {code}
            </span>
          </>
        )}
      </EmptyState>
    );
  } else if (!data) {
    body = (
      <Card>
        <SkeletonRows rows={5} />
      </Card>
    );
  } else if (!data.results.length) {
    body = filtered ? (
      <EmptyState
        variant="card"
        title={t('manager.register.emptyFiltered')}
        icon="search"
        action={
          <Button variant="outline" className="self-start" onClick={clear}>
            {t('manager.register.clear')}
          </Button>
        }
      >
        {t('manager.register.emptyFilteredHint')}
      </EmptyState>
    ) : (
      <EmptyState variant="card" title={t('manager.register.empty')} icon="document">
        {t('manager.register.emptyHint')}
      </EmptyState>
    );
  } else if (wide) {
    body = (
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <caption className="sr-only">{t('manager.register.title')}</caption>
            <thead className="bg-canvas text-text-2">
              <tr>
                {COLUMNS.map((column) => (
                  <th key={column} scope="col" className="px-4 py-3 text-start font-medium">
                    {t(`manager.register.column.${column}`)}
                  </th>
                ))}
                <th scope="col" className="px-4 py-3">
                  <span className="sr-only">{t('manager.register.column.open')}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hair">
              {data.results.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 align-top">
                    <span className="flex flex-col gap-0.5">
                      <span className="font-semibold">{row.title || row.template || '—'}</span>
                      <span className="text-text-2">
                        {t('manager.register.number', { n: f.number(row.id) })}
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <span className="flex flex-col gap-0.5">
                      <span>{named(row.customer.name)}</span>
                      {row.customer.phone && (
                        <span dir="ltr" className="text-end text-text-2 tabular-nums">
                          {row.customer.phone}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-3 align-top">{sellerName(row)}</td>
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    {f.date(row.start_date)}
                  </td>
                  <td className="px-4 py-3 align-top whitespace-nowrap tabular-nums">
                    {amount(row)}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <StatusChip status={row.status} />
                  </td>
                  <td className="px-4 py-3 align-top">
                    <Link
                      to={customerPath(row.customer.id)}
                      className={buttonClass('outline', 'text-sm')}
                      aria-label={t('manager.register.openLabel', {
                        name: named(row.customer.name),
                      })}
                    >
                      {t('manager.register.open')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    );
  } else {
    body = (
      <Card>
        <ul className="m-0 list-none divide-y divide-hair p-0">
          {data.results.map((row) => (
            <li key={row.id} className="flex flex-col gap-2 px-5 py-4">
              <span className="flex items-start justify-between gap-3">
                <Link
                  to={customerPath(row.customer.id)}
                  className="text-base font-semibold text-text hover:underline"
                  aria-label={t('manager.register.openLabel', { name: named(row.customer.name) })}
                >
                  {named(row.customer.name)}
                </Link>
                <StatusChip status={row.status} />
              </span>
              <span className="text-sm text-text-2">
                {[row.title || row.template, t('manager.register.number', { n: f.number(row.id) })]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              <span className="text-sm text-text-2">
                {[sellerName(row), f.date(row.start_date)].join(' · ')}
              </span>
              <span className="text-base font-bold tabular-nums">{amount(row)}</span>
            </li>
          ))}
        </ul>
      </Card>
    );
  }

  return (
    <>
      <PageHeader title={t('manager.register.title')} subtitle={t('manager.register.subtitle')} />
      <section aria-label={t('manager.register.title')} className="flex flex-col gap-4">
        <FilterTabs
          look="pills"
          label={t('manager.register.statuses')}
          value={status === null ? 'all' : String(status)}
          onChange={(value) => update({ status: value === 'all' ? null : value })}
          options={[
            {
              value: 'all',
              label: t('manager.register.all'),
              ...(data ? { count: f.number(data.total) } : {}),
            },
            ...CONTRACT_STATUSES.map((code) => ({
              value: String(code),
              label: t(`manager.register.status.${code}`),
              ...(data ? { count: f.number(data.counts[String(code)] ?? 0) } : {}),
            })),
          ]}
        />
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchField
            label={t('manager.register.search')}
            placeholder={t('manager.register.searchPlaceholder')}
            value={search}
            onChange={(value) => {
              setSearch(value);
              if (params.has('page')) update({ page: null });
            }}
          />
          <SelectField
            inline
            label={t('manager.register.seller')}
            value={seller ?? 'all'}
            onChange={(value) => update({ seller: value === 'all' ? null : value })}
            options={[
              { value: 'all', label: t('manager.register.allSellers') },
              ...(data?.sellers ?? []).map((item) => ({
                value: String(item.id),
                label: item.name,
              })),
              { value: 'none', label: t('manager.register.noSeller') },
            ]}
          />
          {filtered && (
            <Button variant="outline" className="h-11 px-4 text-sm" onClick={clear}>
              {t('manager.register.clear')}
            </Button>
          )}
        </div>
        {data && (
          <p className="m-0 text-sm text-text-2" aria-live="polite">
            {t('manager.register.found', { n: f.number(data.count) })}
          </p>
        )}
        <div ref={box} className="flex flex-col gap-4" aria-busy={!data || isPlaceholderData}>
          {body}
        </div>
        {data && pages > 1 && (
          <Card>
            <Pager
              page={Math.min(page, pages)}
              pages={pages}
              pending={isPlaceholderData}
              onPage={(next) => update({ page: next === 1 ? null : String(next) })}
            />
          </Card>
        )}
      </section>
    </>
  );
}
