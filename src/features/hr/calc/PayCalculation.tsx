import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/Progress';
import { useFormat } from '@/lib/i18n/useFormat';
import type { MyKpi, MyMonth } from '../me/api';
import type { PayRule, Scoped } from '../pay/api';
import { useRuleSummary } from '../pay/ruleSummary';
import { workOut, type CalcExtras, type CalcKpi, type CalcRule } from './model';

export type EditTarget = { kind: 'kpi'; kpi: MyKpi } | { kind: 'rule'; rule: PayRule };

/**
 * «حقوق و محاسبه»: how one month's pay was worked out, in five numbered steps that add up to the
 * net (fixed pay, the KPI score, rewards, penalties, deductions), each with its rule in one plain
 * sentence and that month's numbers. The same block on «من» and on a staff member's page; HR gets
 * «تغییر» beside each KPI and rule (`onEdit`), «من» its objections (`kpiExtra`).
 */
export function PayCalculation({
  data,
  person,
  positionName,
  kpiExtra,
  onEdit,
}: {
  data: MyMonth & CalcExtras;
  /** The person's first name on HR's view; null on «من» (the page says «شما»). */
  person: string | null;
  positionName?: string | null | undefined;
  kpiExtra?: (kpi: MyKpi) => ReactNode;
  onEdit?: ((target: EditTarget) => void) | undefined;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const calc = workOut(data);
  const money = (amount: number) => f.number(amount);
  const signed = (amount: number) =>
    amount === 0 ? f.number(0) : `${amount > 0 ? '+' : '−'}${f.number(Math.abs(amount))}`;
  const pct = (value: number) => t('calc.percent', { n: f.number(Math.round(value * 10) / 10) });
  const summary = useRuleSummary(data.kpis);
  const scopeName = (item: Scoped) => {
    switch (item.scope) {
      case 'all':
        return t('calc.scope.all');
      case 'position':
        return positionName
          ? t('calc.scope.positionOf', { name: positionName })
          : t('calc.scope.position');
      case 'team':
        return t('calc.scope.team');
      case 'person':
        return person ? t('calc.scope.only', { name: person }) : t('calc.scope.onlyYou');
    }
  };
  const totals = calc.totals;
  const kpiOf = (id: number) => data.kpis.find((kpi) => kpi.id === id);

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      {totals ? (
        <Card className="flex flex-col gap-4 p-5 lg:p-7">
          <div className="flex flex-col gap-1">
            <span className="text-label text-text-2">
              {person ? t('calc.whereFromOf', { name: person }) : t('calc.whereFrom')}
            </span>
            <span className="text-small">{t('calc.whereHint')}</span>
          </div>
          <ol className="m-0 flex list-none flex-wrap items-stretch gap-2 p-0">
            <Term href="#calc-1" label={t('calc.fixed')} value={money(totals.base)} />
            <Op>+</Op>
            <Term href="#calc-3" label={t('calc.rewards')} value={money(totals.plus)} />
            <Op>−</Op>
            <Term href="#calc-4" label={t('calc.penalties')} value={money(totals.minus)} />
            <Op>−</Op>
            <Term
              href="#calc-5"
              label={t('calc.insuranceTax')}
              value={money(totals.insurance + totals.tax)}
            />
            {totals.after > 0 && (
              <>
                <Op>−</Op>
                <Term href="#calc-5" label={t('calc.afterTax')} value={money(totals.after)} />
              </>
            )}
            <Op>=</Op>
            <Term strong label={t('calc.net')} value={money(totals.net)} />
          </ol>
          {data.final && (
            <p className="m-0 flex items-start gap-2 rounded-2xl bg-canvas px-4 py-3 text-small">
              <Icon name="lock" className="mt-1 size-4 shrink-0 text-text-2" />
              <span>{t('calc.locked')}</span>
            </p>
          )}
        </Card>
      ) : (
        <p className="m-0 rounded-2xl bg-canvas px-4 py-3 text-small text-text-2">
          {t('calc.estimate')}
        </p>
      )}

      {totals ? (
        <Step n={1} title={t('calc.fixed')} rule={t('calc.fixedRule')}>
          {totals.official !== null && (
            <>
              <Row
                first
                label={t('calc.official')}
                how={t('calc.officialHow')}
                amount={money(totals.official)}
              />
              <Row
                label={t('calc.extra')}
                how={t('calc.extraHow')}
                amount={money(totals.base - totals.official)}
              />
            </>
          )}
          <Row
            first={totals.official === null}
            strong
            label={t('calc.fixedTotal')}
            amount={money(totals.base)}
          />
        </Step>
      ) : (
        data.compensation?.salary != null && (
          <Step n={1} title={t('calc.fixed')} rule={t('calc.fixedRule')}>
            <Row
              first
              strong
              label={t('calc.fixedTotal')}
              how={t('calc.fixedAgreed')}
              amount={money(data.compensation.salary)}
            />
          </Step>
        )
      )}

      {calc.kpis.length > 0 && (
        <Step n={2} title={t('calc.score')} rule={t('calc.scoreRule')}>
          <ul className="m-0 flex list-none flex-col p-0">
            {calc.kpis.map((kpi) => {
              const source = kpiOf(kpi.id);
              return (
                <KpiLine
                  key={kpi.id}
                  kpi={kpi}
                  pct={pct}
                  extra={
                    <>
                      {onEdit && source && (
                        <EditLink onClick={() => onEdit({ kind: 'kpi', kpi: source })} />
                      )}
                      {source && kpiExtra?.(source)}
                    </>
                  }
                />
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-canvas px-4 py-3">
            <span className="text-small text-text-2" dir="rtl">
              {calc.kpis
                .filter((kpi) => kpi.adds !== null)
                .map((kpi) => f.number(Math.round((kpi.adds ?? 0) * 10) / 10))
                .join(' + ')}
            </span>
            <span className="text-section font-bold text-primary-text">
              {calc.score === null ? t('calc.noScore') : t('calc.scoreIs', { n: pct(calc.score) })}
            </span>
          </div>
        </Step>
      )}

      <Step n={3} title={t('calc.rewards')} rule={t('calc.rewardsRule')}>
        {totals && totals.kpiBonus > 0 && (
          <Row
            first
            label={t('calc.kpiBonus')}
            how={
              data.kpi_bonus_percent && calc.score !== null
                ? t('calc.kpiBonusHow', {
                    percent: f.number(data.kpi_bonus_percent),
                    base: money(totals.base),
                    score: pct(calc.score),
                  })
                : t('calc.kpiBonusShort')
            }
            amount={signed(totals.kpiBonus)}
            tone="good"
          />
        )}
        {calc.rewards.map((row, index) => (
          <RuleRow
            key={row.key}
            row={row}
            first={index === 0 && !(totals && totals.kpiBonus > 0)}
            sentence={row.rule ? summary(row.rule) : null}
            scope={row.rule ? scopeName(row.rule) : null}
            signed={signed}
            onEdit={
              onEdit && row.rule
                ? () => onEdit({ kind: 'rule', rule: row.rule as PayRule })
                : undefined
            }
          />
        ))}
        {calc.handBefore
          .filter((line) => line.amount > 0)
          .map((line, index) => (
            <Row
              key={`hand-${String(index)}`}
              label={line.label}
              how={line.detail || t('calc.oneOff')}
              amount={signed(line.amount)}
              tone="good"
            />
          ))}
        {calc.rewards.length === 0 && !(totals && totals.kpiBonus > 0) && (
          <p className="m-0 text-small text-text-2">{t('calc.noRewards')}</p>
        )}
      </Step>

      <Step
        n={4}
        title={t('calc.penalties')}
        rule={
          data.penalty_cap_percent
            ? t('calc.penaltiesCap', { n: f.number(data.penalty_cap_percent) })
            : t('calc.penaltiesRule')
        }
      >
        {calc.penalties.map((row, index) => (
          <RuleRow
            key={row.key}
            row={row}
            first={index === 0}
            sentence={row.rule ? summary(row.rule) : null}
            scope={row.rule ? scopeName(row.rule) : null}
            signed={signed}
            onEdit={
              onEdit && row.rule
                ? () => onEdit({ kind: 'rule', rule: row.rule as PayRule })
                : undefined
            }
          />
        ))}
        {calc.handBefore
          .filter((line) => line.amount < 0)
          .map((line, index) => (
            <Row
              key={`hand-${String(index)}`}
              label={line.label}
              how={line.detail || t('calc.oneOff')}
              amount={signed(line.amount)}
              tone="bad"
            />
          ))}
        {calc.penalties.length === 0 && (
          <p className="m-0 text-small text-text-2">{t('calc.noPenalties')}</p>
        )}
      </Step>

      {totals && (
        <Step n={5} title={t('calc.deductions')} rule={t('calc.deductionsRule')}>
          <Row
            first
            strong
            label={t('calc.gross')}
            how={`${money(totals.base)} + ${money(totals.plus)} − ${money(totals.minus)}`}
            amount={money(totals.gross)}
          />
          <Row
            label={t('calc.insurance')}
            how={
              data.insurance_percent
                ? t('calc.insuranceHow', { n: f.number(data.insurance_percent) })
                : t('calc.insuranceShort')
            }
            amount={totals.insurance ? signed(-totals.insurance) : f.number(0)}
            tone={totals.insurance ? 'bad' : undefined}
          />
          <Row
            label={t('calc.tax')}
            how={t('calc.taxHow')}
            amount={totals.tax ? signed(-totals.tax) : f.number(0)}
            tone={totals.tax ? 'bad' : undefined}
          />
          {calc.handAfter.map((line, index) => (
            <Row
              key={`after-${String(index)}`}
              label={line.label}
              how={line.detail || t('calc.oneOff')}
              amount={signed(-Math.abs(line.amount))}
              tone="bad"
            />
          ))}
          {totals.after - calc.handAfter.reduce((s, l) => s + Math.abs(l.amount), 0) > 0 && (
            <Row
              label={t('calc.otherDeduction')}
              amount={signed(
                -(totals.after - calc.handAfter.reduce((s, l) => s + Math.abs(l.amount), 0)),
              )}
              tone="bad"
            />
          )}
          <div className="mt-2 flex items-center justify-between gap-3 rounded-2xl bg-primary px-5 py-4 text-on-primary">
            <span className="font-semibold">{t('calc.netPaid')}</span>
            <span className="text-title font-bold tabular-nums">
              {t('toman', { amount: money(totals.net) })}
            </span>
          </div>
        </Step>
      )}
    </div>
  );
}

function Term({
  label,
  value,
  href,
  strong = false,
}: {
  label: string;
  value: string;
  href?: string;
  strong?: boolean;
}) {
  const body = (
    <>
      <span className={`text-label ${strong ? 'text-on-primary/80' : 'text-text-2'}`}>{label}</span>
      <span className={`font-bold tabular-nums ${strong ? 'text-section' : 'text-body'}`}>
        {value}
      </span>
    </>
  );
  const box = `flex min-w-28 flex-1 flex-col gap-1 rounded-2xl px-4 py-3 ${
    strong ? 'bg-primary text-on-primary' : 'bg-canvas text-text'
  }`;
  return (
    <li className="flex min-w-28 flex-1">
      {href ? (
        <a href={href} className={`${box} hover:bg-tint`}>
          {body}
        </a>
      ) : (
        <div className={box}>{body}</div>
      )}
    </li>
  );
}

function Op({ children }: { children: ReactNode }) {
  return (
    <li aria-hidden="true" className="flex items-center text-section font-light text-text-3">
      {children}
    </li>
  );
}

function Step({
  n,
  title,
  rule,
  children,
}: {
  n: number;
  title: string;
  rule: string;
  children: ReactNode;
}) {
  const f = useFormat();
  return (
    <Card
      id={`calc-${String(n)}`}
      aria-labelledby={`calc-${String(n)}-title`}
      className="flex scroll-mt-24 flex-col gap-3 p-5 lg:px-7 lg:py-6"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-tint text-small font-bold text-primary-text">
          {f.number(n)}
        </span>
        <div className="flex flex-col gap-1">
          <h2 id={`calc-${String(n)}-title`} className="m-0 text-section font-bold">
            {title}
          </h2>
          <p className="m-0 text-small text-text-2">{rule}</p>
        </div>
      </div>
      <div className="flex flex-col">{children}</div>
    </Card>
  );
}

function Row({
  label,
  how,
  amount,
  first = false,
  strong = false,
  tone,
  extra,
}: {
  label: ReactNode;
  how?: ReactNode;
  amount: string;
  first?: boolean;
  strong?: boolean;
  tone?: 'good' | 'bad' | undefined;
  extra?: ReactNode;
}) {
  return (
    <div
      className={`grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 py-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.6fr)_auto] lg:items-baseline ${
        first ? '' : 'border-t border-hair'
      }`}
    >
      <span className={`flex flex-wrap items-center gap-2 ${strong ? 'font-bold' : 'font-medium'}`}>
        {label}
        {extra}
      </span>
      <span
        className={`text-end font-semibold tabular-nums lg:order-last ${
          tone === 'good' ? 'text-good' : tone === 'bad' ? 'text-danger' : ''
        } ${strong ? 'font-bold' : ''}`}
        dir="ltr"
      >
        {amount}
      </span>
      {how ? (
        <span className="col-span-2 text-small text-text-2 lg:col-span-1">{how}</span>
      ) : (
        <span className="hidden lg:block" />
      )}
    </div>
  );
}

function RuleRow({
  row,
  first,
  sentence,
  scope,
  signed,
  onEdit,
}: {
  row: CalcRule;
  first: boolean;
  sentence: string | null;
  scope: string | null;
  signed: (amount: number) => string;
  onEdit: (() => void) | undefined;
}) {
  const { t } = useTranslation('hr');
  const how = [sentence, row.detail && t('calc.thisMonth', { value: row.detail })]
    .filter(Boolean)
    .join(' · ');
  return (
    <Row
      first={first}
      label={row.name}
      extra={
        <>
          {scope && (
            <Chip tone="neutral" small>
              {scope}
            </Chip>
          )}
          {row.trial && (
            <Chip tone="warn" small>
              {t('pay.trial')}
            </Chip>
          )}
          {onEdit && <EditLink onClick={onEdit} />}
        </>
      }
      how={how || undefined}
      amount={row.amount === null ? '—' : signed(row.amount)}
      tone={
        row.amount === null || row.amount === 0 || row.trial
          ? undefined
          : row.amount > 0
            ? 'good'
            : 'bad'
      }
    />
  );
}

function KpiLine({
  kpi,
  pct,
  extra,
}: {
  kpi: CalcKpi;
  pct: (value: number) => string;
  extra: ReactNode;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const value = (n: number) => `${f.number(n)} ${kpi.unit}`.trim();
  const target =
    kpi.direction === 'lower'
      ? t('calc.targetAtMost', { n: value(kpi.target) })
      : t('calc.target', { n: value(kpi.target) });
  return (
    <li className="flex flex-col gap-2 border-t border-hair py-3 first:border-t-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{kpi.name}</span>
        {kpi.trial && (
          <Chip tone="warn" small>
            {t('pay.trial')}
          </Chip>
        )}
        {extra}
      </div>
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-small sm:grid-cols-5">
        <Cell label={t('calc.cell.target')} value={target} />
        <Cell label={t('calc.cell.zero')} value={value(kpi.worst ?? 0)} />
        <Cell
          label={t('calc.cell.value')}
          value={kpi.value === null ? t('calc.noValue') : value(kpi.value)}
          strong
        />
        <div className="flex flex-col gap-1">
          <dt className="text-label text-text-2">{t('calc.cell.part')}</dt>
          <dd className="m-0 flex flex-col gap-1">
            <span className="font-semibold">{kpi.part === null ? '—' : pct(kpi.part)}</span>
            {kpi.part !== null && (
              <ProgressBar
                value={Math.min(kpi.part, 100)}
                tone={kpi.part >= 100 ? 'good' : 'primary'}
              />
            )}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-label text-text-2">{t('calc.cell.adds')}</dt>
          <dd className="m-0 flex flex-col">
            <span className="font-bold">
              {kpi.adds === null ? '—' : f.number(Math.round(kpi.adds * 10) / 10)}
            </span>
            {kpi.part !== null && !kpi.trial && (
              <span className="text-caption text-text-2">
                {t('calc.addsHow', { part: pct(kpi.part), share: pct(kpi.share) })}
              </span>
            )}
          </dd>
        </div>
      </dl>
    </li>
  );
}

function Cell({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-label text-text-2">{label}</dt>
      <dd className={`m-0 ${strong ? 'font-bold' : ''}`}>{value}</dd>
    </div>
  );
}

function EditLink({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation('hr');
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-tap px-1 text-small font-semibold text-primary-text"
    >
      {t('calc.edit')}
    </button>
  );
}
