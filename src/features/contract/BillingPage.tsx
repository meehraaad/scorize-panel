import { useInfiniteQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { InstalmentList } from '@/components/invoice/InstalmentList';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { SectionCard } from '@/components/ui/SectionCard';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { contractQuery } from './api';
import {
  billingHistoryQuery,
  billingQuery,
  usePayInstalment,
  type BillingData,
  type BillingInstallment,
  type BillingRow,
  type BillingTotal,
} from './billing';
import { BillingActivation } from './components/BillingActivation';
import { useInstalmentViews } from './components/instalmentViews';

/** «مالی» in «بیشتر»: what the customer paid, what is left, the next instalment and every payment. */
export default function BillingPage() {
  const { t } = useTranslation('billing');
  const f = useFormat();
  const { data } = useSuspenseQuery(billingQuery);
  const { data: contract } = useSuspenseQuery(contractQuery);
  const [main, ...others] = data.totals;
  const pending = contract?.status === 'pending' && contract.number === data.contract?.number;

  return (
    <PageStack>
      <PageHeader title={t('title')} />
      {pending && <BillingActivation steps={contract.steps} />}
      {main ? (
        <Hero total={main} next={data.next_due} pending={pending} />
      ) : (
        data.credit > 0 && <CreditLine credit={data.credit} />
      )}
      {others.length > 0 && <OtherCurrencies totals={others} />}
      {data.open_payments > 0 && (
        <Link
          to="/payments"
          className="flex min-h-14 items-center gap-3 rounded-card bg-surface px-5 py-3 shadow-[inset_0_0_0_1px_var(--hair)]"
        >
          <span className="flex size-10 flex-none items-center justify-center rounded-full bg-tint text-primary-text">
            <Icon name="card" size={20} />
          </span>
          <span className="flex-1 font-semibold">
            {t('open', { count: data.open_payments, n: f.number(data.open_payments) })}
          </span>
          <Icon name="chevronEnd" size={18} className="text-text-2" />
        </Link>
      )}
      {data.installments.length > 0 && <Instalments items={data.installments} pending={pending} />}
      <History data={data} />
      {main && data.credit > 0 && <CreditLine credit={data.credit} />}
    </PageStack>
  );
}

/** One currency's money in amounts and words: "۱۲٬۰۰۰٬۰۰۰ تومان", "۹۰۰ یورو". */
function useMoney(currency: string | null) {
  const { t } = useTranslation('billing');
  const f = useFormat();
  return (amount: number) => f.price(amount, currency, (value) => t('toman', { amount: value }));
}

/** The plum card: what is left in the contract's main currency, how much is paid, and what to pay next. */
function Hero({
  total,
  next,
  pending,
}: {
  total: BillingTotal;
  next: BillingInstallment | null;
  pending: boolean;
}) {
  const { t } = useTranslation('billing');
  const f = useFormat();
  const money = useMoney(total.currency);
  const share = total.total > 0 ? Math.round((total.paid / total.total) * 100) : 0;
  const done = total.remaining === 0;

  return (
    <section
      aria-labelledby="billing-hero"
      className="flex flex-col gap-5 rounded-card bg-money-hero p-5 text-on-hero lg:flex-row lg:items-end lg:gap-12 lg:p-8"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <h2 id="billing-hero" className="m-0 text-sm font-semibold text-white/70">
          {done ? t('hero.done') : t('hero.left')}
        </h2>
        <p className="m-0 font-display text-[28px] leading-tight font-extrabold tabular-nums lg:text-[36px]">
          {money(done ? total.paid : total.remaining)}
        </p>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={share}
          aria-label={t('hero.progress', { percent: f.number(share) })}
          className="h-1.5 overflow-hidden rounded-full bg-white/15"
        >
          <span
            className="block h-full rounded-full bg-white"
            style={{ width: `${String(share)}%` }}
          />
        </div>
        <dl className="m-0 flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-white/70">
          <div className="flex gap-1.5">
            <dt>{t('hero.paid')}</dt>
            <dd className="m-0 font-semibold text-white tabular-nums">{money(total.paid)}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt>{t('hero.count')}</dt>
            <dd className="m-0 font-semibold text-white tabular-nums">
              {t('hero.ofCount', {
                paid: f.number(total.paid_count),
                count: f.number(total.count),
              })}
            </dd>
          </div>
          {total.in_review > 0 && (
            <div className="flex gap-1.5">
              <dt>{t('hero.review')}</dt>
              <dd className="m-0 font-semibold text-white tabular-nums">
                {money(total.in_review)}
              </dd>
            </div>
          )}
        </dl>
      </div>
      {next && <NextDue next={next} pending={pending} />}
    </section>
  );
}

/** «پیش‌پرداخت», «قسط ۲». */
function useInstalmentName(pending: boolean) {
  const { t } = useTranslation('billing');
  const f = useFormat();
  return (number: number) => {
    if (number === 0) return t(pending ? 'activation.prepayment' : 'prepayment');
    return t('number', { n: f.number(number) });
  };
}

/** The glass box on the card: the next instalment, when, and its pay button. */
function NextDue({ next, pending }: { next: BillingInstallment; pending: boolean }) {
  const { t } = useTranslation('billing');
  const f = useFormat();
  const money = useMoney(next.currency);
  const name = useInstalmentName(pending)(next.number);
  const when = next.due_date
    ? t(next.overdue ? 'next.overdue' : 'next.on', { date: f.date(next.due_date) })
    : next.condition;

  return (
    <div className="flex flex-col gap-3 rounded-[20px] bg-white/10 p-4 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)] lg:w-80 lg:flex-none">
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-xs font-semibold text-white/70">{t('next.title')}</span>
          <span className="font-bold">{name}</span>
          {when && (
            <span
              className={`text-[13px] ${next.overdue ? 'font-bold text-white' : 'text-white/70'}`}
            >
              {when}
            </span>
          )}
        </span>
        <b className="whitespace-nowrap tabular-nums">{money(next.amount)}</b>
      </div>
      {next.status === 'due' && <PayButton row={next} variant="light" label={t('next.pay')} />}
    </div>
  );
}

/** Opens the instalment's invoice; Django makes it first when it has none yet. */
function PayButton({
  row,
  variant,
  label,
}: {
  row: BillingInstallment;
  variant: 'light' | 'primary';
  label: string;
}) {
  const { t } = useTranslation('billing');
  const navigate = useNavigate();
  const pay = usePayInstalment();
  if (row.payment_id !== null)
    return (
      <Link to={`/payments/${String(row.payment_id)}`} className={buttonClass(variant)}>
        {label}
      </Link>
    );
  return (
    <Button
      variant={variant}
      disabled={pay.isPending}
      onClick={() =>
        pay.mutate(row.id, {
          onSuccess: ({ payment_id }) => void navigate(`/payments/${String(payment_id)}`),
          onError: () => toast.error(t('payError')),
        })
      }
    >
      {label}
    </Button>
  );
}

/** Instalments in a second currency (a contract priced in euros with a toman prepayment). */
function OtherCurrencies({ totals }: { totals: BillingTotal[] }) {
  const { t } = useTranslation('billing');
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {totals.map((total) => (
        <OtherCurrency key={total.currency ?? ''} total={total} label={t('hero.left')} />
      ))}
    </ul>
  );
}

