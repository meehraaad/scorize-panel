import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Chip } from '@/components/ui/Chip';
import { DatePicker } from '@/components/ui/DatePicker';
import { QuerySection } from '@/components/ui/QuerySection';
import { TextField } from '@/components/ui/TextField';
import { toValue } from '@/lib/calendar';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import type { EditRef } from '../../calc/EditRule';
import { firstName, todayValue } from '../../format';
import { planPath } from '../../paths';
import {
  catalogQuery,
  firstDayOf,
  payMonth,
  personPayQuery,
  type PayMonth,
  type PersonPay,
  type Scoped,
} from '../api';
import { useSaveSalary } from '../mutations';
import { useScopeName } from '../scope';

type Rule = PersonPay['rules'][number];
type Goal = PersonPay['kpis'][number];
type OnEdit = (target: EditRef) => void;

const EditRule = lazy(() =>
  import('../../calc/EditRule').then((module) => ({ default: module.EditRule })),
);

/**
 * One person's pay at a glance (the staff list's side panel, «همه‌چیز در یک نگاه»): the fixed salary
 * in its two parts (official, on the contract and insurance list, and the rest on top), every KPI with
 * its target and share of the score, every reward and fine in one sentence with what it gave in the
 * month, each labelled with where it comes from (everyone, the position, the team or only this
 * person). «تغییر» opens the change panel, which asks whether it is for this person alone or the
 * whole group; «فقط برای …» adds an exception for this person alone. Past months never change: a
 * rule edited after a month was paid starts a new row.
 */
export default function PersonGlance({ staff, month }: { staff: number; month: PayMonth }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const query = useQuery(personPayQuery(staff, month));
  const [editing, setEditing] = useState<EditRef | null>(null);
  if (!query.data)
    return (
      <QuerySection pending={!query.isError} error={query.error} retry={() => void query.refetch()}>
        {null}
      </QuerySection>
    );
  const data = query.data;
  const onEdit: OnEdit = setEditing;
  const first = firstName(data.staff.name);
  const rewards = data.rules.filter((rule) => rule.effect === 'reward');
  const penalties = data.rules.filter((rule) => rule.effect === 'penalty');
  const score =
    data.score === null
      ? t('pay.glance.noScore')
      : t('pay.glance.score', {
          n: f.number(Math.round(data.score * 10) / 10),
          month: f.month(firstDayOf(month)),
        });
  const mine = `${planPath(`person:${String(data.staff.id)}`)}?name=${encodeURIComponent(data.staff.name)}`;
  return (
    <div className="flex flex-col gap-6">
      <p className="m-0 text-[14px] leading-7 text-text-2">
        {t('pay.glance.hint', { name: first })}
      </p>
      <Salary data={data} />
      <Section title={t('pay.glance.goals')} end={score}>
        {data.kpis.length === 0 ? (
          <p className="m-0 text-[14px] text-text-2">{t('pay.glance.noGoals')}</p>
        ) : (
          data.kpis.map((goal) => <GoalRow key={goal.id} goal={goal} onEdit={onEdit} />)
        )}
      </Section>
      <Section title={t('pay.glance.rewards')}>
        {data.kpi_bonus && <SettingsBonus data={data} />}
        {rewards.length === 0 && !data.kpi_bonus ? (
          <p className="m-0 text-[14px] text-text-2">{t('pay.glance.noRewards')}</p>
        ) : (
          rewards.map((rule) => (
            <RuleRow key={rule.id} rule={rule} goals={data.kpis} onEdit={onEdit} />
          ))
        )}
      </Section>
      <Section title={t('pay.glance.penalties')}>
        {penalties.length === 0 ? (
          <p className="m-0 text-[14px] text-text-2">{t('pay.glance.noPenalties')}</p>
        ) : (
          penalties.map((rule) => (
            <RuleRow key={rule.id} rule={rule} goals={data.kpis} onEdit={onEdit} />
          ))
        )}
        {data.penalty_cap_percent !== null && penalties.length > 0 && (
          <p className="m-0 text-[13px] text-text-2">
            {t('pay.glance.cap', { n: data.penalty_cap_percent })}
          </p>
        )}
      </Section>
      <p className="m-0 rounded-2xl bg-canvas px-4 py-3 text-[13px] leading-6 text-text-2">
        {t('pay.glance.groupNote', { name: first })}
      </p>
      <Link
        to={mine}
        className="flex min-h-11 items-center justify-center rounded-2xl border border-dashed border-hair font-semibold text-primary-text"
      >
        {t('pay.glance.onlyFor', { name: first })}
      </Link>
      {editing && (
        <Suspense fallback={null}>
          <EditRule
            target={editing}
            staff={data.staff}
            month={month}
            kpis={data.kpis}
            onClose={() => setEditing(null)}
          />
        </Suspense>
      )}
    </div>
  );
}

