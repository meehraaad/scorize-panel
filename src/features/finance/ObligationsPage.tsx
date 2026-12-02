import { useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon, type IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { PageStack } from '@/components/ui/PageColumns';
import { ProgressBar } from '@/components/ui/Progress';
import { hasAnyPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { ALL_EXPENSES_PERMISSION, OWN_EXPENSES_PERMISSION, type Currency } from './api';
import {
  obligationsQuery,
  stepMonth,
  type ObligationsData,
  type Receivable,
  type RecurringState,
} from './boardApi';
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
  const f = useFormat();
  const user = useUser();
  const [params, setParams] = useSearchParams();
  const month = params.get('month');
  const { data } = useSuspenseQuery(obligationsQuery(month));
  const books = hasAnyPermission(user, [ALL_EXPENSES_PERMISSION, OWN_EXPENSES_PERMISSION]);
  const managesRecurring = hasAnyPermission(user, [ALL_EXPENSES_PERMISSION]);
  const [paying, setPaying] = useState<RecurringState | null>(null);
  const [adding, setAdding] = useState(false);
  const go = (value: string) =>
    setParams(
      (current) => {
        current.set('month', value);
        return current;
      },
      { replace: true },
    );

  return (
    <PageStack>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          <h1 className="m-0 font-display text-[26px] font-extrabold lg:text-[28px]">
            {t('obligations.title')}
          </h1>
          <span className="ms-2 flex items-center gap-1">
            <IconButton
              icon="chevronEnd"
              aria-label={t('month.previous')}
              onClick={() => go(stepMonth(data.month, -1))}
            />
            <span className="text-sm font-semibold text-text-2">
              {f.monthYear(`${data.first}T12:00:00`)}
            </span>
            <IconButton
              icon="chevronStart"
              aria-label={t('month.next')}
              onClick={() => go(stepMonth(data.month, 1))}
            />
          </span>
        </div>
        {managesRecurring && (
          <Button onClick={() => setAdding(true)}>
            <Icon name="plus" size={18} />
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
            pays={{ recurring: paying, period: data.month }}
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
      className="flex flex-col gap-4 rounded-card bg-hero p-5 text-on-hero lg:p-7"
    >
      <span className="text-[13px] text-on-hero-2">
        {t('obligations.forecast.until', { date: f.dateShort(`${data.last}T12:00:00`) })}
      </span>
      <dl className="m-0 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {FORECAST.map(({ key, sign }) => {
          const amount = forecast[key];
          return (
            <div
              key={key}
              className={`flex flex-col gap-1 rounded-2xl px-4 py-3 ${key === 'end' ? 'bg-hero-current text-hero' : 'bg-hero-raised'}`}
            >
              <dt className={`text-[13px] ${key === 'end' ? '' : 'text-on-hero-2'}`}>
                {sign && <span aria-hidden="true">{sign} </span>}
                {t(`obligations.forecast.${key}`)}
              </dt>
              <dd className="m-0 text-[22px] font-extrabold tabular-nums">
                {key === 'end'
                  ? t('obligations.forecast.about', { amount: m.money(amount, main) })
                  : m.money(amount, main)}
              </dd>
            </div>
          );
        })}
      </dl>
      {late > 0 && (
        <p className="m-0 text-sm text-on-hero-2">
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
      className="flex flex-col gap-4 rounded-card bg-surface p-5 lg:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="obligations-in" className="m-0 font-display text-section font-bold">
          {t('obligations.receivables')}
        </h2>
        <span className="text-sm text-text-2 tabular-nums">
          {m.money(totals.received, data.main_currency)} / {m.money(all, data.main_currency)}
        </span>
      </div>
      <ProgressBar
        value={all ? (totals.received / all) * 100 : 0}
        tone="good"
        label={t('obligations.receivedShare')}
      />
      <div className="flex flex-wrap gap-2">
        <Chip tone="good" dot small>
          {t('obligations.received')}
        </Chip>
        {late > 0 && (
          <Chip tone="warn" dot small>
            {t('obligations.lateCount', { n: f.number(late) })}
          </Chip>
        )}
        {coming > 0 && (
          <Chip tone="neutral" dot small>
            {t('obligations.comingCount', { n: f.number(coming) })}
          </Chip>
        )}
      </div>
      {data.receivables.length === 0 ? (
        <EmptyState variant="inset" icon="check">
          {t('obligations.noReceivables')}
        </EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {data.receivables.map((row) => (
            <li
              key={row.id}
              className="flex items-center gap-3 border-t border-hair py-3 first:border-t-0"
            >
              <DayTile date={row.due} carried={row.carried} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{row.name}</span>
                <span className="truncate text-[13px] text-text-2">{row.title}</span>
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
                <Button
                  variant="outline"

                  disabled={remind.isPending}
                  onClick={() => send(row)}
                >
                  {t('obligations.remind')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DayTile({ date, carried }: { date: string; carried: boolean }) {
  const f = useFormat();
  const { day, month } = f.dayMonth(`${date}T12:00:00`);
  return (
    <span
      className={`flex w-12 flex-none flex-col items-center rounded-xl py-1.5 ${carried ? 'bg-warn-tint text-warn' : 'bg-canvas'}`}
    >
      <strong className="text-base leading-tight tabular-nums">{day}</strong>
      <span className="text-[11px] text-text-2">{month}</span>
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
  onPay: ((row: RecurringState) => void) | null;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const totals = data.totals.payables;
  const all = totals.paid + totals.left;
  const toman: Currency = 'toman';
  const payroll = data.payroll;
  return (
    <section
      aria-labelledby="obligations-out"
      className="flex flex-col gap-4 rounded-card bg-surface p-5 lg:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="obligations-out" className="m-0 font-display text-section font-bold">
          {t('obligations.payables')}
        </h2>
        <span className="text-sm text-text-2 tabular-nums">
          {m.money(totals.paid, data.main_currency)} / {m.money(all, data.main_currency)}
        </span>
      </div>
      <p className="m-0 text-[13px] text-text-2">{t('obligations.payablesHint')}</p>
      <ul className="m-0 flex list-none flex-col p-0">
        {payroll ? (
          PAYROLL_PARTS.map((key) => {
            const amount =
              key === 'payroll' ? payroll.base : key === 'kpi' ? payroll.kpi : payroll.addition;
            if (key !== 'payroll' && !amount) return null;
            return (
              <li
                key={key}
                className="flex items-center gap-3 border-t border-hair py-3 first:border-t-0"
              >
                <SourceIcon icon={SOURCE_ICON[key]} tone="info" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold">{t(`obligations.payroll.${key}`)}</span>
                  <span className="truncate text-[13px] text-text-2">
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
          <li className="flex items-center gap-3 border-t border-hair py-3 first:border-t-0">
            <SourceIcon icon="users" tone="info" />
            <span className="flex-1 text-sm text-text-2">{t('obligations.payroll.none')}</span>
            <Link to="/hr/pay" className="text-sm font-semibold text-primary-text">
              {t('obligations.payroll.open')}
            </Link>
          </li>
        )}
        {data.recurring.map((row) => (
          <li key={row.id} className="flex items-center gap-3 border-t border-hair py-3">
            <SourceIcon icon="retry" tone="neutral" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-semibold">{row.title}</span>
              <span className="truncate text-[13px] text-text-2">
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
              <Button onClick={() => onPay(row)}>{t('obligations.pay')}</Button>
            )}
          </li>
        ))}
      </ul>
      {!payroll && data.recurring.length === 0 && (
        <p className="m-0 text-sm text-text-2">{t('obligations.noPayables')}</p>
      )}
    </section>
  );
}

function SourceIcon({ icon, tone }: { icon: IconName; tone: 'info' | 'neutral' }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-10 flex-none items-center justify-center rounded-xl ${
        tone === 'info' ? 'bg-info-tint text-info' : 'bg-neutral-tint text-neutral'
      }`}
    >
      <Icon name={icon} size={18} />
    </span>
  );
}
