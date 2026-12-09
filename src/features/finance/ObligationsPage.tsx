import { useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSearchParams } from '@/lib/router/searchParams';
import { Button } from '@/components/ui/Button';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon, type IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { PageStack } from '@/components/ui/PageColumns';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { ALL_EXPENSES_PERMISSION, OWN_EXPENSES_PERMISSION, type Currency } from './api';

/** Writers' rates are set in HR: its key (human_resource.manage_pay) and page (features don't import each other). */
const PAY_PERMISSION = 'manage_pay';
const WRITER_RATES_PATH = '/hr/settings/writers';
import {
  obligationsQuery,
  type ObligationsData,
  type Receivable,
  type RecurringState,
  type WriterPayout,
} from './boardApi';
import { MonthPill } from './components/MonthPill';
import { middleOf, thisMonth } from './monthValue';
import { financeError } from './errors';
import { useFinanceFormat } from './format';
import { useRemindInstalment } from './mutations';

const ExpenseDialog = lazy(() => import('./components/ExpenseDialog'));
const RecurringDialog = lazy(() => import('./components/RecurringDialog'));

/** The forecast's four steps: today's money, plus what comes, less what goes, equals the end. */
const FORECAST = [
  { key: 'today', sign: '' },
  { key: 'coming', sign: '+' },
  { key: 'going', sign: '−' },
  { key: 'end', sign: '=' },
] as const;
/** The month's pay as HR works it out: base pay, KPI bonuses, commission and overtime. */
const PAYROLL_PARTS = ['payroll', 'kpi', 'addition'] as const;
/** The months to come the picker offers (lang `obligations.MONTHS_AHEAD`). */
const MONTHS_AHEAD = 6;

const RECEIVABLE_TONE: Record<Receivable['state'], ChipTone> = {
  received: 'good',
  late: 'warn',
  due: 'neutral',
};
const PAYABLE_TONE: Record<RecurringState['state'], ChipTone> = {
  paid: 'good',
  late: 'danger',
  due: 'primary',
};

/**
 * «دریافتنی و پرداختنی» (design board of the same name): what should come in this month (contracts'
 * instalments, older unpaid ones carried) and go out (the month's pay from HR, and each recurring
 * payment), and, in the current month, what is left at its end if it does. A late instalment's
 * «یادآوری» gives its seller a follow-up task (the customer gets nothing from here); a recurring
 * payment's «پرداخت» books its expense for the month, once. Django: `obligations/`.
 */
export default function ObligationsPage() {
  const { t } = useTranslation('finance');
  const user = useUser();
  const [params, setParams] = useSearchParams();
  const month = params.get('month');
  const { data } = useSuspenseQuery(obligationsQuery(month));
  // A month to come is only looked at: its payments are booked once it starts.
  const books =
    data.month <= thisMonth() &&
    hasAnyPermission(user, [ALL_EXPENSES_PERMISSION, OWN_EXPENSES_PERMISSION]);
  const managesRecurring = hasAnyPermission(user, [ALL_EXPENSES_PERMISSION]);
  const [paying, setPaying] = useState<RecurringState | WriterPayout | null>(null);
  const [adding, setAdding] = useState(false);
  const go = (value: string | null) =>
    setParams(
      (current) => {
        if (value) current.set('month', value);
        else current.delete('month');
        return current;
      },
      { replace: true },
    );

  return (
    <PageStack>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="m-0 font-display text-[26px] font-extrabold lg:text-[30px]">
            {t('obligations.title')}
          </h1>
          <MonthPill value={data.month} ahead={MONTHS_AHEAD} onChange={go} />
        </div>
        {managesRecurring && (
          <Button variant="outline" onClick={() => setAdding(true)}>
            <Icon name="retry" size={18} />
            {t('obligations.newRecurring')}
          </Button>
        )}
      </header>

      {data.missing_rates.length > 0 && (
        <Notice tone="warn">
          {t('month.missingRates', {
            currencies: data.missing_rates.map((code) => t(`currency.${code}`)).join('، '),
          })}
        </Notice>
      )}

      {data.forecast && <Forecast data={data} />}

      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
        <Receivables data={data} />
        <Payables data={data} onPay={books ? setPaying : null} />
      </div>

      <Suspense fallback={null}>
        {paying && (
          <ExpenseDialog
            expense={null}
            pays={
              'writer' in paying
                ? { writer: paying, period: paying.period ?? data.month }
                : { recurring: paying, period: paying.period ?? data.month }
            }
            onClose={() => setPaying(null)}
          />
        )}
        {adding && <RecurringDialog onClose={() => setAdding(false)} />}
      </Suspense>
    </PageStack>
  );
}

