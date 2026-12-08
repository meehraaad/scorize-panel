import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { AmountField } from '@/components/ui/AmountField';
import { ChoiceGroup, SelectField } from '@/components/ui/Choices';
import { Switch } from '@/components/ui/Switch';
import { TextField } from '@/components/ui/TextField';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { rulesPath } from '../../../paths';
import {
  catalogQuery,
  composePreviewQuery,
  firstDayOf,
  MANUAL,
  paySettingsQuery,
  type ComposeInput,
  type ComposeKind,
  type ComposeResult,
} from '../../api';
import { useMetricNames, useMetricUnit } from '../../metricNames';
import { useCompose } from '../../mutations';
import { Columns, Preview, SaveError, Step, type EffectRow } from './Preview';
import { usePreviewed } from './usePreviewed';
import { peopleOf, useGroupName, useWhoName, type Person, type WhoValue } from './people';

interface FormProps {
  /** «۱. چه چیزی» and «۲. برای چه کسانی», above this form's own step. */
  head: ReactNode;
  who: WhoValue;
  people: Person[];
  onDone: () => void;
}

const WEIGHTS = ['1', '2', '3'] as const;
/** The numbers a penalty reads: measured by the system, less is better (lang `PenaltyPart`). */
const PENALTY_METRICS = [
  'attendance.late_days',
  'attendance.absent_days',
  'tasks.penalized_late',
  'tickets.slow_answers',
] as const;

const picked = (
  who: Pick<WhoValue, 'scope' | 'positions' | 'staff'> & { teams: readonly string[] },
) =>
  who.scope === 'all' ||
  (who.scope === 'position' && who.positions.length > 0) ||
  (who.scope === 'team' && who.teams.length > 0) ||
  (who.scope === 'person' && who.staff.length > 0);

/** The month a row starts counting in (`YYYY-MM`, Persian), in the user's words. */
function useStartsName() {
  const { t } = useTranslation('hr');
  const f = useFormat();
  return (starts: string | null | undefined) => {
    if (!starts) return t('pay.add.draftMonth');
    const [year, month] = starts.split('-').map(Number);
    return year && month ? f.monthYear(firstDayOf({ year, month })) : starts;
  };
}

/** What every group action shares: the body, its preview, save and the 409s. */
function useComposer(
  kind: ComposeKind,
  who: WhoValue,
  body: Omit<ComposeInput, 'kind' | 'dry_run' | keyof WhoValue>,
  ok: boolean,
) {
  const full: Omit<ComposeInput, 'dry_run'> = { kind, ...who, ...body };
  const previewed = usePreviewed(
    full,
    (value) => ok && picked(value),
    (value) => composePreviewQuery(value),
  );
  const save = useCompose();
  return { previewed, save };
}