function Section({
  title,
  end,
  children,
}: {
  title: string;
  end?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h3 className="m-0 flex-1 text-[15px] font-bold">{title}</h3>
        {end && <span className="text-[13px] text-text-2">{end}</span>}
      </div>
      {children}
    </section>
  );
}

/** Where a KPI or rule comes from: a group (opens its rules) or this person alone. */
function Source({ item }: { item: Scoped }) {
  const { t } = useTranslation('hr');
  const scopeName = useScopeName();
  const label =
    item.scope === 'person' ? t('pay.glance.only', { name: scopeName(item) }) : scopeName(item);
  return (
    <Chip tone={item.scope === 'person' ? 'info' : 'neutral'} small>
      {label}
    </Chip>
  );
}

/** «تغییر»: the change panel (for this person alone or the whole group, asked there). */
function ChangeButton({ target, name, onEdit }: { target: EditRef; name: string; onEdit: OnEdit }) {
  const { t } = useTranslation('hr');
  return (
    <button
      type="button"
      aria-label={t('pay.glance.change', { name })}
      className="min-h-11 rounded-lg px-2 text-[14px] font-semibold text-primary-text hover:bg-tint"
      onClick={() => onEdit(target)}
    >
      {t('pay.glance.changeShort')}
    </button>
  );
}

function Salary({ data }: { data: PersonPay }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const [editing, setEditing] = useState(false);
  const { total, official, next } = data.salary;
  const officialPart = official ?? total;
  return (
    <Section title={t('pay.glance.salary')}>
      {editing ? (
        <SalaryForm data={data} onDone={() => setEditing(false)} />
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col rounded-2xl border border-hair p-0">
            <li className="flex items-center gap-3 border-b border-hair px-4 py-3">
              <span className="flex flex-1 flex-col">
                <span>{t('pay.glance.official')}</span>
                <span className="text-[13px] text-text-2">{t('pay.glance.officialHint')}</span>
              </span>
              <b>{f.number(officialPart)}</b>
            </li>
            <li className="flex items-center gap-3 border-b border-hair px-4 py-3">
              <span className="flex flex-1 flex-col">
                <span>{t('pay.glance.extra')}</span>
                <span className="text-[13px] text-text-2">{t('pay.glance.extraHint')}</span>
              </span>
              <b>{f.number(total - officialPart)}</b>
            </li>
            <li className="flex items-center gap-3 bg-canvas px-4 py-3">
              <span className="flex-1 font-bold">{t('pay.glance.total')}</span>
              <b className="text-lead">{t('toman', { amount: f.number(total) })}</b>
            </li>
          </ul>
          {next && (
            <p className="m-0 text-[14px] text-good">
              {t('pay.glance.next', {
                day: f.dateShort(new Date(`${next.effective}T00:00:00`)),
                official: f.number(next.official ?? next.amount),
                extra: f.number(next.amount - (next.official ?? next.amount)),
              })}
            </p>
          )}
          {!data.salary.has_insurance && (
            <p className="m-0 text-[13px] text-text-2">{t('pay.glance.notInsured')}</p>
          )}
          <Button variant="outline" className="self-start" onClick={() => setEditing(true)}>
            {t('pay.glance.changeSalary')}
          </Button>
        </>
      )}
    </Section>
  );
}

