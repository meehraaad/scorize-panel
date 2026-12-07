import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AmountField } from '@/components/ui/AmountField';
import { ChoiceGroup, SelectField } from '@/components/ui/Choices';
import { DatePicker } from '@/components/ui/DatePicker';
import { TextField } from '@/components/ui/TextField';
import { toValue } from '@/lib/calendar';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { todayValue } from '../../../format';
import {
  bulkSalaryPreviewQuery,
  firstDayOf,
  payMonth,
  type BulkSalaryInput,
  type SalaryPart,
} from '../../api';
import { useBulkSalary } from '../../mutations';
import { Columns, Preview, SaveError, Step, type EffectRow } from './Preview';
import { usePreviewed } from './usePreviewed';
import { peopleOf, useWhoName, type Person, type WhoValue } from './people';

const PARTS: readonly SalaryPart[] = ['extra', 'official', 'total'];
type By = 'percent' | 'amount';
const ROUNDS = ['100000', '500000', '1000000'] as const;
type When = 'year' | 'month' | 'other';

export function SalaryForm({
  head,
  who,
  people,
  onDone,
}: {
  head: ReactNode;
  who: WhoValue;
  people: Person[];
  onDone: () => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const whoName = useWhoName();
  const now = payMonth(0);
  // «اول فروردین» of next year, «اول» this month, or another day
  const presets = {
    year: toValue(firstDayOf({ year: now.year + 1, month: 1 }), false),
    month: toValue(firstDayOf(now), false),
  };
  const [part, setPart] = useState<SalaryPart>('extra');
  const [by, setBy] = useState<By>('percent');
  const [value, setValue] = useState<number | null>(null);
  const [round, setRound] = useState<(typeof ROUNDS)[number]>('100000');
  const [when, setWhen] = useState<When>('year');
  const [other, setOther] = useState(todayValue());
  const [note, setNote] = useState('');
  const effective = when === 'other' ? other : presets[when];
  const staff = peopleOf(who, people)
    .map((row) => row.id)
    .sort((a, b) => a - b);
  const body: Omit<BulkSalaryInput, 'dry_run'> = {
    staff,
    part,
    percent: by === 'percent' ? value : null,
    amount: by === 'amount' ? value : null,
    round_to: Number(round),
    effective,
    note: note.trim(),
  };
  const { preview, settled, stale, ready } = usePreviewed(
    body,
    (row) => row.staff.length > 0 && (row.percent ?? row.amount ?? 0) !== 0,
    (row) => bulkSalaryPreviewQuery(row),
  );
  const save = useBulkSalary();
  const data = preview.data;
  const millions = (amount: number | null) => f.number(Math.round((amount ?? 0) / 100_000) / 10);
  const byId = new Map(people.map((row) => [row.id, row]));
  const rows: EffectRow[] = (data?.rows ?? []).map((row) => ({
    id: row.staff.id,
    name: row.staff.name,
    role: byId.get(row.staff.id)?.position?.name ?? null,
    ...(row.after.total === row.before.total
      ? { effect: t(`pay.add.salary.same.${part}`), tone: 'plain' as const }
      : {
          effect: t('pay.add.salary.change', {
            before: millions(row.before.total),
            after: millions(row.after.total),
          }),
          tone: row.after.total > (row.before.total ?? 0) ? ('plus' as const) : ('minus' as const),
        }),
    warning: row.later
      ? t('pay.add.salary.later', {
          day: f.date(row.later.effective),
          amount: millions(row.later.amount),
        })
      : null,
  }));
  const sentence = t(
    by === 'percent' ? 'pay.add.salary.sentence' : 'pay.add.salary.sentenceAmount',
    {
      part: t(`pay.add.parts.${part}`),
      who: whoName(who, people),
      day: f.date(effective),
      value: f.number(Math.abs(value ?? 0)),
      dir: t((value ?? 0) < 0 ? 'pay.add.salary.less' : 'pay.add.salary.more'),
    },
  );
  return (
    <Columns
      main={
        <>
          {head}
          <Step title={t('pay.add.step.salary')}>
            <ChoiceGroup
              legend={t('pay.add.part')}
              look="pills"
              options={PARTS.map((row) => ({ value: row, label: t(`pay.add.parts.${row}`) }))}
              value={part}
              onChange={setPart}
              hint={t(`pay.add.partHint.${part}`)}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <ChoiceGroup
                legend={t('pay.add.by')}
                look="segmented"
                options={(['percent', 'amount'] as const).map((row) => ({
                  value: row,
                  label: t(`pay.add.byKind.${row}`),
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
                options={ROUNDS.map((row) => ({
                  value: row,
                  label: t('toman', { amount: f.number(Number(row)) }),
                }))}
              />
            </div>
            <ChoiceGroup
              legend={t('pay.add.salary.from')}
              look="pills"
              options={[
                {
                  value: 'year' as const,
                  label: t('pay.add.salary.firstOf', { month: f.monthYear(presets.year) }),
                },
                {
                  value: 'month' as const,
                  label: t('pay.add.salary.firstOf', { month: f.monthYear(presets.month) }),
                },
                { value: 'other' as const, label: t('pay.add.salary.otherDay') },
              ]}
              value={when}
              onChange={setWhen}
            />
            {when === 'other' && (
              <DatePicker
                label={t('salaryDialog.effective')}
                value={other}
                onChange={(day) => day && setOther(day)}
              />
            )}
            <p className="m-0 text-[14px] leading-7 text-text-2">{t('pay.add.salary.hint')}</p>
          </Step>
          <TextField
            label={t('salaryDialog.note')}
            placeholder={t('pay.add.salary.placeholder')}
            value={note}
            maxLength={256}
            onChange={(event) => setNote(event.target.value)}
          />
        </>
      }
      side={
        <Preview
          sentence={sentence}
          count={data?.rows.length ?? staff.length}
          costLabel={t('pay.add.cost.salary')}
          cost={data ? t('toman', { amount: f.number(data.difference) }) : '—'}
          rows={rows}
          loading={preview.isFetching}
          empty={ready ? null : t('pay.add.pickFirst')}
          problem={<SaveError error={preview.error ?? save.error} />}
          saveLabel={t('pay.add.save.salary')}
          canSave={ready && !stale && !!data && !preview.error}
          saving={save.isPending}
          onSave={() => {
            if (!data) return;
            save.mutate(
              {
                ...settled,
                expect: Object.fromEntries(
                  data.rows.map((row) => [String(row.staff.id), row.before.total]),
                ),
              },
              {
                onSuccess: () => {
                  toast.success(t('pay.add.salarySaved'));
                  onDone();
                },
              },
            );
          }}
        />
      }
    />
  );
}
