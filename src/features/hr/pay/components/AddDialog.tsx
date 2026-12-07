import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, SelectField, TogglePill } from '@/components/ui/Choices';
import { DatePicker } from '@/components/ui/DatePicker';
import { Dialog } from '@/components/ui/Dialog';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { hasPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { HR_PERMISSION, staffQuery, type Team } from '../../api';
import { todayValue } from '../../format';
import { planPath } from '../../paths';
import {
  bulkLinesPreviewQuery,
  bulkSalaryPreviewQuery,
  firstDayOf,
  payMonth,
  payrollQuery,
  plansQuery,
  type HandKind,
  type SalaryPart,
} from '../api';
import { useBulkLines, useBulkSalary } from '../mutations';
import { useScopeName } from '../scope';

/** What the form adds: a line on many slips, a salary change for many, or a group's rules. */
type Kind = 'line' | 'salary' | 'rule';
type LineKind = HandKind | 'fine';
const LINE_KINDS: readonly LineKind[] = ['bonus', 'fine', 'advance', 'overtime', 'deduction'];
const PARTS: readonly SalaryPart[] = ['extra', 'official', 'total'];
type By = 'percent' | 'amount';
const ROUNDS = ['100000', '500000', '1000000'] as const;

interface Person {
  id: number;
  name: string;
  position: string | null;
  team: Team | null;
}

/** `value`, held back until it has stopped changing for `delay` ms (the preview asks once). */
function useSettled<T>(value: T, delay = 400) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

/**
 * «افزودن» on the staff page (canvas «افزودن»): one form for what a manager adds to many people at
 * once. What (a bonus, fine, advance or overtime on a month's slips; a salary change by a percent or
 * an amount of one part; a KPI, reward or fine rule), for whom (everyone, a team, a position or
 * chosen people) and how much, with Django's preview of each person beside it before saving. Rules
 * open the chosen group's rules page, where the plan's own preview shows what they would give.
 */
export default function AddDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('hr');
  const user = useUser();
  const hr = hasPermission(user, HR_PERMISSION);
  const [kind, setKind] = useState<Kind>('line');
  const kinds: readonly Kind[] = hr ? ['line', 'salary', 'rule'] : ['line', 'rule'];
  return (
    <Dialog open onClose={onClose} title={t('pay.add.title')} closeLabel={t('close')} size="wide">
      <div className="flex flex-col gap-6">
        <ChoiceGroup
          legend={t('pay.add.what')}
          look="tiles"
          options={kinds.map((value) => ({
            value,
            label: t(`pay.add.kind.${value}`),
            hint: t(`pay.add.kindHint.${value}`),
          }))}
          value={kind}
          onChange={setKind}
        />
        {kind === 'line' && <LineForm onDone={onClose} />}
        {kind === 'salary' && <SalaryForm onDone={onClose} />}
        {kind === 'rule' && <RuleForm onDone={onClose} />}
      </div>
    </Dialog>
  );
}

