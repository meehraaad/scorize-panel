import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/Progress';
import { useFormat } from '@/lib/i18n/useFormat';
import type { MyKpi, MyMonth } from '../me/api';
import { firstDayOf, type PayMonth, type PayRule, type Scope } from '../pay/api';
import { useRuleSummary } from '../pay/ruleSummary';
import {
  monthOfKey,
  workOut,
  type CalcChange,
  type CalcExtras,
  type CalcKpi,
  type CalcRule,
} from './model';
import { printSlip } from './print';
import { PrintSlip } from './PrintSlip';

export type EditTarget = { kind: 'kpi'; kpi: MyKpi } | { kind: 'rule'; rule: PayRule };

/** What «افزودن به …» adds: a one-off line, or a rule for this person only. */
export type AddKind = 'once' | 'rule';

/**
 * «حقوق و محاسبه»: how one month's pay was worked out, in five numbered steps that add up to the
 * net (fixed pay, the KPI score, rewards, penalties, deductions), each with its rule in one plain
 * sentence and that month's numbers; then the month's rules, the general rules and the months
 * before (canvas board StaffPay). The same block on «من» and on a staff member's page; HR gets
 * «تغییر» beside each KPI and rule (`onEdit`), «افزودن به …» (`onAdd`) and «تغییر حقوق»
 * (`onChangeSalary`); «من» its objections (`kpiExtra`). Every amount is Django's.
 */
