import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AmountField } from '@/components/ui/AmountField';
import { ChoiceGroup, SelectField } from '@/components/ui/Choices';
import { Switch } from '@/components/ui/Switch';
import { TextField } from '@/components/ui/TextField';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import {
  bulkLinesPreviewQuery,
  firstDayOf,
  payMonth,
  payrollQuery,
  type BulkLineInput,
  type PayMonth,
} from '../../api';
import { useBulkLines } from '../../mutations';
import { Columns, Preview, SaveError, Step, type EffectRow } from './Preview';
import { usePreviewed } from './usePreviewed';
import { peopleOf, useWhoName, type Person, type WhoValue } from './people';

/** «پاداش، جریمه یا مساعده»: one line on one month's slips. A fine is a `deduction` named «جریمه». */
const ONCE = ['bonus', 'fine', 'advance', 'overtime'] as const;
type Once = (typeof ONCE)[number];
const OFF: readonly Once[] = ['fine', 'advance'];
const MAX_INSTALMENTS = 24;

/**
 * The months a line may go on: the draft (last month, unless its pay is final) and the one after.
 * `draft`: last month's pay is started and not final.
 */
function useSlipMonths(): { months: PayMonth[]; draft: PayMonth | null } {
  const last = payMonth(-1);
  const payroll = useQuery(payrollQuery(last));
  const final = payroll.data?.status === 'final';
  const months = final ? [payMonth(0), payMonth(1)] : [last, payMonth(0)];
  return { months, draft: payroll.data?.status === 'draft' ? last : null };
}

export function OnceForm({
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
  const { months, draft } = useSlipMonths();
  const [index, setIndex] = useState<'0' | '1'>('0');
  const month = months[Number(index)] ?? payMonth(-1);
  const [kind, setKind] = useState<Once>('bonus');
  const [amount, setAmount] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [spread, setSpread] = useState(false);
  const [instalments, setInstalments] = useState<number | null>(3);
  const staff = peopleOf(who, people)
    .map((row) => row.id)
    .sort((a, b) => a - b);
  const loan = kind === 'advance' && spread && (instalments ?? 1) > 1;
  const body: Omit<BulkLineInput, 'dry_run'> = {
    year: month.year,
    month: month.month,
    staff,
    kind: kind === 'fine' ? 'deduction' : kind,
    amount: amount ?? 0,
    note: note.trim(),
    label: kind === 'fine' ? t('pay.sheet.kinds.fine') : '',
    instalments: loan ? Math.min(instalments ?? 1, MAX_INSTALMENTS) : 1,
  };
  const { preview, settled, stale, ready } = usePreviewed(
    body,
    (value) => value.staff.length > 0 && value.amount > 0,
    (value) => bulkLinesPreviewQuery(value),
  );
  const save = useBulkLines();
  const data = preview.data;
  const found = data?.rows.filter((row) => row.found) ?? [];
  const off = OFF.includes(kind);
  const byId = new Map(people.map((row) => [row.id, row]));
  const rows: EffectRow[] = (data?.rows ?? []).map((row) => ({
    id: row.staff.id,
    name: row.staff.name,
    role: byId.get(row.staff.id)?.position?.name ?? null,
    ...(row.found
      ? loan && data?.instalment
        ? {
            effect: t('pay.add.once.perMonth', {
              amount: f.number(data.instalment),
              n: f.number(data.instalments ?? 1),
            }),
            tone: 'minus' as const,
          }
        : { effect: `${off ? '−' : '+'}${f.number(amount ?? 0)}`, tone: off ? 'minus' : 'plus' }
      : { effect: t('pay.add.once.noSlip'), tone: 'plain' as const }),
  }));
  const monthName = (row: PayMonth) =>
    f.monthYear(firstDayOf(row)) +
    (draft && draft.year === row.year && draft.month === row.month ? ` ${t('pay.add.draft')}` : '');
  const sentence = loan
    ? t('pay.add.once.sentenceLoan', {
        amount: f.number(amount ?? 0),
        who: whoName(who, people),
        n: f.number(instalments ?? 1),
        from: data?.loan_from ? f.monthYear(data.loan_from) : '…',
      })
    : t('pay.add.once.sentence', {
        kind: t(`pay.add.once.kinds.${kind}`),
        amount: f.number(amount ?? 0),
        who: whoName(who, people),
        month: f.monthYear(firstDayOf(month)),
      });
  return (
    <Columns
      main={
        <>
          {head}
          <Step title={t('pay.add.step.once')}>
            <ChoiceGroup
              legend={t('pay.add.once.kind')}
              hideLegend
              look="pills"
              options={ONCE.map((value) => ({ value, label: t(`pay.add.once.kinds.${value}`) }))}
              value={kind}
              onChange={setKind}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <AmountField label={t('pay.add.amountEach')} value={amount} onChange={setAmount} />
              <SelectField
                label={t('pay.add.onSlip')}
                value={index}
                onChange={setIndex}
                options={months.map((row, at) => ({
                  value: String(at) as '0' | '1',
                  label: monthName(row),
                }))}
              />
            </div>
            <TextField
              label={t('pay.add.once.note')}
              value={note}
              maxLength={256}
              onChange={(event) => setNote(event.target.value)}
            />
            {kind === 'advance' && (
              <div className="flex flex-col gap-3">
                <Switch label={t('pay.add.once.spread')} checked={spread} onChange={setSpread} />
                {spread && (
                  <AmountField
                    label={t('pay.add.once.instalments')}
                    hint={t('pay.add.once.instalmentsHint', { n: f.number(MAX_INSTALMENTS) })}
                    value={instalments}
                    onChange={setInstalments}
                  />
                )}
              </div>
            )}
          </Step>
        </>
      }
      side={
        <Preview
          sentence={sentence}
          count={found.length || staff.length}
          costLabel={t(loan ? 'pay.add.cost.loan' : 'pay.add.cost.total')}
          cost={t('toman', { amount: f.number((amount ?? 0) * found.length) })}
          rows={rows}
          loading={preview.isFetching}
          empty={ready ? null : t('pay.add.pickFirst')}
          note={
            data?.state === 'new'
              ? t('pay.add.once.newMonth', { month: f.monthYear(firstDayOf(month)) })
              : null
          }
          problem={<SaveError error={preview.error ?? save.error} />}
          saveLabel={t(loan ? 'pay.add.save.loan' : 'pay.add.save.once', {
            month: f.monthYear(firstDayOf(month)),
          })}
          canSave={ready && !stale && found.length > 0 && !preview.error}
          saving={save.isPending}
          onSave={() =>
            save.mutate(settled, {
              onSuccess: () => {
                toast.success(t(loan ? 'pay.add.loanSaved' : 'pay.add.saved'));
                onDone();
              },
            })
          }
        />
      }
    />
  );
}