/** Who: quick picks (everyone, a team, a position) that fill the list, then each person on or off. */
function People({
  people,
  picked,
  onChange,
}: {
  people: Person[];
  picked: Set<number>;
  onChange: (picked: Set<number>) => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const teams = [...new Set(people.flatMap((person) => (person.team ? [person.team] : [])))];
  const positions = [...new Set(people.flatMap((person) => person.position ?? []))];
  const groups: { label: string; ids: number[] }[] = [
    { label: t('pay.add.everyone'), ids: people.map((person) => person.id) },
    ...teams.map((team) => ({
      label: t('pay.scope.teamOf', { team: t(`team.${team}`) }),
      ids: people.filter((person) => person.team === team).map((person) => person.id),
    })),
    ...positions.map((position) => ({
      label: position,
      ids: people.filter((person) => person.position === position).map((person) => person.id),
    })),
  ];
  const all = (ids: number[]) => ids.length > 0 && ids.every((id) => picked.has(id));
  return (
    <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
      <legend className="mb-2 text-[15px] font-bold">
        {t('pay.add.who', { n: f.number(picked.size) })}
      </legend>
      <div className="flex flex-wrap gap-2">
        {groups.map((group) => (
          <TogglePill
            key={group.label}
            label={group.label}
            badge={f.number(group.ids.length)}
            checked={all(group.ids)}
            onChange={(on) => {
              const next = new Set(picked);
              for (const id of group.ids) {
                if (on) next.add(id);
                else next.delete(id);
              }
              onChange(next);
            }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-2 border-t border-hair pt-3">
        {people.map((person) => (
          <TogglePill
            key={person.id}
            label={person.name}
            checked={picked.has(person.id)}
            onChange={(on) => {
              const next = new Set(picked);
              if (on) next.add(person.id);
              else next.delete(person.id);
              onChange(next);
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}

/** Everyone working now (HR's list), or, with pay's key alone, everyone on the month's pay. */
function usePeople(month = payMonth(-1)): Person[] | undefined {
  const user = useUser();
  const hr = hasPermission(user, HR_PERMISSION);
  const staff = useQuery({ ...staffQuery(), enabled: hr });
  const payroll = useQuery({ ...payrollQuery(month), enabled: !hr });
  if (hr)
    return staff.data?.results.map((row) => ({
      id: row.id,
      name: row.name,
      position: row.position?.name ?? null,
      team: row.team,
    }));
  return payroll.data?.slips.map((slip) => ({
    id: slip.staff.id,
    name: slip.staff.name,
    position: slip.position,
    team: null,
  }));
}

function Preview({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 rounded-2xl bg-money-hero p-5 text-on-hero"
      aria-live="polite"
    >
      <h3 className="m-0 text-[13px] font-semibold text-on-hero-2">{title}</h3>
      {children}
    </section>
  );
}

function LineForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const months = [payMonth(-1), payMonth(0)];
  const [shift, setShift] = useState<'0' | '1'>('0');
  const month = months[Number(shift)] ?? payMonth(-1);
  const people = usePeople(month);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [kind, setKind] = useState<LineKind>('bonus');
  const [amount, setAmount] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const save = useBulkLines();
  const body = {
    year: month.year,
    month: month.month,
    staff: [...picked].sort((a, b) => a - b),
    kind: kind === 'fine' ? ('deduction' as const) : kind,
    amount: amount ?? 0,
    note: note.trim(),
    label: kind === 'fine' ? t('pay.sheet.kinds.fine') : '',
  };
  const settled = useSettled(body);
  const preview = useQuery({
    ...bulkLinesPreviewQuery(settled),
    enabled: settled.staff.length > 0 && settled.amount > 0,
  });
  const found = preview.data?.rows.filter((row) => row.found) ?? [];
  const missing = preview.data?.rows.filter((row) => !row.found) ?? [];
  const off = kind !== 'bonus' && kind !== 'overtime';
  if (!people) return <SkeletonRows rows={4} />;
  return (
    <>
      <People people={people} picked={picked} onChange={setPicked} />
      <ChoiceGroup
        legend={t('pay.sheet.kind')}
        look="pills"
        options={LINE_KINDS.map((value) => ({ value, label: t(`pay.sheet.kinds.${value}`) }))}
        value={kind}
        onChange={setKind}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <AmountField
          label={t('pay.add.amountEach')}
          hint={t(off ? 'pay.sheet.takenHint' : 'pay.sheet.addedHint')}
          value={amount}
          onChange={setAmount}
        />
        <SelectField
          label={t('pay.add.onSlip')}
          value={shift}
          onChange={setShift}
          options={months.map((row, index) => ({
            value: String(index) as '0' | '1',
            label: f.monthYear(firstDayOf(row)),
          }))}
        />
      </div>
      <TextField
        label={t('pay.sheet.note')}
        hint={t('pay.sheet.noteHint')}
        value={note}
        maxLength={256}
        onChange={(event) => setNote(event.target.value)}
      />
      <Preview title={t('pay.add.preview')}>
        {picked.size === 0 || !amount ? (
          <p className="m-0 text-on-hero-2">{t('pay.add.pickFirst')}</p>
        ) : (
          <>
            <p className="m-0 text-lead font-bold">
              {t(off ? 'pay.add.lineTaken' : 'pay.add.lineAdded', {
                n: f.number(found.length),
                amount: f.number(amount * found.length),
              })}
            </p>
            {missing.length > 0 && (
              <p className="m-0 text-[14px] text-on-hero-2">
                {t('pay.add.noPay', { names: f.list(missing.map((row) => row.staff.name)) })}
              </p>
            )}
          </>
        )}
      </Preview>
      <Button
        disabled={found.length === 0 || !amount || save.isPending}
        onClick={() =>
          save.mutate(body, {
            onSuccess: () => {
              toast.success(t('pay.add.saved'));
              onDone();
            },
            onError: () => toast.error(t('error')),
          })
        }
      >
        {t('pay.add.saveLine', { month: f.monthYear(firstDayOf(month)) })}
      </Button>
    </>
  );
}

function SalaryForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const people = usePeople();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [part, setPart] = useState<SalaryPart>('extra');
  const [by, setBy] = useState<By>('percent');
  const [value, setValue] = useState<number | null>(null);
  const [round, setRound] = useState<(typeof ROUNDS)[number]>('100000');
  const [effective, setEffective] = useState(todayValue());
  const [note, setNote] = useState('');
  const save = useBulkSalary();
  const body = {
    staff: [...picked].sort((a, b) => a - b),
    part,
    percent: by === 'percent' ? value : null,
    amount: by === 'amount' ? value : null,
    round_to: Number(round),
    effective,
    note: note.trim(),
  };
  const settled = useSettled(body);
  const preview = useQuery({
    ...bulkSalaryPreviewQuery(settled),
    enabled: settled.staff.length > 0 && (settled.percent ?? settled.amount ?? 0) !== 0,
  });
  if (!people) return <SkeletonRows rows={4} />;
  return (
    <>
      <People people={people} picked={picked} onChange={setPicked} />
      <ChoiceGroup
        legend={t('pay.add.part')}
        look="pills"
        options={PARTS.map((value) => ({ value, label: t(`pay.add.parts.${value}`) }))}
        value={part}
        onChange={setPart}
        hint={t(`pay.add.partHint.${part}`)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <ChoiceGroup
          legend={t('pay.add.by')}
          look="segmented"
          options={(['percent', 'amount'] as const).map((value) => ({
            value,
            label: t(`pay.add.byKind.${value}`),
          }))}
          value={by}
          onChange={setBy}
        />
        <AmountField
          label={by === 'percent' ? t('pay.add.percent') : t('pay.add.amount')}
          decimals={by === 'percent' ? 1 : 0}
          value={value}
          onChange={setValue}
        />
        <SelectField
          label={t('pay.add.round')}
          value={round}
          onChange={setRound}
          options={ROUNDS.map((value) => ({
            value,
            label: t('toman', { amount: f.number(Number(value)) }),
          }))}
        />
        <DatePicker
          label={t('salaryDialog.effective')}
          hint={t('salaryDialog.effectiveHint')}
          value={effective}
          onChange={(day) => day && setEffective(day)}
        />
      </div>
      <TextField
        label={t('salaryDialog.note')}
        value={note}
        maxLength={256}
        onChange={(event) => setNote(event.target.value)}
      />
      <Preview title={t('pay.add.preview')}>
        {!preview.data || picked.size === 0 || !value ? (
          <p className="m-0 text-on-hero-2">{t('pay.add.pickFirst')}</p>
        ) : (
          <>
            <p className="m-0 text-lead font-bold">
              {t('pay.add.salaryMore', {
                n: f.number(preview.data.rows.length),
                amount: f.number(preview.data.difference),
              })}
            </p>
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[14px]">
              {preview.data.rows.map((row) => (
                <li key={row.staff.id} className="flex justify-between gap-3">
                  <span>{row.staff.name}</span>
                  <span dir="ltr" className="text-on-hero-2">
                    {`${f.number(row.before.total)} → ${f.number(row.after.total)}`}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Preview>
      <Button
        disabled={!preview.data || picked.size === 0 || !value || save.isPending}
        onClick={() =>
          save.mutate(body, {
            onSuccess: () => {
              toast.success(t('pay.add.salarySaved'));
              onDone();
            },
            onError: () => toast.error(t('error')),
          })
        }
      >
        {t('pay.add.saveSalary')}
      </Button>
    </>
  );
}

/** A KPI, reward or fine rule belongs to a group: pick it, its rules page opens. */
function RuleForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const navigate = useNavigate();
  const plans = useQuery(plansQuery);
  const scopeName = useScopeName();
  const people = usePeople();
  const [person, setPerson] = useState('');
  if (!plans.data || !people) return <SkeletonRows rows={4} />;
  const open = (to: string) => {
    onDone();
    void navigate(to);
  };
  return (
    <>
      <p className="m-0 text-[14px] leading-7 text-text-2">{t('pay.add.ruleHint')}</p>
      <div className="flex flex-wrap gap-2">
        {plans.data.plans.map((plan) => (
          <Button key={plan.key} variant="outline" onClick={() => open(planPath(plan.key))}>
            {scopeName(plan)}
            <span className="text-[13px] text-text-2">
              {t('pay.plans.people', { n: f.number(plan.people) })}
            </span>
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3 border-t border-hair pt-4">
        <SelectField
          label={t('pay.add.onePerson')}
          value={person}
          onChange={setPerson}
          options={[
            { value: '', label: t('pay.add.pickPerson') },
            ...people.map((row) => ({ value: String(row.id), label: row.name })),
          ]}
        />
        <Button
          disabled={!person}
          onClick={() => {
            const name = people.find((row) => String(row.id) === person)?.name ?? '';
            open(`${planPath(`person:${person}`)}?name=${encodeURIComponent(name)}`);
          }}
        >
          {t('pay.add.openRules')}
        </Button>
      </div>
    </>
  );
}