export function PayCalculation({
  data,
  person,
  fullName,
  positionName,
  kpiExtra,
  onEdit,
  onMonth,
  onAdd,
  onChangeSalary,
  showState = true,
}: {
  data: MyMonth & CalcExtras;
  /** The person's first name on HR's view; null on «من» (the page says «شما»). */
  person: string | null;
  /** The name on the printed slip. */
  fullName: string;
  positionName?: string | null | undefined;
  kpiExtra?: (kpi: MyKpi) => ReactNode;
  onEdit?: ((target: EditTarget) => void) | undefined;
  /** «ماه‌ها»: open another month. */
  onMonth?: ((month: PayMonth) => void) | undefined;
  onAdd?: ((kind: AddKind) => void) | undefined;
  onChangeSalary?: (() => void) | undefined;
  /** The month's state chip (final, in review, draft); «من» shows its own beside the month. */
  showState?: boolean;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const calc = workOut(data);
  const money = (amount: number) => f.number(amount);
  const signed = (amount: number) =>
    amount === 0 ? f.number(0) : `${amount > 0 ? '+' : '−'}${f.number(Math.abs(amount))}`;
  const pct = (value: number) => t('calc.percent', { n: f.number(Math.round(value * 10) / 10) });
  const summary = useRuleSummary(data.kpis);
  const scopeName = (item: { scope?: Scope | undefined; team?: string | null | undefined }) => {
    switch (item.scope) {
      case 'all':
        return t('calc.scope.all');
      case 'position':
        return positionName
          ? t('calc.scope.positionOf', { name: positionName })
          : t('calc.scope.position');
      case 'team':
        return item.team ? t('calc.scope.teamOf', { name: item.team }) : t('calc.scope.team');
      case 'person':
        return person ? t('calc.scope.only', { name: person }) : t('calc.scope.onlyYou');
      default:
        return null;
    }
  };
  const totals = calc.totals;
  const kpiOf = (id: number) => data.kpis.find((kpi) => kpi.id === id);
  const monthName = f.monthYear(firstDayOf(data));
  const nextOpen = data.next_open ? monthOfKey(data.next_open) : null;
  const salary = totals?.base ?? data.compensation?.salary ?? null;

  const state = data.final
    ? data.final_at
      ? t('calc.state.final', { date: f.date(data.final_at) })
      : t('calc.state.finalNoDate')
    : data.closed
      ? t('calc.state.review')
      : t('calc.state.draft');

  const changeText = (row: CalcChange) => {
    const month = f.monthYear(firstDayOf(monthOfKey(row.starts)));
    return row.kind === 'rule'
      ? t('calc.changed.rule', {
          name: row.name,
          month,
          after: summary(row.after),
          before: summary(row.before),
        })
      : t('calc.changed.kpi', {
          name: row.name,
          month,
          target: f.number(row.after.target),
          zero: f.number(row.after.worst ?? 0),
          before: f.number(row.before.target),
        });
  };

  const taxHow = () => {
    const taxable = data.slip?.taxable;
    const brackets = data.tax_brackets;
    if (taxable === undefined || !brackets?.length) return t('calc.taxHow');
    const [free] = brackets;
    if (free && free.rate === 0 && free.upto !== null && taxable <= free.upto)
      return t('calc.taxFree', { taxable: money(taxable), cap: money(free.upto) });
    const steps: string[] = [];
    let below = 0;
    for (const row of brackets) {
      const top = row.upto === null ? taxable : Math.min(taxable, row.upto);
      if (top > below && row.rate > 0)
        steps.push(
          t('calc.taxStep', { from: money(below), to: money(top), rate: f.number(row.rate) }),
        );
      if (row.upto === null || taxable <= row.upto) break;
      below = row.upto;
    }
    return t('calc.taxOn', { taxable: money(taxable), steps: f.list(steps) });
  };

  const counted = calc.kpis.filter((kpi) => !kpi.trial);
  // «تغییرهای <ماه>»: how many KPIs and rules change, from the first month one does
  const changes = data.changes ?? [];
  const firstChange = changes.reduce<string | null>(
    (first, row) => (first === null || row.starts < first ? row.starts : first),
    null,
  );

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {showState && (
          <Chip tone={data.final ? 'good' : data.closed ? 'warn' : 'neutral'}>
            {data.final && <Icon name="lock" size={14} />}
            {state}
          </Chip>
        )}
        {firstChange && (
          <a
            href="#calc-changes"
            className="flex items-center gap-2 rounded-2xl bg-canvas px-3 py-1.5 text-small hover:bg-tint"
            aria-label={t('calc.changesTileLabel', {
              count: changes.length,
              n: f.number(changes.length),
              month: f.monthYear(firstDayOf(monthOfKey(firstChange))),
            })}
          >
            <span className="text-text-2">
              {t('calc.changesTile', { month: f.month(firstDayOf(monthOfKey(firstChange))) })}
            </span>
            <span className="font-bold tabular-nums">{f.number(changes.length)}</span>
          </a>
        )}
        {totals && (
          <Button variant="outline" className="ms-auto" onClick={printSlip}>
            <Icon name="download" size={16} />
            {t('calc.print.button')}
          </Button>
        )}
      </div>

      {totals ? (
        <Card className="flex flex-col gap-4 p-5 lg:p-7">
          <div className="flex flex-col gap-1">
            <span className="text-label text-text-2">
              {person
                ? t('calc.whereFromOf', { name: person, month: monthName })
                : t('calc.whereFrom', { month: monthName })}
            </span>
            <span className="text-small">{t('calc.whereHint')}</span>
          </div>
          <ol className="m-0 flex list-none flex-wrap items-stretch gap-2 p-0">
            <Term href="#calc-1" label={t('calc.fixed')} value={money(totals.base)} />
            <Op sign="+" />
            <Term href="#calc-3" label={t('calc.rewardsTile')} value={money(totals.plus)} />
            <Op sign="−" />
            <Term href="#calc-4" label={t('calc.penalties')} value={money(totals.minus)} />
            <Op sign="−" />
            <Term
              href="#calc-5"
              label={t('calc.insuranceTax')}
              value={money(totals.insurance + totals.tax)}
            />
            {totals.after > 0 && (
              <>
                <Op sign="−" />
                <Term href="#calc-5" label={t('calc.afterTax')} value={money(totals.after)} />
              </>
            )}
            <Op sign="=" />
            <Term strong label={t('calc.net')} value={money(totals.net)} />
          </ol>
          {(data.final || (data.changes?.length ?? 0) > 0) && (
            <p
              id="calc-changes"
              className="m-0 flex scroll-mt-24 items-start gap-2 rounded-2xl bg-canvas px-4 py-3 text-small"
            >
              <Icon name="lock" className="mt-1 size-4 shrink-0 text-text-2" />
              <span>
                {data.final && t('calc.locked')}
                {data.changes?.map((row) => (
                  <span key={`${row.kind}-${String(row.id)}`}> {changeText(row)}</span>
                ))}
              </span>
            </p>
          )}
        </Card>
      ) : (
        <div id="calc-changes" className="flex scroll-mt-24 flex-col gap-2">
          <p className="m-0 rounded-2xl bg-canvas px-4 py-3 text-small text-text-2">
            {t('calc.estimate')}
          </p>
          {data.changes?.map((row) => (
            <p
              key={`${row.kind}-${String(row.id)}`}
              className="m-0 rounded-2xl bg-canvas px-4 py-3 text-small text-text-2"
            >
              {changeText(row)}
            </p>
          ))}
        </div>
      )}

      <Step n={1} title={t('calc.fixed')} rule={t('calc.fixedRule')}>
        {totals && totals.official !== null && (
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
          first={!totals || totals.official === null}
          strong
          label={t('calc.fixedTotal')}
          extra={
            onChangeSalary && (
              <button
                type="button"
                onClick={onChangeSalary}
                className="min-h-tap px-1 text-small font-semibold text-primary-text print:hidden"
              >
                {t('calc.changeSalary')}
              </button>
            )
          }
          how={
            data.salary_since
              ? t('calc.fixedSince', { date: f.date(data.salary_since) })
              : totals
                ? undefined
                : t('calc.fixedAgreed')
          }
          amount={salary === null ? '—' : money(salary)}
        />
      </Step>

      <Step n={2} title={t('calc.score')} rule={t('calc.scoreRule')}>
        {calc.kpis.length === 0 ? (
          <p className="m-0 text-small text-text-2">
            {person ? t('calc.noKpis', { name: person }) : t('calc.noKpisYou')}
          </p>
        ) : (
          <>
            <ul className="m-0 flex list-none flex-col p-0">
              {calc.kpis.map((kpi) => {
                const source = kpiOf(kpi.id);
                const scope = source ? scopeName(source) : null;
                return (
                  <KpiLine
                    key={kpi.id}
                    kpi={kpi}
                    pct={pct}
                    extra={
                      <>
                        {scope && (
                          <Chip tone="neutral" small>
                            {scope}
                          </Chip>
                        )}
                        {onEdit && source && (
                          <EditLink
                            name={kpi.name}
                            onClick={() => onEdit({ kind: 'kpi', kpi: source })}
                          />
                        )}
                        {source && kpiExtra?.(source)}
                      </>
                    }
                  />
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-canvas px-4 py-3">
              <span className="text-small text-text-2">
                {calc.kpis
                  .filter((kpi) => kpi.adds !== null)
                  .map((kpi) => f.number(Math.round((kpi.adds ?? 0) * 10) / 10))
                  .join(' + ')}
              </span>
              <span className="text-section font-bold text-primary-text">
                {calc.score === null
                  ? t('calc.noScore')
                  : t('calc.scoreIs', { n: pct(calc.score) })}
              </span>
            </div>
          </>
        )}
      </Step>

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

      {totals ? (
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
            how={taxHow()}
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
      ) : (
        <Step n={5} title={t('calc.deductions')} rule={t('calc.deductionsRule')}>
          <p className="m-0 text-small text-text-2">{t('calc.deductionsLater')}</p>
        </Step>
      )}

      <MonthRules
        title={t('calc.rules.title', { name: person ?? t('calc.rules.you'), month: monthName })}
        hint={t('calc.rules.hint')}
      >
        {calc.kpis.length > 0 && (
          <RuleGroup title={t('calc.rules.kpis')}>
            {calc.kpis.map((kpi) => {
              const source = kpiOf(kpi.id);
              return (
                <RuleItem
                  key={`kpi-${String(kpi.id)}`}
                  name={kpi.name}
                  text={
                    source?.weight === 0
                      ? t('calc.rules.measured', {
                          target: f.number(kpi.target),
                        })
                      : t('calc.rules.kpi', {
                          target: f.number(kpi.target),
                          zero: f.number(kpi.worst ?? 0),
                          share: kpi.trial ? t('pay.trial') : pct(kpi.share),
                        })
                  }
                  scope={source ? scopeName(source) : null}
                  onEdit={onEdit && source ? () => onEdit({ kind: 'kpi', kpi: source }) : undefined}
                />
              );
            })}
          </RuleGroup>
        )}
        {(data.rules?.length ?? 0) > 0 && (
          <RuleGroup title={t('calc.rules.money')}>
            {data.rules?.map((rule) => (
              <RuleItem
                key={`rule-${String(rule.id)}`}
                name={rule.name}
                text={summary(rule)}
                scope={scopeName(rule)}
                onEdit={onEdit ? () => onEdit({ kind: 'rule', rule }) : undefined}
              />
            ))}
          </RuleGroup>
        )}
        <RuleGroup title={t('calc.rules.general')}>
          {data.penalty_cap_percent != null && (
            <RuleItem
              name={t('calc.general.cap')}
              text={t('calc.general.capText', { n: f.number(data.penalty_cap_percent) })}
            />
          )}
          {data.insurance_percent != null && (
            <RuleItem
              name={t('calc.insurance')}
              text={t('calc.general.insuranceText', { n: f.number(data.insurance_percent) })}
            />
          )}
          <RuleItem name={t('calc.tax')} text={t('calc.general.taxText')} />
          {counted.length !== calc.kpis.length && (
            <RuleItem name={t('pay.trial')} text={t('calc.general.trialText')} />
          )}
          {data.objection_days != null && (
            <RuleItem
              name={t('calc.general.objection')}
              text={t('calc.general.objectionText', { n: f.number(data.objection_days) })}
            />
          )}
        </RuleGroup>
      </MonthRules>

      {(data.months?.length ?? 0) > 0 && (
        <Card className="flex flex-col gap-2 p-5 lg:px-7 lg:py-6 print:hidden">
          <h2 className="m-0 text-section font-bold">{t('calc.months.title')}</h2>
          <ul className="m-0 flex list-none flex-col p-0">
            {data.months?.map((row) => {
              const current = row.year === data.year && row.month === data.month;
              const text = [
                row.score === null ? null : t('calc.months.score', { n: pct(row.score) }),
                row.net === null ? null : t('calc.months.net', { amount: money(row.net) }),
              ]
                .filter(Boolean)
                .join(' · ');
              const label = (
                <>
                  <span className={current ? 'font-bold' : 'font-medium'}>
                    {f.monthYear(firstDayOf(row))}
                  </span>
                  <span className="text-small text-text-2">{text}</span>
                </>
              );
              return (
                <li
                  key={`${String(row.year)}-${String(row.month)}`}
                  className="border-t border-hair first:border-t-0"
                >
                  {onMonth && !current ? (
                    <button
                      type="button"
                      onClick={() => onMonth(row)}
                      className="flex min-h-tap w-full flex-wrap items-center justify-between gap-2 py-2 text-start hover:text-primary-text"
                    >
                      {label}
                    </button>
                  ) : (
                    <div
                      aria-current={current ? 'true' : undefined}
                      className="flex min-h-tap flex-wrap items-center justify-between gap-2 py-2"
                    >
                      {label}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {onAdd && nextOpen && (
        <Card className="flex flex-col gap-3 p-5 lg:px-7 lg:py-6 print:hidden">
          <h2 className="m-0 text-section font-bold">
            {t('calc.add.title', { month: f.monthYear(firstDayOf(nextOpen)) })}
          </h2>
          <p className="m-0 text-small text-text-2">
            {data.final
              ? t('calc.add.locked', {
                  month: monthName,
                  next: f.monthYear(firstDayOf(nextOpen)),
                })
              : t('calc.add.open')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => onAdd('once')}>
              {t('calc.add.once')}
            </Button>
            <Button variant="outline" onClick={() => onAdd('rule')}>
              {person ? t('calc.add.rule', { name: person }) : t('calc.add.ruleShort')}
            </Button>
          </div>
        </Card>
      )}

      <PrintSlip data={data} calc={calc} name={fullName} />
    </div>
  );
}

function MonthRules({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-4 p-5 lg:px-7 lg:py-6 print:hidden">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-section font-bold">{title}</h2>
        <p className="m-0 text-small text-text-2">{hint}</p>
      </div>
      {children}
    </Card>
  );
}

function RuleGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col">
      <h3 className="m-0 mb-1 text-label font-semibold text-text-2">{title}</h3>
      <ul className="m-0 flex list-none flex-col p-0">{children}</ul>
    </section>
  );
}

function RuleItem({
  name,
  text,
  scope,
  onEdit,
}: {
  name: string;
  text: string;
  scope?: string | null;
  onEdit?: (() => void) | undefined;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-hair py-2.5 first:border-t-0">
      <span className="font-semibold">{name}</span>
      {/* Under the name on a phone; beside it on a wide screen */}
      <span className="order-last basis-full text-small text-text-2 lg:order-none lg:min-w-0 lg:flex-1 lg:basis-0">
        {text}
      </span>
      {scope && (
        <Chip tone="neutral" small>
          {scope}
        </Chip>
      )}
      {onEdit && <EditLink name={name} onClick={onEdit} />}
    </li>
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

const OP_WORD = { '+': 'plus', '−': 'minus', '=': 'equals' } as const;

/** An operator between the tiles: a sign on screen, a word for screen readers. */
function Op({ sign }: { sign: keyof typeof OP_WORD }) {
  const { t } = useTranslation('hr');
  return (
    <li className="flex items-center text-section font-light text-text-3">
      <span aria-hidden="true">{sign}</span>
      <span className="sr-only">{t(`calc.op.${OP_WORD[sign]}`)}</span>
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
          {onEdit && <EditLink name={row.name} onClick={onEdit} />}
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

function EditLink({ onClick, name }: { onClick: () => void; name: string }) {
  const { t } = useTranslation('hr');
  return (
    <button
      type="button"
      aria-label={t('calc.editOf', { name })}
      onClick={onClick}
      className="min-h-tap px-1 text-small font-semibold text-primary-text"
    >
      {t('calc.edit')}
    </button>
  );
}
