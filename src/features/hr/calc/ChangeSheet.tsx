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
import { toast } from '@/lib/toast';
import { firstDayOf, payMonth, type PayMonth, type RuleStep } from '../pay/api';
import { useRuleSummary } from '../pay/ruleSummary';
import { useSaveChange, versionsQuery, type KpiRow, type RuleRow } from './changeApi';

export type ChangeTarget = { kind: 'kpi'; row: KpiRow } | { kind: 'rule'; row: RuleRow };

const monthKey = ({ year, month }: PayMonth) => `${String(year)}-${String(month).padStart(2, '0')}`;
const monthOf = (key: string): PayMonth => {
  const [year = '0', month = '1'] = key.split('-');
  return { year: Number(year), month: Number(month) };
};

/**
 * «تغییر» beside a KPI or rule on a person's «حقوق و محاسبه» (canvas board StaffRuleEdit): from a
 * person's page the change is for that person alone unless the manager picks the group; it starts
 * this month or next and may end at the year's end; paid months are never offered (Django refuses
 * them too), and the rule's versions show what each month was paid under.
 */
export function ChangeSheet({
  target,
  staff,
  kpis,
  onClose,
}: {
  target: ChangeTarget;
  staff: { id: number; name: string };
  kpis: readonly { id: number; name: string }[];
  onClose: () => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const save = useSaveChange();
  const summary = useRuleSummary(kpis);
  const { row } = target;
  const first = staff.name.split(' ')[0] ?? staff.name;
  const own = row.scope === 'person' && row.staff?.id === staff.id;
  type Who = 'person' | 'group';
  const [who, setWho] = useState<Who>('person');

  const now = payMonth(0);
  const next = payMonth(1);
  const [starts, setStarts] = useState(monthKey(now));
  const yearEnd = monthKey({ year: monthOf(starts).year, month: 12 });
  const [until, setUntil] = useState<'always' | 'yearEnd'>(row.ends ? 'yearEnd' : 'always');
  const [reason, setReason] = useState(row.reason ?? '');

  // The numbers that change.
  const kpi = target.kind === 'kpi' ? target.row : null;
  const rule = target.kind === 'rule' ? target.row : null;
  const [goal, setGoal] = useState<number | null>(kpi?.target ?? null);
  const [zero, setZero] = useState<number | null>(kpi?.worst ?? 0);
  const [weight, setWeight] = useState<number | null>(kpi?.weight ?? null);
  const [amount, setAmount] = useState<number | null>(rule?.amount ?? null);
  const [above, setAbove] = useState<number | null>(rule?.above ?? 0);
  const [steps, setSteps] = useState<RuleStep[]>(rule?.steps ?? []);
  const calculator = rule?.basis === 'calculator';

  const versions = useQuery(versionsQuery(target.kind, row.id));
  const groupName =
    row.scope === 'all'
      ? t('calc.scope.all')
      : row.scope === 'team'
        ? t('calc.scope.team')
        : t('calc.change.group');

  const body = () => {
    const base: Record<string, unknown> = { ...row };
    delete base.id;
    delete base.line;
    delete base.month_amount;
    base.staff = row.staff?.id ?? null;
    if (kpi) Object.assign(base, { target: goal, worst: zero, weight });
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

  const submit = () =>
    save.mutate(
      { kind: target.kind, id: who === 'person' && !own ? null : row.id, body: body() },
      {
        onSuccess: () => {
          toast.success(t('calc.change.saved'));
          onClose();
        },
        onError: (error) =>
          toast.error(
            error instanceof ApiError && error.status === 400
              ? t('calc.change.refused')
              : t('error'),
          ),
      },
    );

  const valid = kpi
    ? goal !== null && weight !== null && weight > 0
    : calculator || (rule?.method === 'per_unit' ? amount !== null : steps.length > 0);
  const unit = rule?.amount_unit === 'percent' ? t('calc.change.percent') : t('calc.change.toman');

  return (
    <Dialog
      open
      onClose={onClose}
      size="panel"
      closeLabel={t('close')}
      title={t('calc.change.title', { name: row.name })}
      subtitle={
        own
          ? t('calc.change.ownNow', { name: first })
          : t('calc.change.fromGroup', { group: groupName })
      }
      footer={
        <div className="flex gap-2">
          <Button className="flex-1" disabled={!valid || save.isPending} onClick={submit}>
            {who === 'person'
              ? t('calc.change.saveFor', {
                  name: first,
                  month: f.monthYear(firstDayOf(monthOf(starts))),
                })
              : t('calc.change.saveFrom', { month: f.monthYear(firstDayOf(monthOf(starts))) })}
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
            look="segmented"
            value={who}
            onChange={setWho}
            options={[
              { value: 'person', label: t('calc.scope.only', { name: first }) },
              { value: 'group', label: groupName },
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
            {t('calc.change.numbers')}
          </legend>
          {kpi && (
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
              <AmountField label={t('calc.change.weight')} value={weight} onChange={setWeight} />
            </div>
          )}
          {rule && calculator && (
            <p className="m-0 text-small text-text-2">{t('calc.change.calculator')}</p>
          )}
          {rule && !calculator && rule.method === 'per_unit' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <AmountField
                label={t('calc.change.above')}
                value={above}
                onChange={setAbove}
                decimals={2}
              />
              <AmountField
                label={t('calc.change.each', { unit })}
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
          look="segmented"
          value={starts}
          onChange={setStarts}
          options={[
            { value: monthKey(now), label: f.monthYear(firstDayOf(now)) },
            { value: monthKey(next), label: f.monthYear(firstDayOf(next)) },
          ]}
        />
        <ChoiceGroup
          legend={t('calc.change.until')}
          look="segmented"
          value={until}
          onChange={setUntil}
          options={[
            { value: 'always', label: t('calc.change.always') },
            {
              value: 'yearEnd',
              label: t('calc.change.yearEnd', {
                month: f.monthYear(firstDayOf(monthOf(yearEnd))),
              }),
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
                          from: f.monthYear(firstDayOf(monthOf(version.starts))),
                          to: f.monthYear(firstDayOf(monthOf(version.ends))),
                        })
                      : version.starts
                        ? t('calc.change.since', {
                            from: f.monthYear(firstDayOf(monthOf(version.starts))),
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
