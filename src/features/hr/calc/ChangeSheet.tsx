import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { TextAreaField } from '@/components/ui/TextField';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { toast } from '@/lib/toast';
import { firstName } from '../format';
import { firstDayOf, payMonth, type RuleStep } from '../pay/api';
import { usePreviewed } from '../pay/components/add/usePreviewed';
import { useRuleSummary } from '../pay/ruleSummary';
import {
  previewQuery,
  useSaveChange,
  versionsQuery,
  type ChangePreview,
  type KpiRow,
  type RuleRow,
} from './changeApi';
import { monthKey, monthOfKey } from './model';

export type ChangeTarget =
  | { kind: 'kpi'; row: KpiRow & { reach?: number; share?: number } }
  | { kind: 'rule'; row: RuleRow & { reach?: number } };

/** The month the sheet's months list starts from, and how many people each group has. */
export interface ChangeContext {
  /** `YYYY-MM`: the first month a change can start from. */
  firstOpen?: string | undefined;
  /** Everyone working this month. */
  everyone?: number | undefined;
  positionName?: string | null | undefined;
}

/** Django refuses a start or end in a final month: 409 `month_closed` (an older Django: a 400 on
 *  `starts` or `ends`). Any other 400 is a field's own message (`firstFieldError`). */
const refusedMonth = (error: unknown) =>
  error instanceof ApiError &&
  ((error.status === 409 && (error.body as { code?: unknown } | null)?.code === 'month_closed') ||
    (error.status === 400 && ['starts', 'ends'].some((field) => field in fieldErrors(error))));

const firstFieldError = (error: unknown): string | undefined =>
  Object.values(fieldErrors(error))[0];

/**
 * «تغییر» beside a KPI or rule on a person's «حقوق و محاسبه» (canvas boards StaffRuleEdit and
 * StaffRuleEditKpi): from a person's page the change is for that person alone unless the manager
 * picks the rule's own group (each with its headcount); it starts this month or next and a rule may
 * end at the year's end; a final month is never offered (Django refuses it too, 409); a KPI's share
 * of the score is typed as a percent (Django turns it into a weight beside the person's other KPIs);
 * Django's preview shows what it does to the start month so far, and Save sends exactly the body
 * the preview shows. The versions list what each month was paid under.
 */