function Forecast({ data }: { data: ObligationsData }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const forecast = data.forecast;
  if (!forecast) return null;
  const main = data.main_currency;
  const late = data.totals.receivables.late;
  return (
    <section
      aria-label={t('obligations.forecast.label')}
      className="flex flex-col gap-5 rounded-[28px] bg-money-hero p-5 text-on-hero lg:px-8 lg:py-7"
    >
      <span className="text-[13px] text-on-hero-2">
        {t('obligations.forecast.until', { date: f.dateShort(`${data.last}T12:00:00`) })}
      </span>
      <dl className="m-0 grid grid-cols-2 items-center gap-5 lg:grid-cols-4">
        {FORECAST.map(({ key, sign }) => {
          const amount = forecast[key];
          const end = key === 'end';
          return (
            <div
              key={key}
              className={`flex flex-col gap-1.5 ${
                end
                  ? 'rounded-[18px] border border-[#d4a65c]/55 bg-white/[0.06] px-5 py-4 text-[#f3d79c]'
                  : ''
              }`}
            >
              <dt
                className={`text-[13px] ${
                  key === 'coming'
                    ? 'text-[#7fd8a6]'
                    : key === 'going'
                      ? 'text-hero-danger'
                      : end
                        ? ''
                        : 'text-on-hero-2'
                }`}
              >
                {sign && <span aria-hidden="true">{sign} </span>}
                {t(`obligations.forecast.${key}`)}
              </dt>
              <dd className="m-0 text-[28px] leading-tight font-extrabold tabular-nums">
                {end
                  ? t('obligations.forecast.about', { amount: m.money(amount, main) })
                  : m.money(amount, main)}
              </dd>
            </div>
          );
        })}
      </dl>
      {late > 0 && (
        <p className="m-0 text-[13px] text-on-hero-2">
          {t('obligations.forecast.ifLate', { amount: m.money(forecast.if_late_stay, main) })}
        </p>
      )}
    </section>
  );
}