function OtherCurrency({ total, label }: { total: BillingTotal; label: string }) {
  const money = useMoney(total.currency);
  return (
    <li className="flex items-center justify-between gap-3 rounded-card bg-surface px-5 py-3.5 shadow-[inset_0_0_0_1px_var(--hair)]">
      <span className="text-sm text-text-2">{label}</span>
      <b className="tabular-nums">{money(total.remaining)}</b>
    </li>
  );
}

/** Every instalment, the contract page's list; a due one without an invoice yet still has a pay button. */
function Instalments({ items, pending }: { items: BillingInstallment[]; pending: boolean }) {
  const { t } = useTranslation('billing');
  const nameOf = useInstalmentName(pending);
  const views = useInstalmentViews(items).map((view, index) => {
    const row = items[index];
    if (!row) return view;
    const activating = pending && row.number === 0;
    const name = activating ? nameOf(row.number) : view.name;
    if (row.status !== 'due' || (!activating && row.payment_id !== null)) return { ...view, name };
    return {
      ...view,
      name,
      action: (
        <PayButton
          row={row}
          variant="primary"
          label={activating ? name : t('payNamed', { name })}
        />
      ),
    };
  });
  return (
    <SectionCard id="billing-instalments" size="md" title={t('instalments')}>
      <div className="pt-1">
        <InstalmentList items={views} label={t('instalments')} />
      </div>
    </SectionCard>
  );
}