function GroupPreview({
  kind,
  who,
  people,
  previewed,
  save,
  sentence,
  costLabel,
  cost,
  effect,
  saveLabel,
  onDone,
}: {
  kind: ComposeKind;
  who: WhoValue;
  people: Person[];
  previewed: ReturnType<typeof useComposer>['previewed'];
  save: ReturnType<typeof useComposer>['save'];
  sentence: string;
  costLabel: string;
  cost: (data: ComposeResult) => string;
  effect: (row: ComposeResult['people'][number]) => Pick<EffectRow, 'effect' | 'tone'>;
  saveLabel: string;
  onDone: () => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const groupName = useGroupName();
  const startsName = useStartsName();
  const { preview, settled, stale, ready } = previewed;
  const data = preview.data;
  const reached = peopleOf(who, people);
  const rows: EffectRow[] = (data?.people ?? []).map((row) => ({
    id: row.staff.id,
    name: row.staff.name,
    role: row.position,
    ...effect(row),
  }));
  const exists = data?.exists ?? [];
  return (
    <Preview
      sentence={sentence}
      count={data?.count ?? reached.length}
      costLabel={costLabel}
      cost={data ? cost(data) : '—'}
      rows={rows}
      loading={preview.isFetching}
      empty={ready ? null : t('pay.add.pickFirst')}
      note={
        data
          ? t(kind === 'kpi' ? 'pay.add.kpiNote' : 'pay.add.lastMonthNote', {
              month: f.monthYear(firstDayOf(data)),
              starts: startsName(data.starts),
            })
          : null
      }
      problem={
        <>
          {exists.length > 0 && (
            <p role="alert" className="m-0 text-[14px] leading-7 text-danger">
              {t('pay.add.errors.exists', {
                groups: f.list(exists.map((label) => groupName(who.scope, label))),
              })}{' '}
              <Link to={rulesPath()} className="font-semibold text-primary-text underline">
                {t('pay.add.openRules')}
              </Link>
            </p>
          )}
          <SaveError
            error={preview.error ?? save.error}
            groupName={(label) => groupName(who.scope, label)}
          />
        </>
      }
      saveLabel={saveLabel}
      canSave={ready && !stale && !!data && exists.length === 0 && !preview.error}
      saving={save.isPending}
      onSave={() =>
        save.mutate(settled, {
          onSuccess: () => {
            toast.success(t('pay.add.ruleSaved'));
            onDone();
          },
        })
      }
    />
  );
}

export function KpiForm({ head, who, people, onDone }: FormProps) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const names = useMetricNames();
  const unitOf = useMetricUnit();
  const whoName = useWhoName();
  const startsName = useStartsName();
  const catalog = useQuery(catalogQuery);
  const [metric, setMetric] = useState('sales.contracts_won');
  const [target, setTarget] = useState<number | null>(8);
  const [weight, setWeight] = useState<(typeof WEIGHTS)[number]>('2');
  const [trial, setTrial] = useState(false);
  const [name, setName] = useState('');
  const row = catalog.data?.metrics.find((item) => item.key === metric);
  const label =
    metric === MANUAL ? name.trim() || t('pay.add.kpi.manual') : names.metric(metric, row?.label);
  const unit = unitOf(row);
  const ok = target !== null && (metric !== MANUAL || name.trim() !== '');
  const { previewed, save } = useComposer(
    'kpi',
    who,
    { name: name.trim(), trial, kpi: { metric, target: target ?? 0, weight: Number(weight) } },
    ok,
  );
  const sentence = t(trial ? 'pay.add.kpi.sentenceTrial' : 'pay.add.kpi.sentence', {
    who: whoName(who, people),
    metric: label,
    target: f.number(target ?? 0),
    unit,
    weight: t(`pay.add.kpi.weights.${weight}`),
    starts: startsName(previewed.preview.data?.starts),
  });
  return (
    <Columns
      main={
        <>
          {head}
          <Step title={t('pay.add.step.kpi')}>
            <SelectField
              label={t('pay.add.kpi.metric')}
              value={metric}
              onChange={setMetric}
              options={(catalog.data?.metrics ?? []).map((item) => ({
                value: item.key,
                label:
                  item.key === MANUAL
                    ? t('pay.add.kpi.manual')
                    : names.metric(item.key, item.label),
              }))}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <AmountField
                label={t('pay.add.kpi.target')}
                hint={
                  row
                    ? t(`pay.add.kpi.dir.${row.direction}`) + (unit ? ` · ${unit}` : '')
                    : undefined
                }
                decimals={1}
                value={target}
                onChange={setTarget}
              />
              <ChoiceGroup
                legend={t('pay.add.kpi.weight')}
                look="segmented"
                options={WEIGHTS.map((value) => ({
                  value,
                  label: t(`pay.add.kpi.weights.${value}`),
                }))}
                value={weight}
                onChange={setWeight}
              />
            </div>
            <Switch label={t('pay.add.trial')} checked={trial} onChange={setTrial} />
          </Step>
          <TextField
            label={t(metric === MANUAL ? 'pay.add.nameNeeded' : 'pay.add.name')}
            placeholder={label}
            value={name}
            maxLength={64}
            onChange={(event) => setName(event.target.value)}
          />
        </>
      }
      side={
        <GroupPreview
          kind="kpi"
          who={who}
          people={people}
          previewed={previewed}
          save={save}
          sentence={sentence}
          costLabel={t('pay.add.cost.kpi')}
          cost={() => t('pay.add.kpi.weightOf', { n: f.number(Number(weight)) })}
          effect={(row) => ({
            effect:
              t('pay.add.kpi.share', { n: f.number(row.share ?? 0) }) +
              (row.value === null
                ? ''
                : ` · ${t('pay.add.kpi.was', { value: f.number(row.value) })}`),
            tone: 'plain',
          })}
          saveLabel={t('pay.add.save.kpi')}
          onDone={onDone}
        />
      }
    />
  );
}