function Receivables({ data }: { data: ObligationsData }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const remind = useRemindInstalment();
  const totals = data.totals.receivables;
  const all = totals.received + totals.late + totals.coming;
  const late = data.receivables.filter((row) => row.state === 'late').length;
  const coming = data.receivables.filter((row) => row.state === 'due').length;
  const send = (row: Receivable) =>
    remind.mutate(row.id, {
      onSuccess: (answer) =>
        toast.success(
          answer.to
            ? t('obligations.reminded', { name: answer.to })
            : t('obligations.remindedFinance'),
        ),
      onError: (error) => toast.error(t(financeError(error))),
    });
  return (
    <section
      aria-labelledby="obligations-in"
      className="flex flex-col overflow-hidden rounded-[26px] border border-hair bg-surface"
    >
      <div className="flex flex-col gap-3 px-5 pt-5 pb-4 lg:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="obligations-in" className="m-0 font-display text-section font-bold">
            {t('obligations.receivables')}
          </h2>
          <span className="text-[13px] text-text-2">
            {t('obligations.receivablesOf', { month: f.month(`${data.first}T12:00:00`) })}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <div
            role="img"
            aria-label={t('obligations.receivedShare')}
            className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-track"
          >
            <span
              className="h-full bg-good"
              style={{ width: `${String(all ? (totals.received / all) * 100 : 0)}%` }}
            />
            <span
              className="h-full bg-amber"
              style={{ width: `${String(all ? (totals.late / all) * 100 : 0)}%` }}
            />
          </div>
          <span className="text-[13px] font-bold tabular-nums">
            {m.money(totals.received, data.main_currency)} / {m.money(all, data.main_currency)}
          </span>
        </div>
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[12px] text-text-2">
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-good" aria-hidden="true" />
            {t('obligations.receivedLegend')}
          </li>
          {late > 0 && (
            <li className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-amber" aria-hidden="true" />
              {t('obligations.lateLegend', { n: f.number(late) })}
            </li>
          )}
          {coming > 0 && (
            <li className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-track" aria-hidden="true" />
              {t('obligations.comingLegend', { n: f.number(coming) })}
            </li>
          )}
        </ul>
      </div>
      {data.receivables.length === 0 ? (
        <div className="px-5 pb-5">
          <EmptyState variant="inset" icon="check">
            {t('obligations.noReceivables')}
          </EmptyState>
        </div>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {data.receivables.map((row) => (
            <li
              key={row.id}
              className="flex min-h-[72px] items-center gap-3 border-t border-hair px-5 py-3 lg:px-6"
            >
              <DayTile date={row.due} carried={row.carried} month={data.month} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-bold">{row.name}</span>
                <span className="truncate text-[12px] text-text-2">{row.title}</span>
              </span>
              <span className="flex flex-none flex-col items-end gap-1">
                <strong className="tabular-nums">{m.money(row.amount, row.currency)}</strong>
                <Chip tone={RECEIVABLE_TONE[row.state]} small>
                  {row.state === 'received'
                    ? t('obligations.received')
                    : row.state === 'late'
                      ? t('obligations.daysLate', { n: f.number(row.days) })
                      : row.days === 0
                        ? t('obligations.today')
                        : t('obligations.daysLeft', { n: f.number(row.days) })}
                </Chip>
              </span>
              {row.state === 'late' && (
                <IconButton
                  icon="bell"
                  shape="rounded"
                  className="bg-canvas"
                  aria-label={t('obligations.remindOf', { name: row.name })}
                  tip={t('obligations.remind')}
                  disabled={remind.isPending}
                  onClick={() => send(row)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The day over its month; a carried one from another year (than the month looked at) names it. */
function DayTile({ date, carried, month }: { date: string; carried: boolean; month: string }) {
  const f = useFormat();
  const at = `${date}T12:00:00`;
  const { day, month: name } = f.dayMonth(at);
  const yearOf = (value: Date | string) => f.monthYear(value).split(' ').at(-1);
  const otherYear = yearOf(at) !== yearOf(middleOf(month));
  return (
    <span
      className={`flex min-w-11 flex-none flex-col items-center rounded-xl px-1 py-1 ${carried ? 'bg-warn-tint text-warn' : ''}`}
    >
      <strong className="text-lg leading-tight font-extrabold tabular-nums">{day}</strong>
      <span className="text-[11px] text-text-2">{name}</span>
      {otherYear && (
        <span className="text-[10px] leading-tight text-text-2 tabular-nums">{yearOf(at)}</span>
      )}
    </span>
  );
}

const SOURCE_ICON: Record<'payroll' | 'kpi' | 'addition' | 'recurring', IconName> = {
  payroll: 'users',
  kpi: 'star',
  addition: 'chart',
  recurring: 'retry',
};

function Payables({
  data,
  onPay,
}: {
  data: ObligationsData;
  onPay: ((row: RecurringState | WriterPayout) => void) | null;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  // Writers' rates are set in HR (`human_resource.manage_pay`): a link only for those who may.
  const setsRates = hasAnyPermission(useUser(), [PAY_PERMISSION]);
  const totals = data.totals.payables;
  const all = totals.paid + totals.left;
  const toman: Currency = 'toman';
  const payroll = data.payroll;
  return (
    <section
      aria-labelledby="obligations-out"
      className="flex flex-col overflow-hidden rounded-[26px] border border-hair bg-surface"
    >
      <div className="flex flex-col gap-3 px-5 pt-5 pb-4 lg:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="obligations-out" className="m-0 font-display text-section font-bold">
            {t('obligations.payables')}
          </h2>
          <span className="text-[13px] text-text-2">{t('obligations.payablesHint')}</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-track" aria-hidden="true">
            <div
              className="h-full rounded-full bg-text"
              style={{ width: `${String(all ? (totals.paid / all) * 100 : 0)}%` }}
            />
          </div>
          <span className="text-[13px] font-bold tabular-nums">
            {m.money(totals.paid, data.main_currency)} / {m.money(all, data.main_currency)}
          </span>
        </div>
      </div>
      <ul className="m-0 flex list-none flex-col p-0 [&>li]:min-h-[72px] [&>li]:px-5 lg:[&>li]:px-6">
        {payroll ? (
          PAYROLL_PARTS.map((key) => {
            const amount =
              key === 'payroll' ? payroll.base : key === 'kpi' ? payroll.kpi : payroll.addition;
            if (key !== 'payroll' && !amount) return null;
            return (
              <li key={key} className="flex items-center gap-3 border-t border-hair py-3">
                <SourceIcon icon={SOURCE_ICON[key]} tone="info" />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate font-bold">{t(`obligations.payroll.${key}`)}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-[12px] text-text-2">
                    <span className="rounded-md bg-canvas px-1.5 py-0.5 font-semibold">
                      {t('obligations.source.payroll')}
                    </span>
                    {t('obligations.payroll.meta', { n: f.number(payroll.people) })}
                  </span>
                </span>
                <span className="flex flex-none flex-col items-end gap-1">
                  <strong className="tabular-nums">{m.money(amount, toman)}</strong>
                  <Chip tone={payroll.state === 'final' ? 'primary' : 'neutral'} small>
                    {t(`obligations.payroll.${payroll.state}`)}
                  </Chip>
                </span>
              </li>
            );
          })
        ) : (
          <li className="flex items-center gap-3 border-t border-hair py-3">
            <SourceIcon icon="users" tone="info" />
            <span className="flex-1 text-sm text-text-2">{t('obligations.payroll.none')}</span>
            <Link to="/hr/staff" className="text-sm font-semibold text-primary-text">
              {t('obligations.payroll.open')}
            </Link>
          </li>
        )}
        {data.recurring.map((row) => (
          <li
            key={`${String(row.id)}-${row.period ?? data.month}`}
            className="flex items-center gap-3 border-t border-hair py-3"
          >
            <SourceIcon icon="retry" tone="neutral" />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate font-bold">
                {row.title}
                {row.period ? ` · ${f.digits(row.period)}` : ''}
              </span>
              <span className="flex flex-wrap items-center gap-1.5 text-[12px] text-text-2">
                <span className="rounded-md bg-canvas px-1.5 py-0.5 font-semibold">
                  {t('obligations.source.recurring')}
                </span>
                {t('obligations.everyMonth', { day: f.number(row.day) })}
              </span>
            </span>
            <span className="flex flex-none flex-col items-end gap-1">
              <strong className="tabular-nums">{m.money(row.amount, row.currency)}</strong>
              <Chip tone={PAYABLE_TONE[row.state]} small>
                {row.state === 'paid'
                  ? t('obligations.paid')
                  : row.state === 'late'
                    ? t('obligations.daysLate', { n: f.number(row.days) })
                    : row.days === 0
                      ? t('obligations.today')
                      : t('obligations.daysLeft', { n: f.number(row.days) })}
              </Chip>
            </span>
            {row.state !== 'paid' && onPay && row.is_active && (
              <Button shape="rounded" onClick={() => onPay(row)}>
                {t('obligations.pay')}
              </Button>
            )}
          </li>
        ))}
        {data.writers.map((row) => (
          <li
            key={`writer-${String(row.writer.id)}-${row.period ?? data.month}`}
            className="flex items-center gap-3 border-t border-hair py-3"
          >
            <span
              aria-hidden="true"
              className="flex size-11 flex-none items-center justify-center rounded-[14px] bg-warn-tint text-warn"
            >
              <Icon name="pen" size={18} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate font-bold">
                {t('obligations.writer.title', { name: row.writer.name })}
                {row.period ? ` · ${f.digits(row.period)}` : ''}
              </span>
              <span className="flex flex-wrap items-center gap-1.5 text-[12px] text-text-2">
                <span className="rounded-md bg-canvas px-1.5 py-0.5 font-semibold">
                  {t('obligations.source.writers')}
                </span>
                {t('obligations.writer.meta', { n: f.number(row.orders) })}
              </span>
              {row.missing.length > 0 && (
                <span className="text-[12px] text-warn">
                  {t('obligations.writer.missing', {
                    kinds: f.list(
                      row.missing.map((kind) => t(`writingKind.${kind}`, { defaultValue: kind })),
                    ),
                  })}{' '}
                  {setsRates ? (
                    <Link
                      to={WRITER_RATES_PATH}
                      className="font-bold underline-offset-4 hover:underline"
                    >
                      {t('obligations.writer.rates')}
                    </Link>
                  ) : (
                    t('obligations.writer.ratesByHr')
                  )}
                </span>
              )}
            </span>
            <span className="flex flex-none flex-col items-end gap-1">
              <strong className="tabular-nums">{m.money(row.amount, row.currency)}</strong>
              <Chip tone={PAYABLE_TONE[row.state]} small>
                {row.state === 'paid'
                  ? t('obligations.paid')
                  : row.state === 'late'
                    ? t('obligations.daysLate', { n: f.number(row.days) })
                    : t('obligations.daysLeft', { n: f.number(row.days) })}
              </Chip>
            </span>
            {row.state !== 'paid' && row.amount > 0 && row.missing.length === 0 && onPay && (
              <Button shape="rounded" onClick={() => onPay(row)}>
                {t('obligations.pay')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!payroll && data.recurring.length === 0 && data.writers.length === 0 && (
        <p className="m-0 px-5 pb-5 text-sm text-text-2">{t('obligations.noPayables')}</p>
      )}
    </section>
  );
}

function SourceIcon({ icon, tone }: { icon: IconName; tone: 'info' | 'neutral' }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-11 flex-none items-center justify-center rounded-[14px] ${
        tone === 'info' ? 'bg-info-tint text-info' : 'bg-neutral-tint text-neutral'
      }`}
    >
      <Icon name={icon} size={18} />
    </span>
  );
}