function SalaryForm({ data, onDone }: { data: PersonPay; onDone: () => void }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const save = useSaveSalary(data.staff.id);
  const { total, official } = data.salary;
  const [officialPart, setOfficial] = useState<number | null>(official ?? total);
  const [extra, setExtra] = useState<number | null>(total - (official ?? total));
  // From: the first of next month (a raise usually starts there), this month's first, or a day.
  const presets = {
    next: toValue(firstDayOf(payMonth(1)), false),
    this: toValue(firstDayOf(payMonth(0)), false),
  };
  const [when, setWhen] = useState<'next' | 'this' | 'other'>('next');
  const [other, setOther] = useState(todayValue());
  const effective = when === 'other' ? other : presets[when];
  const [note, setNote] = useState('');
  const sum = (officialPart ?? 0) + (extra ?? 0);
  const difference = sum - total;
  const submit = () => {
    if (officialPart === null || sum <= 0) return;
    save.mutate(
      { amount: sum, official: officialPart, effective, note: note.trim() },
      {
        onSuccess: () => {
          toast.success(t('salaryDialog.saved'));
          onDone();
        },
        onError: () => toast.error(t('error')),
      },
    );
  };
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-canvas p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <AmountField
          label={t('pay.glance.official')}
          hint={t('pay.glance.officialHint')}
          value={officialPart}
          onChange={setOfficial}
        />
        <AmountField
          label={t('pay.glance.extra')}
          hint={t('pay.glance.extraHint')}
          value={extra}
          onChange={setExtra}
        />
      </div>
      <p className="m-0 text-[14px]">
        {t('pay.glance.sum', { amount: f.number(sum) })}
        {difference !== 0 && total > 0 && (
          <span className={`ms-2 ${difference > 0 ? 'text-good' : 'text-danger'}`} dir="ltr">
            {`${difference > 0 ? '+' : '−'}${f.number(Math.abs(difference))} (${f.number(
              Math.round((Math.abs(difference) / total) * 100),
            )}%)`}
          </span>
        )}
      </p>
      <ChoiceGroup
        legend={t('salaryDialog.effective')}
        look="pills"
        options={[
          {
            value: 'next',
            label: t('pay.glance.from.next', { month: f.month(firstDayOf(payMonth(1))) }),
          },
          {
            value: 'this',
            label: t('pay.glance.from.this', { month: f.month(firstDayOf(payMonth(0))) }),
          },
          { value: 'other', label: t('pay.glance.from.other') },
        ]}
        value={when}
        onChange={setWhen}
      />
      {when === 'other' && (
        <DatePicker
          label={t('pay.glance.from.day')}
          hint={t('salaryDialog.effectiveHint')}
          value={other}
          onChange={(day) => day && setOther(day)}
        />
      )}
      <TextField
        label={t('salaryDialog.note')}
        value={note}
        maxLength={256}
        onChange={(event) => setNote(event.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button disabled={officialPart === null || sum <= 0 || save.isPending} onClick={submit}>
          {t('salaryDialog.save')}
        </Button>
        <Button variant="quiet" onClick={onDone}>
          {t('cancel')}
        </Button>
      </div>
    </div>
  );
}

function GoalRow({ goal, onEdit }: { goal: Goal; onEdit: OnEdit }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const options = { target: f.number(goal.target), unit: goal.unit };
  const target =
    goal.direction === 'lower'
      ? t('pay.kpis.targetAtMost', options)
      : t('pay.kpis.targetIs', options);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-hair px-4 py-2.5">
      <span className="flex min-w-0 flex-[1_1_200px] flex-col text-[14px]">
        <span>
          <b>{goal.name}</b>
          {' · '}
          {target}
          {' · '}
          {goal.trial ? t('pay.trial') : t('pay.glance.share', { n: f.number(goal.share) })}
        </span>
        <span className="text-[13px] text-text-2">
          {goal.value === null
            ? t('pay.glance.noValue')
            : t('pay.glance.value', {
                value: `${f.number(goal.value)} ${goal.unit}`.trim(),
                part: goal.part === null ? '—' : f.number(goal.part),
              })}
        </span>
      </span>
      <Source item={goal} />
      <ChangeButton target={{ kind: 'kpi', kpi: goal }} name={goal.name} onEdit={onEdit} />
    </div>
  );
}