export function RewardForm({ head, who, people, onDone }: FormProps) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const whoName = useWhoName();
  const [minimum, setMinimum] = useState<number | null>(70);
  const [percent, setPercent] = useState<number | null>(10);
  const [trial, setTrial] = useState(false);
  const [name, setName] = useState('');
  const ok = percent !== null && percent > 0 && percent <= 100 && (minimum ?? 0) <= 100;
  const { previewed, save } = useComposer(
    'reward',
    who,
    { name: name.trim(), trial, reward: { percent: percent ?? 0, minimum } },
    ok,
  );
  return (
    <Columns
      main={
        <>
          {head}
          <Step title={t('pay.add.step.reward')}>
            <div className="grid gap-4 sm:grid-cols-2">
              <AmountField
                label={t('pay.add.reward.minimum')}
                decimals={1}
                value={minimum}
                onChange={setMinimum}
              />
              <AmountField
                label={t('pay.add.reward.percent')}
                decimals={1}
                value={percent}
                onChange={setPercent}
              />
            </div>
            <p className="m-0 text-[14px] leading-7 text-text-2">
              {t('pay.add.reward.example', {
                amount: f.number(Math.round(((25_000_000 * (percent ?? 0)) / 100) * 0.9)),
              })}{' '}
              <Link to={rulesPath()} className="font-semibold text-primary-text underline">
                {t('pay.add.reward.advanced')}
              </Link>
            </p>
            <Switch label={t('pay.add.trialRule')} checked={trial} onChange={setTrial} />
          </Step>
          <TextField
            label={t('pay.add.name')}
            placeholder={t('pay.add.reward.placeholder')}
            value={name}
            maxLength={64}
            onChange={(event) => setName(event.target.value)}
          />
        </>
      }
      side={
        <GroupPreview
          kind="reward"
          who={who}
          people={people}
          previewed={previewed}
          save={save}
          sentence={t('pay.add.reward.sentence', {
            who: whoName(who, people),
            minimum: f.number(minimum ?? 0),
            percent: f.number(percent ?? 0),
          })}
          costLabel={t('pay.add.cost.month')}
          cost={(data) => t('toman', { amount: f.number(data.cost ?? 0) })}
          effect={(row) =>
            row.amount
              ? { effect: `+${f.number(row.amount)}`, tone: 'plus' }
              : {
                  effect: t(row.value === null ? 'pay.add.noScore' : 'pay.add.underMinimum'),
                  tone: 'plain',
                }
          }
          saveLabel={t('pay.add.save.reward')}
          onDone={onDone}
        />
      }
    />
  );
}

export function PenaltyForm({ head, who, people, onDone }: FormProps) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const names = useMetricNames();
  const whoName = useWhoName();
  const settings = useQuery(paySettingsQuery);
  const [metric, setMetric] = useState<(typeof PENALTY_METRICS)[number]>('attendance.late_days');
  const [free, setFree] = useState<number | null>(2);
  const [amount, setAmount] = useState<number | null>(150_000);
  const [trial, setTrial] = useState(false);
  const [name, setName] = useState('');
  const ok = amount !== null && amount > 0;
  const { previewed, save } = useComposer(
    'penalty',
    who,
    { name: name.trim(), trial, penalty: { metric, free: free ?? 0, amount: amount ?? 0 } },
    ok,
  );
  const cap = settings.data?.penalty_cap_percent;
  return (
    <Columns
      main={
        <>
          {head}
          <Step title={t('pay.add.step.penalty')}>
            <SelectField
              label={t('pay.add.penalty.each')}
              value={metric}
              onChange={setMetric}
              options={PENALTY_METRICS.map((value) => ({ value, label: names.metric(value) }))}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <AmountField
                label={t('pay.add.penalty.free')}
                decimals={1}
                value={free}
                onChange={setFree}
              />
              <AmountField
                label={t('pay.add.penalty.amount')}
                value={amount}
                onChange={setAmount}
              />
            </div>
            {cap != null && (
              <p className="m-0 text-[14px] leading-7 text-text-2">
                {t('pay.add.penalty.cap', { n: f.number(cap) })}
              </p>
            )}
            <Switch label={t('pay.add.trialRule')} checked={trial} onChange={setTrial} />
          </Step>
          <TextField
            label={t('pay.add.name')}
            placeholder={t('pay.add.penalty.placeholder', { metric: names.metric(metric) })}
            value={name}
            maxLength={64}
            onChange={(event) => setName(event.target.value)}
          />
        </>
      }
      side={
        <GroupPreview
          kind="penalty"
          who={who}
          people={people}
          previewed={previewed}
          save={save}
          sentence={t('pay.add.penalty.sentence', {
            who: whoName(who, people),
            metric: names.metric(metric),
            free: f.number(free ?? 0),
            amount: f.number(amount ?? 0),
          })}
          costLabel={t('pay.add.cost.month')}
          cost={(data) => t('toman', { amount: f.number(data.cost ?? 0) })}
          effect={(row) =>
            row.amount
              ? { effect: `−${f.number(Math.abs(row.amount))}`, tone: 'minus' }
              : { effect: f.number(0), tone: 'plain' }
          }
          saveLabel={t('pay.add.save.penalty')}
          onDone={onDone}
        />
      }
    />
  );
}
