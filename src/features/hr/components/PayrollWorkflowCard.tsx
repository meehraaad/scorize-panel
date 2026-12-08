import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { rulesPath } from '../paths';
import {
  firstDayOf,
  payrollExportUrl,
  type KpiResults,
  type PayMonth,
  type Payroll,
} from '../pay/api';
import { missingValues } from '../pay/monthState';
import { useFinalPayroll, useReopenMonth, useShowMonth } from '../pay/mutations';

type Step = 0 | 1 | 2;
const STATES = ['check', 'shown', 'paid'] as const;

/**
 * The month's pay band (`bg-hero`) above the staff list's pay columns: the month, its four totals
 * (net, rewards, deductions, average score), the three steps (check, show to staff, pay) and the
 * next one's action. What blocks a step (a value not entered, an objection) is listed in «نیاز به
 * توجه» below, each opening the person's pane.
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
  const missing = missingValues(results);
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
              icon="chevronStart"
              tone="inherit"
              aria-label={t('pay.previous')}
              onClick={() => onShift(shift - 1)}
            />
            <h2 className="m-0 min-w-36 text-center text-lead font-extrabold" aria-live="polite">
              {f.monthYear(firstDayOf(month))}
            </h2>
            <IconButton
              icon="chevronEnd"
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
        <dl className="m-0 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          {stats.map((stat) => (
            <div
              key={stat.key}
              className="flex min-w-0 flex-col gap-1 rounded-2xl bg-hero-raised px-3 py-3 sm:px-4"
            >
              <dt className="truncate text-[13px] text-on-hero-2">{stat.label}</dt>
              {/* A ten-digit toman total fits a phone's half-width tile */}
              <dd className="m-0 text-[17px] font-extrabold break-words tabular-nums sm:text-[22px]">
                {stat.value}
              </dd>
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
            <Link className="font-semibold text-primary-text" to={rulesPath()}>
              {t('pay.month.makePlans')}
            </Link>
          }
        >
          {t('pay.month.noneHint')}
        </EmptyState>
      )}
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
  // Which step waits for a second click: showing the slips, taking them back, or paying
  const [confirming, setConfirming] = useState<'show' | 'hide' | 'pay' | null>(null);
  const hint = 'text-[14px] leading-6 text-on-hero-2';

  if (step === 0)
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hero-line pt-4">
        <p className={`m-0 max-w-2xl ${hint}`}>
          {missing > 0
            ? t('pay.month.checkBlocked', { n: f.number(missing) })
            : t('pay.month.checkHint')}
        </p>
        {confirming === 'show' ? (
          <InlineConfirm
            message={t('pay.month.showConfirm', { n: f.number(payroll.slips.length) })}
            confirmLabel={t('pay.month.show')}
            cancelLabel={t('me.cancel')}
            pending={show.isPending}
            onCancel={() => setConfirming(null)}
            onConfirm={() =>
              show.mutate(month, {
                onSuccess: () => {
                  setConfirming(null);
                  toast.success(t('pay.month.shown'));
                },
                onError: () => toast.error(t('error')),
              })
            }
          />
        ) : (
          <Button
            disabled={missing > 0 || show.isPending || payroll.slips.length === 0}
            onClick={() => setConfirming('show')}
          >
            {t('pay.month.show')}
          </Button>
        )}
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
            {confirming === null && (
              <>
                <Button
                  variant="onLuxe"
                  disabled={reopen.isPending}
                  onClick={() => setConfirming('hide')}
                >
                  {t('pay.month.hide')}
                </Button>
                <Button
                  disabled={openDisputes > 0 || payroll.id === null}
                  onClick={() => setConfirming('pay')}
                >
                  {t('pay.month.pay')}
                </Button>
              </>
            )}
          </div>
        </div>
        {confirming === 'hide' && (
          <InlineConfirm
            message={t('pay.month.hideConfirm')}
            confirmLabel={t('pay.month.hide')}
            cancelLabel={t('me.cancel')}
            pending={reopen.isPending}
            onCancel={() => setConfirming(null)}
            onConfirm={() =>
              reopen.mutate(month, {
                onSuccess: () => {
                  setConfirming(null);
                  toast.success(t('pay.review.reopened'));
                },
                onError: () => toast.error(t('error')),
              })
            }
          />
        )}
        {confirming === 'pay' && payroll.id !== null && (
          <InlineConfirm
            message={t('pay.month.payConfirm', { amount: f.number(payroll.totals.net) })}
            confirmLabel={t('pay.month.payYes')}
            cancelLabel={t('me.cancel')}
            pending={final.isPending}
            onCancel={() => setConfirming(null)}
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
