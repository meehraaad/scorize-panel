import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { SectionCard } from '@/components/ui/SectionCard';
import { TextField } from '@/components/ui/TextField';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { hrPath } from '../paths';
import {
  firstDayOf,
  MANUAL,
  payrollExportUrl,
  type Kpi,
  type KpiResults,
  type PayMonth,
  type Payroll,
  type ResultRow,
  type Slip,
} from '../pay/api';
import { Disputes } from '../pay/components/Disputes';
import {
  useFinalPayroll,
  useReopenMonth,
  useSaveResults,
  useShowMonth,
  useStartPayroll,
} from '../pay/mutations';
import { parseNumber } from '../pay/numbers';

interface Missing {
  row: ResultRow;
  kpi: Kpi;
}

type Step = 0 | 1 | 2;
const STATES = ['check', 'shown', 'paid'] as const;

export const slipRewards = (slip: Slip) =>
  slip.rewards_total ?? Math.max(slip.gross - slip.base, 0);
export const slipDeductions = (slip: Slip) =>
  slip.deductions_total ?? slip.insurance + slip.tax + slip.deduction + slip.after_tax;

/** Works a month's pay out as a draft once, when it has begun and has none yet. */
export function useDraftPay(
  month: PayMonth,
  shift: number,
  results: KpiResults | undefined,
  payroll: Payroll | undefined,
  enabled: boolean,
) {
  const start = useStartPayroll();
  const asked = useRef(new Set<string>());
  const key = `${String(month.year)}-${String(month.month)}`;
  const needed =
    enabled && shift <= 0 && !!results && !!payroll && payroll.id === null && !results.final;
  useEffect(() => {
    if (!needed || asked.current.has(key)) return;
    asked.current.add(key);
    start.mutate(month);
  }, [needed, key, month, start]);
}

/**
 * Payment Report & Workflow Card (`bg-hero`) for the unified Staff + Pay page:
 * Jalali month switcher, 4 totals (Net, + Rewards, − Deductions/Tax, Avg KPI Score + seen),
 * 3-step payroll workflow, CSV export, plus inline Missing Manual KPIs and Open Objections.
 */