export function ChangeSheet({
  target,
  staff,
  kpis,
  context,
  onClose,
}: {
  target: ChangeTarget;
  staff: { id: number; name: string };
  kpis: readonly { id: number; name: string; unit?: string }[];
  context: ChangeContext;
  onClose: () => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const save = useSaveChange();
  const summary = useRuleSummary(kpis);
  const { row } = target;
  const first = firstName(staff.name);
  const own = row.scope === 'person' && row.staff?.id === staff.id;
  type Who = 'person' | 'group';
  const [who, setWho] = useState<Who>('person');

  // This month and next, never a final one: from the first open month when this one is final.
  const now = monthKey(payMonth(0));
  const firstOpen = context.firstOpen && context.firstOpen > now ? context.firstOpen : now;
  const opening = monthOfKey(firstOpen);
  const following = monthKey(
    opening.month === 12
      ? { year: opening.year + 1, month: 1 }
      : { year: opening.year, month: opening.month + 1 },
  );
  const [starts, setStarts] = useState(firstOpen);
  const yearEnd = monthKey({ year: monthOfKey(starts).year, month: 12 });
  const [until, setUntil] = useState<'always' | 'yearEnd'>(row.ends ? 'yearEnd' : 'always');
  const [reason, setReason] = useState(row.reason ?? '');

  // The numbers that change.
  const kpi = target.kind === 'kpi' ? target.row : null;
  /** Weight 0: measured for a rule only (phase 3's penalties), never in the score. */
  const measured = kpi?.weight === 0;
  const rule = target.kind === 'rule' ? target.row : null;
  const [goal, setGoal] = useState<number | null>(kpi?.target ?? null);
  const [zero, setZero] = useState<number | null>(kpi?.worst ?? 0);
  const [share, setShare] = useState<number | null>(
    kpi?.share !== undefined ? Math.round(kpi.share) : null,
  );
  const [amount, setAmount] = useState<number | null>(rule?.amount ?? null);
  const [above, setAbove] = useState<number | null>(rule?.above ?? 0);
  const [steps, setSteps] = useState<RuleStep[]>(rule?.steps ?? []);
  const calculator = rule?.basis === 'calculator';

  const versions = useQuery(versionsQuery(target.kind, row.id));
  const reach = row.scope === 'all' ? (context.everyone ?? row.reach) : row.reach;
  const groupName =
    row.scope === 'all'
      ? t('calc.scope.all')
      : row.scope === 'team'
        ? row.team
          ? t('calc.scope.teamOf', { name: row.team })
          : t('calc.scope.team')
        : context.positionName
          ? t('calc.scope.positionOf', { name: context.positionName })
          : t('calc.change.group');
  const groupLabel =
    reach === undefined
      ? groupName
      : t('calc.change.people', { group: groupName, n: f.number(reach) });

  const body = () => {
    // The row as Django saves it, less what only the person's month adds to it
    const {
      id: _id,
      line: _line,
      month_amount: _amount,
      reach: _reach,
      share: _share,
      value: _value,
      part: _part,
      ...base
    }: Record<string, unknown> = { ...row };
    base.staff = row.staff?.id ?? null;
    if (kpi) {
      Object.assign(base, { target: goal, worst: zero });
      // A measured-only KPI (weight 0) stays out of the score; the others send their share
      if (!measured) {
        Object.assign(base, { share, share_for: staff.id });
        delete base.weight;
      }
    }
    if (rule && !calculator) {
      if (rule.method === 'per_unit') Object.assign(base, { amount, above });
      else Object.assign(base, { steps });
    }
    Object.assign(base, {
      reason: reason.trim(),
      starts,
      ends: until === 'yearEnd' ? yearEnd : null,
    });
    if (who === 'person' && !own)
      Object.assign(base, {
        scope: 'person',
        staff: staff.id,
        position: null,
        team: null,
        replaces: row.id,
      });
    return base;
  };
  const change = {
    kind: target.kind,
    id: who === 'person' && !own ? null : row.id,
    body: body(),
  };
  // What was open first: anything typed since keeps a stray tap or Esc from closing it
  const [opened] = useState(() => JSON.stringify(change));
  const dirty = JSON.stringify(change) !== opened;

  const valid = kpi
    ? goal !== null && (measured || (share !== null && share > 0))
    : calculator || (rule?.method === 'per_unit' ? amount !== null : steps.length > 0);
  const { settled, preview, stale } = usePreviewed(
    change,
    () => valid,
    (value) => previewQuery(staff.id, value),
  );

  const submit = () =>
    save.mutate(settled, {
      onSuccess: () => {
        toast.success(t('calc.change.saved'));
        onClose();
      },
      onError: (error) =>
        toast.error(
          refusedMonth(error) ? t('calc.change.refused') : (firstFieldError(error) ?? t('error')),
        ),
    });

  const unit = rule?.amount_unit === 'percent' ? t('calc.change.percent') : t('calc.change.toman');
  // A penalty on a number reads in its own unit («روزهای بدون جریمه در ماه»); without one, the generic labels
  const kpiUnit =
    rule?.effect === 'penalty' ? kpis.find((row) => row.id === rule.kpi)?.unit : undefined;
  const startName = f.monthYear(firstDayOf(monthOfKey(starts)));
  const mid = goal !== null && zero !== null ? Math.round(((goal + zero) / 2) * 100) / 100 : null;

  return (
    <Dialog
      open
      onClose={onClose}
      guard={dirty}
      size="panel"
      closeLabel={t('close')}
      title={t('calc.change.title', { name: row.name })}
      subtitle={
        own
          ? t('calc.change.ownNow', { name: first })
          : t('calc.change.fromGroup', { group: groupLabel })
      }
      footer={
        <div className="flex gap-2">
          <Button
            className="flex-1"
            disabled={!valid || stale || preview.isError || save.isPending}
            onClick={submit}
          >
            {who === 'person'
              ? t('calc.change.saveFor', { name: first, month: startName })
              : reach === undefined
                ? t('calc.change.saveFrom', { month: startName })
                : t('calc.change.saveFromFor', { month: startName, n: f.number(reach) })}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {!own && (
          <ChoiceGroup<Who>
            legend={t('calc.change.who')}
            look="duo"
            value={who}
            onChange={setWho}
            options={[
              {
                value: 'person',
                label: t('calc.scope.only', { name: first }),
                hint: t('calc.change.pageDefault'),
              },
              {
                value: 'group',
                label: groupName,
                hint:
                  reach === undefined ? undefined : t('calc.change.count', { n: f.number(reach) }),
              },
            ]}
            hint={
              who === 'person'
                ? t('calc.change.personHint', { name: first })
                : t('calc.change.groupHint')
            }
          />
        )}

        <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
          <legend className="mb-2 text-label font-semibold text-text-2">
            {kpi ? t('calc.change.kpiNumbers') : t('calc.change.numbers')}
          </legend>
          {kpi && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <AmountField
                  label={t('calc.cell.target')}
                  value={goal}
                  onChange={setGoal}
                  decimals={2}
                />
                <AmountField
                  label={t('calc.cell.zero')}
                  value={zero}
                  onChange={setZero}
                  decimals={2}
                />
                {!measured && (
                  <AmountField
                    label={t('calc.change.share')}
                    value={share}
                    onChange={setShare}
                    max={100}
                  />
                )}
              </div>
              {goal !== null && zero !== null && mid !== null && (
                <p className="m-0 text-small text-text-2">
                  {t(plainKey(kpi.direction, goal, zero), {
                    goal: f.number(goal),
                    mid: f.number(mid),
                    zero: f.number(zero),
                    unit: kpi.unit,
                  })}
                </p>
              )}
              {measured && (
                <p className="m-0 text-small text-text-2">{t('calc.change.measured')}</p>
              )}
            </>
          )}
          {rule && calculator && (
            <p className="m-0 text-small text-text-2">{t('calc.change.calculator')}</p>
          )}
          {rule && !calculator && rule.method === 'per_unit' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <AmountField
                label={
                  kpiUnit ? t('calc.change.abovePenalty', { kpiUnit }) : t('calc.change.above')
                }
                value={above}
                onChange={setAbove}
                decimals={2}
              />
              <AmountField
                label={
                  kpiUnit
                    ? t('calc.change.eachPenalty', { kpiUnit, unit })
                    : t('calc.change.each', { unit })
                }
                value={amount}
                onChange={setAmount}
              />
            </div>
          )}
          {rule && !calculator && rule.method === 'steps' && (
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {steps.map((step, index) => (
                <li key={index} className="grid grid-cols-3 gap-2">
                  <AmountField
                    label={t('calc.change.from')}
                    value={step.from}
                    decimals={2}
                    onChange={(value) =>
                      setSteps(steps.map((s, i) => (i === index ? { ...s, from: value } : s)))
                    }
                  />
                  <AmountField
                    label={t('calc.change.to')}
                    value={step.to}
                    decimals={2}
                    onChange={(value) =>
                      setSteps(steps.map((s, i) => (i === index ? { ...s, to: value } : s)))
                    }
                  />
                  <AmountField
                    label={unit}
                    value={step.amount}
                    onChange={(value) =>
                      setSteps(
                        steps.map((s, i) => (i === index ? { ...s, amount: value ?? 0 } : s)),
                      )
                    }
                  />
                </li>
              ))}
            </ol>
          )}
          {rule && !calculator && (
            <p className="m-0 text-small text-text-2">
              {t('calc.change.plain', {
                text: summary({
                  ...rule,
                  amount: amount ?? 0,
                  above: above ?? 0,
                  steps,
                }),
              })}
            </p>
          )}
        </fieldset>

        <ChoiceGroup
          legend={t('calc.change.starts')}
          look="duo"
          value={starts}
          onChange={setStarts}
          options={[
            {
              value: firstOpen,
              label: f.monthYear(firstDayOf(opening)),
              hint: firstOpen === now ? t('calc.change.current') : t('calc.change.firstOpen'),
            },
            {
              value: following,
              label: f.monthYear(firstDayOf(monthOfKey(following))),
              hint: t('calc.change.next'),
            },
          ]}
        />
        <ChoiceGroup
          legend={t('calc.change.until')}
          look="duo"
          value={until}
          onChange={setUntil}
          options={[
            { value: 'always', label: t('calc.change.always') },
            {
              value: 'yearEnd',
              label: t('calc.change.yearEnd', {
                month: f.monthYear(firstDayOf(monthOfKey(yearEnd))),
              }),
              hint: t('calc.change.backToGroup'),
            },
          ]}
        />
        <p className="m-0 flex items-start gap-2 rounded-2xl bg-canvas px-4 py-3 text-small">
          <Icon name="lock" size={16} className="mt-1 shrink-0 text-text-2" />
          {t('calc.change.paidStay')}
        </p>

        <TextAreaField
          label={t('calc.change.reason', { name: first })}
          rows={2}
          maxLength={256}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />

        {valid && (
          <ImpactPreview
            kind={target.kind}
            name={first}
            month={startName}
            preview={preview.data}
            pending={preview.isPending || stale}
            error={preview.error}
          />
        )}

        <section aria-labelledby="change-versions" className="flex flex-col gap-2">
          <h3 id="change-versions" className="m-0 text-label font-semibold text-text-2">
            {t('calc.change.versions')}
          </h3>
          {versions.isPending ? (
            <SkeletonRows rows={2} />
          ) : (
            <ol className="m-0 flex list-none flex-col p-0">
              {[...(versions.data?.versions ?? [])].reverse().map((version) => (
                <li
                  key={version.id}
                  className="flex flex-col gap-0.5 border-t border-hair py-2.5 first:border-t-0"
                >
                  <span className="text-small font-semibold">
                    {version.starts && version.ends
                      ? t('calc.change.between', {
                          from: f.monthYear(firstDayOf(monthOfKey(version.starts))),
                          to: f.monthYear(firstDayOf(monthOfKey(version.ends))),
                        })
                      : version.starts
                        ? t('calc.change.since', {
                            from: f.monthYear(firstDayOf(monthOfKey(version.starts))),
                          })
                        : t('calc.change.fromStart')}
                  </span>
                  <span className="text-small text-text-2">
                    {target.kind === 'rule'
                      ? summary(version)
                      : t('calc.change.kpiVersion', {
                          target: f.number(version.target),
                          zero: f.number(version.worst ?? 0),
                          weight: f.number(version.weight),
                        })}
                  </span>
                  {version.reason && (
                    <span className="text-caption text-text-2">{version.reason}</span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </Dialog>
  );
}

/** «اثرش روی آذر مریم (تا امروز)»: Django's before and after on the start month so far. */
function ImpactPreview({
  kind,
  name,
  month,
  preview,
  pending,
  error,
}: {
  kind: 'kpi' | 'rule';
  name: string;
  month: string;
  preview: ChangePreview | undefined;
  pending: boolean;
  error: unknown;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const pct = (value: number | null) =>
    value === null ? '—' : t('calc.percent', { n: f.number(Math.round(value * 10) / 10) });
  const amount = (value: number | null) => (value === null ? '—' : f.number(Math.abs(value)));
  const one = preview?.count === 1 ? preview.people[0] : undefined;

  let body;
  if (error) {
    body = (
      <p className="m-0 text-small text-danger">
        {refusedMonth(error)
          ? t('calc.change.refused')
          : (firstFieldError(error) ?? t('calc.change.previewFailed'))}
      </p>
    );
  } else if (!preview) {
    body = <SkeletonRows rows={2} />;
  } else if (one) {
    const rows: [string, string][] =
      kind === 'rule'
        ? [
            [t('calc.change.impact.value'), one.value === null ? '—' : f.number(one.value)],
            [t('calc.change.impact.now'), amount(one.line_before)],
            [t('calc.change.impact.new'), amount(one.line_after)],
          ]
        : [
            [t('calc.change.impact.value'), one.value === null ? '—' : f.number(one.value)],
            [t('calc.change.impact.scoreNow'), pct(one.score_before)],
            [t('calc.change.impact.scoreNew'), pct(one.score_after)],
          ];
    body = (
      <dl className="m-0 flex flex-col">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex items-center justify-between gap-3 border-t border-hair py-2 first:border-t-0"
          >
            <dt className="text-small text-text-2">{label}</dt>
            <dd className="m-0 font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-3 border-t border-hair py-2">
          <dt className="text-small text-text-2">{t('calc.change.impact.money')}</dt>
          <dd className="m-0 font-bold tabular-nums">
            {signedDiff(one.money_after - one.money_before, f.number)}
          </dd>
        </div>
      </dl>
    );
  } else {
    body = (
      <p className="m-0 text-small">
        {t('calc.change.impact.group', {
          n: f.number(preview.count),
          diff: signedDiff(preview.money_after - preview.money_before, f.number),
        })}
      </p>
    );
  }

  return (
    <section
      aria-labelledby="change-impact"
      aria-busy={pending}
      className="flex flex-col gap-2 rounded-2xl bg-canvas px-4 py-3"
    >
      <h3 id="change-impact" className="m-0 text-label font-semibold text-text-2">
        {preview?.count === 1 || !preview
          ? t('calc.change.impact.title', { month, name })
          : t('calc.change.impact.titleGroup', { month })}
      </h3>
      {body}
      {preview && (
        <p className="m-0 text-caption text-text-2">
          {t('calc.change.impact.measured', { date: f.date(preview.measured_to) })}
        </p>
      )}
    </section>
  );
}

/** The KPI's sentence: a range from the zero point to the target, or all-or-nothing at the target. */
function plainKey(direction: 'higher' | 'lower', goal: number, zero: number) {
  if (direction === 'lower')
    return zero > goal ? 'calc.change.kpiPlainLower' : 'calc.change.kpiPlainLowerFlat';
  return zero < goal ? 'calc.change.kpiPlain' : 'calc.change.kpiPlainFlat';
}

function signedDiff(value: number, number: (n: number) => string) {
  return value === 0 ? number(0) : `${value > 0 ? '+' : '−'}${number(Math.abs(value))}`;
}