/** Every payment that reached the team, or a receipt they are reading or turned down. */
function History({ data }: { data: BillingData }) {
  const { t } = useTranslation('billing');
  const [more, setMore] = useState(false);
  const extra = useInfiniteQuery({ ...billingHistoryQuery(data.next ?? 0), enabled: more });
  const rows = [...data.history, ...(extra.data?.pages.flatMap((page) => page.history) ?? [])];
  const hasMore = more ? extra.hasNextPage : data.next !== null;

  return (
    <SectionCard id="billing-history" size="md" title={t('history.title')}>
      {rows.length === 0 ? (
        <EmptyState icon="card">{t('history.empty')}</EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0 pb-2">
          {rows.map((row) => (
            <HistoryRow key={row.id} row={row} />
          ))}
        </ul>
      )}
      {hasMore && (
        <div className="flex justify-center px-5 pb-5">
          <Button
            variant="soft"
            disabled={extra.isFetching}
            onClick={() => (more ? void extra.fetchNextPage() : setMore(true))}
          >
            {t('history.more')}
          </Button>
        </div>
      )}
    </SectionCard>
  );
}

function HistoryRow({ row }: { row: BillingRow }) {
  const { t } = useTranslation('billing');
  const f = useFormat();
  const money = useMoney(row.currency);
  const [first, ...rest] = row.labels;
  const label = rest.length ? t('history.andMore', { first, n: f.number(rest.length) }) : first;
  const date = f.date(row.paid_at ?? row.created_at);
  const how =
    row.method === 'online'
      ? t('history.online')
      : row.method === 'receipt'
        ? t('history.receipt')
        : row.method === 'cash'
          ? t('history.cash')
          : null;

  return (
    <li className="shadow-[inset_0_1px_0_var(--hair)] first:shadow-none">
      <Link
        to={`/payments/${String(row.id)}`}
        className="flex min-h-16 items-center gap-3 px-5 py-3 lg:px-6"
      >
        <span
          aria-hidden="true"
          className={`flex size-10 flex-none items-center justify-center rounded-full ${
            row.status === 'paid'
              ? 'bg-good-tint text-good'
              : row.status === 'review'
                ? 'bg-info-tint text-info'
                : 'bg-danger-tint text-danger'
          }`}
        >
          <Icon
            name={row.status === 'paid' ? 'check' : row.status === 'review' ? 'clock' : 'alert'}
            size={18}
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-semibold">{label}</span>
          <span className="text-[13px] text-text-2">{how ? `${date} · ${how}` : date}</span>
          {row.status === 'declined' && row.decline_reason && (
            <span className="text-[13px] text-danger">{row.decline_reason}</span>
          )}
        </span>
        <span className="flex flex-col items-end gap-1">
          <b className="whitespace-nowrap tabular-nums">{money(row.amount)}</b>
          {row.status !== 'paid' && (
            <Chip tone={row.status === 'review' ? 'info' : 'danger'} small>
              {t(`history.status.${row.status}`)}
            </Chip>
          )}
        </span>
      </Link>
    </li>
  );
}

function CreditLine({ credit }: { credit: number }) {
  const { t } = useTranslation('billing');
  const money = useMoney('IRT');
  return (
    <p className="m-0 flex items-center gap-3 rounded-card bg-good-tint px-5 py-4 text-sm text-good">
      <Icon name="coin" size={20} className="flex-none" />
      <span className="flex-1">{t('credit')}</span>
      <b className="tabular-nums">{money(credit)}</b>
    </p>
  );
}