function SettingsBonus({ data }: { data: PersonPay }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const bonus = data.kpi_bonus;
  if (!bonus) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-good-tint px-4 py-2.5">
      <span className="flex min-w-0 flex-[1_1_200px] flex-col text-[14px]">
        <b>{t('pay.glance.settingsBonus')}</b>
        <span className="text-text-2">
          {t('pay.glance.settingsBonusText', { n: f.number(bonus.percent) })}
        </span>
      </span>
      <Amount value={bonus.amount} />
      <Chip tone="neutral" small>
        {t('pay.glance.fromSettings')}
      </Chip>
    </div>
  );
}

function Amount({ value }: { value: number | null }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  return (
    <span className="flex flex-col items-end text-[12px] text-text-2">
      {t('pay.glance.thisMonth')}
      <b className={`text-[14px] ${value && value < 0 ? 'text-danger' : 'text-good'}`} dir="ltr">
        {value === null
          ? '—'
          : value === 0
            ? f.number(0)
            : `${value > 0 ? '+' : '−'}${f.number(Math.abs(value))}`}
      </b>
    </span>
  );
}

function RuleRow({ rule, goals, onEdit }: { rule: Rule; goals: Goal[]; onEdit: OnEdit }) {
  const text = useRuleText()(rule, goals);
  const { t } = useTranslation('hr');
  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-4 py-2.5 ${
        rule.effect === 'penalty' ? 'bg-danger-tint' : 'bg-good-tint'
      }`}
    >
      <span className="flex min-w-0 flex-[1_1_200px] flex-col text-[14px]">
        <b>
          {rule.name}
          {rule.trial && (
            <span className="ms-2">
              <Chip tone="warn" small>
                {t('pay.trial')}
              </Chip>
            </span>
          )}
        </b>
        <span className="text-text-2">{text}</span>
      </span>
      <Amount value={rule.month_amount} />
      <Source item={rule} />
      <ChangeButton target={{ kind: 'rule', rule }} name={rule.name} onEdit={onEdit} />
    </div>
  );
}

/** A rule in one sentence: what it reads and what it pays or takes. */
function useRuleText() {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const catalog = useQuery(catalogQuery);
  return (rule: Rule, goals: Goal[]) => {
    const money = (amount: number) =>
      rule.amount_unit === 'percent'
        ? t('pay.glance.percentOfBase', { n: f.number(amount) })
        : t('toman', { amount: f.number(amount) });
    const goal = goals.find((row) => row.id === rule.kpi);
    const what =
      rule.basis === 'score' ? t('pay.glance.theScore') : goal ? `«${goal.name}»` : rule.name;
    let text: string;
    if (rule.basis === 'calculator') {
      text =
        catalog.data?.calculators.find((row) => row.key === rule.calculator)?.label ?? rule.name;
    } else if (
      rule.method === 'per_unit' &&
      rule.basis === 'score' &&
      rule.amount_unit === 'percent'
    ) {
      text = t('pay.glance.scoreReward', { n: f.number(Math.round(rule.amount * 1000) / 10) });
    } else if (rule.method === 'per_unit') {
      text = t('pay.glance.perUnit', {
        unit: goal?.unit || t('pay.glance.unit'),
        what,
        above: f.number(rule.above),
        amount: money(rule.amount),
      });
    } else {
      text = t('pay.glance.steps', {
        what,
        steps: rule.steps
          .map((step) =>
            t('pay.glance.step', {
              from: step.from === null ? '…' : f.number(step.from),
              to: step.to === null ? '…' : f.number(step.to),
              amount: money(step.amount),
            }),
          )
          .join('، '),
      });
    }
    const parts = [text];
    if (rule.minimum != null && rule.basis !== 'calculator')
      parts.push(t('pay.glance.minimum', { n: f.number(rule.minimum) }));
    if (rule.pooled) parts.push(t('pay.glance.pooled'));
    return parts.join('؛ ');
  };
}