export function PayrollWorkflowCard({
  month,
  shift,
  onShift,
  results,
  payroll,
}: {
  month: PayMonth;
  shift: number;
  onShift: (shift: number) => void;
  results: KpiResults;
  payroll: Payroll;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const kpis = new Map(results.kpis.map((kpi) => [kpi.id, kpi]));
  const missing: Missing[] = results.rows.flatMap((row) =>
    row.kpis.flatMap((id) => {
      const kpi = kpis.get(id);
      return kpi && kpi.metric === MANUAL && !kpi.trial && row.results[String(id)] === undefined
        ? [{ row, kpi }]
        : [];
    }),
  );
  const openDisputes = results.disputes.filter((row) => row.status === 'open').length;
  const step: Step = payroll.status === 'final' || results.final ? 2 : results.closed ? 1 : 0;

  const scored = results.rows.filter((row) => row.score !== null);
  const average = scored.length
    ? scored.reduce((sum, row) => sum + (row.score ?? 0), 0) / scored.length
    : null;
  const totals = payroll.totals;
  const stats = [
    { key: 'net', label: t('pay.month.stat.net'), value: f.number(totals.net) },
    {
      key: 'plus',
      label: t('pay.month.stat.plus'),
      value: f.number(totals.rewards_total ?? Math.max(totals.gross - totals.base, 0)),
    },
    {
      key: 'minus',
      label: t('pay.month.col.minus'),
      value: f.number(
        totals.deductions_total ??
          totals.insurance + totals.tax + totals.deduction + totals.after_tax,
      ),
    },
    {
      key: 'score',
      label: t('pay.month.stat.score'),
      value: average === null ? '—' : f.number(Math.round(average)),
    },
  ];
  const steps = [
    { key: 'check', label: t('pay.month.step.check') },
    { key: 'show', label: t('pay.month.step.show') },
    { key: 'pay', label: t('pay.month.step.pay') },
  ];

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label={t('pay.month.label')}
        className="flex flex-col gap-5 rounded-card bg-hero p-5 text-on-hero lg:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <IconButton
              icon="chevronEnd"
              tone="inherit"
              aria-label={t('pay.previous')}
              onClick={() => onShift(shift - 1)}
            />
            <h2 className="m-0 min-w-36 text-center text-lead font-extrabold" aria-live="polite">
              {f.monthYear(firstDayOf(month))}
            </h2>
            <IconButton
              icon="chevronStart"
              tone="inherit"
              aria-label={t('pay.next')}
              disabled={shift >= 1}
              onClick={() => onShift(shift + 1)}
            />
          </div>
          <Chip tone={step === 2 ? 'good' : step === 1 ? 'info' : 'warn'} dot>
            {t(`pay.month.state.${STATES[step]}`)}
          </Chip>
        </div>
        <dl className="m-0 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((stat) => (
            <div
              key={stat.key}
              className="flex flex-col gap-1 rounded-2xl bg-hero-raised px-4 py-3"
            >
              <dt className="text-[13px] text-on-hero-2">{stat.label}</dt>
              <dd className="m-0 text-[22px] font-extrabold tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
        <ol
          aria-label={t('pay.month.steps')}
          className="m-0 grid list-none gap-2 p-0 sm:grid-cols-3"
        >
          {steps.map((item, index) => (
            <li
              key={item.key}
              aria-current={index === step ? 'step' : undefined}
              className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${
                index === step ? 'bg-hero-raised' : ''
              }`}
            >
              <span
                className={`flex size-8 flex-none items-center justify-center rounded-full text-[14px] font-extrabold ${
                  index < step || (index === 2 && step === 2)
                    ? 'bg-good text-on-primary'
                    : index === step
                      ? 'bg-hero-current text-hero'
                      : 'border border-hero-line text-on-hero-3'
                }`}
              >
                {index < step || (index === 2 && step === 2) ? (
                  <Icon name="check" size={16} />
                ) : (
                  f.number(index + 1)
                )}
              </span>
              <span className={index > step ? 'text-on-hero-3' : 'font-bold'}>{item.label}</span>
            </li>
          ))}
        </ol>
        <NextAction
          month={month}
          step={step}
          results={results}
          payroll={payroll}
          missing={missing.length}
          openDisputes={openDisputes}
        />
      </section>
      {results.kpis.length === 0 && step === 0 && (
        <EmptyState
          variant="card"
          title={t('pay.month.none')}
          action={
            <Link className="font-semibold text-primary-text" to={hrPath('settings/plans')}>
              {t('pay.month.makePlans')}
            </Link>
          }
        >
          {t('pay.month.noneHint')}
        </EmptyState>
      )}
      {step === 0 && missing.length > 0 && <MissingValues data={results} missing={missing} />}
      <Disputes disputes={results.disputes} readOnly={step === 2} />
    </div>
  );
}

function NextAction({
  month,
  step,
  results,
  payroll,
  missing,
  openDisputes,
}: {
  month: PayMonth;
  step: Step;
  results: KpiResults;
  payroll: Payroll;
  missing: number;
  openDisputes: number;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const show = useShowMonth();
  const reopen = useReopenMonth();
  const final = useFinalPayroll();
  const [confirming, setConfirming] = useState(false);
  const hint = 'text-[14px] leading-6 text-on-hero-2';

  if (step === 0)
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hero-line pt-4">
        <p className={`m-0 max-w-2xl ${hint}`}>
          {missing > 0
            ? t('pay.month.checkBlocked', { n: f.number(missing) })
            : t('pay.month.checkHint')}
        </p>
        <Button
          disabled={missing > 0 || show.isPending || payroll.slips.length === 0}
          onClick={() =>
            show.mutate(month, {
              onSuccess: () => toast.success(t('pay.month.shown')),
              onError: () => toast.error(t('error')),
            })
          }
        >
          {t('pay.month.show')}
        </Button>
      </div>
    );

  if (step === 1)
    return (
      <div className="flex flex-col gap-3 border-t border-hero-line pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={`m-0 max-w-2xl ${hint}`}>
            {[
              results.disputes_until &&
                t('pay.month.objectUntil', { date: f.date(results.disputes_until) }),
              t('pay.month.seen', {
                n: f.number(payroll.seen),
                of: f.number(payroll.slips.length),
              }),
              openDisputes > 0 && t('pay.month.answerFirst', { n: f.number(openDisputes) }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="onLuxe"
              disabled={reopen.isPending}
              onClick={() =>
                reopen.mutate(month, {
                  onSuccess: () => toast.success(t('pay.review.reopened')),
                  onError: () => toast.error(t('error')),
                })
              }
            >
              {t('pay.month.hide')}
            </Button>
            {!confirming && (
              <Button
                disabled={openDisputes > 0 || payroll.id === null}
                onClick={() => setConfirming(true)}
              >
                {t('pay.month.pay')}
              </Button>
            )}
          </div>
        </div>
        {confirming && payroll.id !== null && (
          <InlineConfirm
            message={t('pay.month.payConfirm', { amount: f.number(payroll.totals.net) })}
            confirmLabel={t('pay.month.payYes')}
            cancelLabel={t('me.cancel')}
            pending={final.isPending}
            onCancel={() => setConfirming(false)}
            onConfirm={() =>
              payroll.id !== null &&
              final.mutate(payroll.id, {
                onSuccess: () => toast.success(t('pay.payroll.finalDone')),
                onError: () => toast.error(t('error')),
              })
            }
          />
        )}
      </div>
    );

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hero-line pt-4">
      <p className={`m-0 max-w-2xl ${hint}`}>
        {payroll.finalized_at
          ? t('pay.month.paidBy', {
              name: payroll.finalized_by ?? '',
              date: f.date(payroll.finalized_at),
            })
          : t('pay.month.paidHint')}
      </p>
      {payroll.id !== null && (
        <a href={payrollExportUrl(payroll.id)} download className={buttonClass('onLuxe')}>
          {t('pay.month.export')}
        </a>
      )}
    </div>
  );
}

function MissingValues({ data, missing }: { data: KpiResults; missing: Missing[] }) {
  const { t } = useTranslation('hr');
  const save = useSaveResults();
  const [values, setValues] = useState<Record<string, string>>({});
  const keyOf = (item: Missing) => `${String(item.row.staff.id)}:${String(item.kpi.id)}`;
  const typed = missing.filter((item) => (values[keyOf(item)] ?? '').trim() !== '');
  const bad = typed.some((item) => parseNumber(values[keyOf(item)] ?? '') === null);
  return (
    <SectionCard
      id="month-missing"
      variant="panel"
      size="lg"
      title={t('pay.month.missingTitle')}
      subtitle={t('pay.month.missingHint')}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {missing.map((item) => (
          <TextField
            key={keyOf(item)}
            label={t('pay.month.missingLabel', { name: item.row.staff.name, kpi: item.kpi.name })}
            hint={t(
              item.kpi.direction === 'lower' ? 'pay.kpis.targetAtMost' : 'pay.kpis.targetIs',
              { target: item.kpi.target, unit: item.kpi.unit },
            )}
            inputMode="decimal"
            dir="ltr"
            value={values[keyOf(item)] ?? ''}
            error={
              (values[keyOf(item)] ?? '').trim() && parseNumber(values[keyOf(item)] ?? '') === null
                ? t('pay.results.notNumber')
                : undefined
            }
            onChange={(event) => setValues({ ...values, [keyOf(item)]: event.target.value })}
          />
        ))}
      </div>
      <Button
        className="mt-4"
        disabled={typed.length === 0 || bad || save.isPending}
        onClick={() =>
          save.mutate(
            {
              year: data.year,
              month: data.month,
              results: typed.map((item) => ({
                staff: item.row.staff.id,
                kpi: item.kpi.id,
                result: parseNumber(values[keyOf(item)] ?? ''),
              })),
            },
            {
              onSuccess: () => {
                setValues({});
                toast.success(t('pay.results.saved'));
              },
              onError: () => toast.error(t('error')),
            },
          )
        }
      >
        {t('pay.save')}
      </Button>
    </SectionCard>
  );
}
