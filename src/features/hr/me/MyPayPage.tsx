import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { PasswordGate } from '@/components/ui/PasswordGate';
import { SectionCard } from '@/components/ui/SectionCard';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { ProgressBar } from '@/components/ui/Progress';
import { TextAreaField } from '@/components/ui/TextField';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { safeHref } from '@/lib/url';
import { Facts } from '../components/Facts';
import { MeHero } from '../components/FileSummary';
import { PayDetailsSections } from '../components/PayDetailsSections';
import { WorkOverview } from '../components/WorkOverview';
import { CONTRACT_TONE, dayOf } from '../format';
import { firstDayOf, MANUAL, payMonth } from '../pay/api';
import { DISPUTE_TONES } from '../pay/disputeTones';
import { MonthBar } from '../pay/components/MonthBar';
import { myOverviewQuery, type ReportPeriod, type StaffOverview } from '../profileApi';
import { useMyMonth, useObject, type MyDispute, type MyKpi, type MyMonth } from './api';

type MeTab = 'overview' | 'pay' | 'work';
const ME_TABS: readonly MeTab[] = ['overview', 'pay', 'work'];

/**
 * «من» (/me): shared staff screen in `me` mode with three tabs:
 * 1. «عملکرد و گزارش» (overview): opens immediately without password (tasks, attendance, team reports).
 * 2. «حقوق، KPI و جریمه‌ها» (pay): password-gated KPIs, rewards/punishments, compensation, slip & objections.
 * 3. «اطلاعات کاری و قرارداد» (work): read-only work contact, extensions, devices & active contract.
 */
export default function MyPayPage() {
  const { t } = useTranslation('hr');
  const unlock = useMyMonth();
  const [tab, setTab] = useState<MeTab>('overview');
  const [period, setPeriod] = useState<ReportPeriod>('week');
  const [reportShift, setReportShift] = useState(0);
  const reportMonth = payMonth(reportShift);
  const { data: overview } = useSuspenseQuery(
    myOverviewQuery({
      period,
      year: period === 'month' ? reportMonth.year : undefined,
      month: period === 'month' ? reportMonth.month : undefined,
    }),
  );
  const [opened, setOpened] = useState<{ password: string; data: MyMonth; shift: number } | null>(
    null,
  );
  const open = (password: string, shift: number) =>
    unlock.mutate(
      { password, ...payMonth(shift) },
      {
        onSuccess: (data) => setOpened({ password, data, shift }),
        onError: (error) => {
          if (opened || !(error instanceof ApiError && [400, 409, 429].includes(error.status)))
            toast.error(t('error'));
        },
      },
    );

  return (
    <PageStack>
      <h1 className="sr-only">{t('me.title')}</h1>
      <MeHero work={overview.work} />
      <FilterTabs
        label={t('profile.myTabs')}
        value={tab}
        onChange={setTab}
        options={ME_TABS.map((value) => ({ value, label: t(`person.tab.${value}`) }))}
      />
      {tab === 'overview' && (
        <div className="flex flex-col gap-4">
          <WorkOverview
            overview={overview}
            period={period}
            month={reportMonth}
            shift={reportShift}
            onPeriod={setPeriod}
            onShift={setReportShift}
            showContract={false}
          />
          <Link to="/tasks" className="self-start text-sm font-semibold text-primary-text">
            {t('profile.goTasks')}
          </Link>
        </div>
      )}
      {tab === 'pay' &&
        (!opened ? (
          <PasswordGate
            id="me-lock"
            title={t('person.tab.pay')}
            subtitle={t('me.lockHint')}
            submit={t('me.unlock')}
            pending={unlock.isPending}
            error={unlock.error}
            onSubmit={(password) => open(password, 0)}
          />
        ) : (
          <Opened
            data={opened.data}
            shift={opened.shift}
            pending={unlock.isPending}
            password={opened.password}
            onShift={(shift) => open(opened.password, shift)}
            onChange={(data) => setOpened({ ...opened, data })}
          />
        ))}
      {tab === 'work' && <MyWorkTab overview={overview} />}
    </PageStack>
  );
}

function MyWorkTab({ overview }: { overview: StaffOverview }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { work } = overview;
  const latin = (value: string | null) => (value ? <bdi dir="ltr">{f.digits(value)}</bdi> : '');
  const contractHref = work.contract?.file ? safeHref(work.contract.file) : null;
  return (
    <div className="flex flex-col gap-4">
      <SectionCard id="me-work-info" title={t('person.workContact')} variant="panel">
        <Facts
          label={t('person.workContact')}
          rows={[
            [t('form.position'), work.position?.name ?? ''],
            [t('staff.manager', { name: '' }).replace(/:\s*$/, ''), work.manager?.name ?? ''],
            [t('info.work_email'), latin(work.work_email)],
            [t('info.office_extension'), latin(work.office_extension)],
            [t('info.mobile_extension'), latin(work.mobile_extension)],
            [t('person.personnelCode'), latin(work.personnel_code)],
            [t('person.entryDate'), work.entry_date ? f.date(dayOf(work.entry_date)) : ''],
            [
              t('person.devices'),
              work.devices.length > 0 ? f.list(work.devices.map((num) => f.number(num))) : '',
            ],
          ]}
        />
      </SectionCard>
      <SectionCard id="me-contract" title={t('person.contracts')} variant="panel">
        {!work.contract ? (
          <EmptyState variant="inset">{t('person.noContracts')}</EmptyState>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 py-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <Chip tone={CONTRACT_TONE[work.contract.kind]} small>
                {t(`contract.${work.contract.kind}`)}
              </Chip>
              <span className="text-sm text-text-2">
                {work.contract.end
                  ? t('person.range', {
                      from: f.date(dayOf(work.contract.start)),
                      to: f.date(dayOf(work.contract.end)),
                    })
                  : t('person.from', { from: f.date(dayOf(work.contract.start)) })}
              </span>
            </div>
            {contractHref && (
              <a
                href={contractHref}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-semibold text-primary-text"
              >
                {t('profile.contractFile')}
              </a>
            )}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

function Opened({
  data,
  shift,
  pending,
  password,
  onShift,
  onChange,
}: {
  data: MyMonth;
  shift: number;
  pending: boolean;
  password: string;
  onShift: (shift: number) => void;
  onChange: (data: MyMonth) => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  return (
    <div className="flex flex-col gap-5">
      <MonthBar month={data} shift={shift} onShift={onShift}>
        {data.final ? (
          <Chip tone="good" dot>
            {t('me.final')}
          </Chip>
        ) : data.can_object && data.disputes_until ? (
          <Chip tone="info" dot>
            {t('me.objectUntil', { date: f.date(data.disputes_until) })}
          </Chip>
        ) : data.closed ? (
          <Chip tone="neutral" dot>
            {t('me.closed')}
          </Chip>
        ) : null}
      </MonthBar>
      {pending ? (
        <Card className="p-5">
          <SkeletonRows rows={4} />
        </Card>
      ) : !data.worked || data.kpis.length === 0 ? (
        <EmptyState variant="card" title={t('me.none')}>
          {t('me.noneHint')}
        </EmptyState>
      ) : (
        <MonthBody data={data} password={password} onChange={onChange} />
      )}
    </div>
  );
}

function MonthBody({
  data,
  password,
  onChange,
}: {
  data: MyMonth;
  password: string;
  onChange: (data: MyMonth) => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const toman = (amount: number) => t('toman', { amount: f.number(amount) });
  const paid = data.lines
    .filter((line) => !line.trial && (line.kind ?? 'rule') === 'rule')
    .reduce((sum, line) => sum + line.amount, 0);
  // Pay lines, slip and past months share two columns; an odd one out takes the whole row.
  const hasHistory = data.history.length + (data.score === null ? 0 : 1) >= 2;
  const blocks = [data.lines.length > 0, data.slip !== null, hasHistory].filter(Boolean).length;
  return (
    <>
      <ScoreHero
        data={data}
        paid={paid}
        trial={data.lines.filter((line) => line.trial).reduce((sum, line) => sum + line.amount, 0)}
      />
      <section aria-labelledby="my-kpis" className="flex flex-col gap-3">
        <h2 id="my-kpis" className="m-0 px-1 text-[17px] font-bold">
          {t('me.kpis')}
        </h2>
        <ul className="m-0 grid list-none gap-3 p-0 lg:grid-cols-2 lg:gap-4">
          {data.kpis.map((kpi) => (
            <KpiRow
              key={kpi.id}
              kpi={kpi}
              data={data}
              password={password}
              onChange={onChange}
              dispute={data.disputes.find((row) => row.kpi === kpi.id)}
            />
          ))}
        </ul>
      </section>
      <div className={`grid items-start gap-4 lg:gap-5 ${blocks > 1 ? 'lg:grid-cols-2' : ''}`}>
        {data.lines.length > 0 && (
          <SectionCard
            id="my-lines"
            variant="panel"
            size="lg"
            title={t('me.lines')}
            subtitle={data.final ? undefined : t('me.linesPreview')}
          >
            <dl className="m-0 flex flex-col">
              {data.lines.map((line, index) => (
                <div
                  key={index}
                  className={`flex items-center justify-between gap-3 border-t border-hair py-2 first:border-t-0 ${
                    line.trial ? 'text-text-2' : ''
                  }`}
                >
                  <dt className="flex min-w-0 items-center gap-2 text-[15px]">
                    <span className="truncate">
                      {line.detail ? `${line.label} (${line.detail})` : line.label}
                    </span>
                    {line.trial && (
                      <Chip tone="warn" small>
                        {t('pay.trial')}
                      </Chip>
                    )}
                  </dt>
                  <dd
                    className={`m-0 text-[15px] ${line.amount < 0 && !line.trial ? 'text-danger' : ''}`}
                    dir="ltr"
                  >
                    {toman(line.amount)}
                  </dd>
                </div>
              ))}
            </dl>
          </SectionCard>
        )}
        {data.slip && (
          <SectionCard
            id="my-slip"
            variant="panel"
            size="lg"
            title={t('me.slip')}
            subtitle={data.slip.final ? undefined : t('me.slipDraft')}
            badge={
              <Chip tone={data.slip.final ? 'good' : 'info'} small>
                {t(data.slip.final ? 'me.slipPaid' : 'me.slipShown')}
              </Chip>
            }
          >
            <dl className="m-0 flex flex-col">
              {(
                [
                  [t('pay.slip.base'), data.slip.base],
                  [t('pay.slip.kpiBonus'), data.slip.kpi_bonus],
                  [t('pay.slip.addition'), data.slip.addition],
                  [t('me.adjustment'), data.slip.adjustment],
                  [t('pay.slip.gross'), data.slip.gross],
                  [t('pay.slip.insurance'), -data.slip.insurance],
                  [t('pay.slip.tax'), -data.slip.tax],
                  [t('pay.slip.deduction'), -data.slip.deduction],
                  [t('me.afterTax'), -data.slip.after_tax],
                ] as const
              )
                .filter(
                  ([label, amount], index) =>
                    amount !== 0 || index === 0 || label === t('pay.slip.gross'),
                )
                .map(([label, amount]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between gap-3 border-t border-hair py-2 first:border-t-0"
                  >
                    <dt className="text-[15px]">{label}</dt>
                    <dd className="m-0 text-[15px]" dir="ltr">
                      {toman(amount)}
                    </dd>
                  </div>
                ))}
            </dl>
            <div className="mt-2 flex items-center justify-between rounded-2xl bg-tint px-4 py-3 text-primary-text">
              <span className="font-bold">{t('pay.slip.net')}</span>
              <span className="text-lg font-bold">{toman(data.slip.net)}</span>
            </div>
          </SectionCard>
        )}
        {hasHistory && (
          <div className={blocks === 3 ? 'lg:col-span-2' : ''}>
            <History data={data} />
          </div>
        )}
      </div>
      <PayDetailsSections data={data} />
    </>
  );
}

/**
 * The month at a glance, on the dark plum hero: my score as a ring, what it pays if the month ends
 * like this (or what it paid), how many goals I reached and my net pay once there's a slip, and the
 * one goal that would lift my score the most.
 */
function ScoreHero({ data, paid, trial }: { data: MyMonth; paid: number; trial: number }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const score = data.score === null ? null : Math.round(data.score);
  const ring = 2 * Math.PI * 52;
  const filled = ((Math.min(score ?? 0, 100) / 100) * ring).toFixed(1);
  const toman = (amount: number) => t('toman', { amount: f.number(Math.abs(amount)) });
  const counted = data.kpis.filter((kpi) => !kpi.trial);
  const reached = counted.filter((kpi) => (kpi.detail?.part ?? 0) >= 100).length;
  const stats: {
    key: string;
    label: string;
    value: string;
    note?: string | undefined;
    tone?: string;
  }[] = [
    {
      key: 'goals',
      label: t('me.goals'),
      value: t('me.goalsOf', { n: f.number(reached), total: f.number(counted.length) }),
    },
    {
      key: 'money',
      label: t(paid < 0 ? 'me.penalty' : 'me.reward'),
      value: paid === 0 ? t('me.zero') : toman(paid),
      note: data.final ? undefined : t('me.preview'),
      tone: paid > 0 ? 'text-hero-good' : paid < 0 ? 'text-hero-danger' : '',
    },
    {
      key: 'net',
      label: t('me.net'),
      value: data.slip ? toman(data.slip.net) : t('me.netLater'),
      note: data.slip ? t(data.slip.final ? 'me.slipPaid' : 'me.slipShown') : undefined,
    },
  ];
  return (
    <section
      aria-label={t('me.summary')}
      className="flex flex-col gap-6 rounded-[28px] bg-money-hero p-5 text-on-hero shadow-hero lg:px-9 lg:py-8"
    >
      <div className="flex flex-col items-center gap-6 lg:flex-row lg:gap-10">
        <div className="relative size-40 flex-none lg:size-44">
          <svg
            viewBox="0 0 120 120"
            className="size-full -rotate-90"
            role="img"
            aria-label={score === null ? t('me.noScore') : t('me.scoreOf', { n: f.number(score) })}
          >
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              strokeWidth="9"
              className="stroke-hero-line"
            />
            {score !== null && score > 0 && (
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={`${filled} ${ring.toFixed(1)}`}
                className="stroke-hero-accent"
              />
            )}
          </svg>
          <span className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[13px] text-on-hero-2">{t('me.score')}</span>
            <span className="text-[46px] leading-tight font-extrabold tabular-nums">
              {score === null ? '—' : f.number(score)}
            </span>
            <span className="text-[13px] text-on-hero-2">{t('me.ofHundred')}</span>
          </span>
        </div>
        <div className="flex w-full min-w-0 flex-1 flex-col gap-4 text-center lg:text-start">
          <div className="flex flex-col gap-1.5">
            {!data.closed && !data.final && (
              <span className="text-[13px] text-on-hero-2">{t('me.soFar')}</span>
            )}
            <p className="m-0 text-[19px] leading-8 font-extrabold lg:text-[24px] lg:leading-10">
              {score === null
                ? t('me.noValue')
                : paid === 0
                  ? trial === 0
                    ? t('me.noMoney')
                    : t('me.trialMoney', { amount: toman(trial) })
                  : t(
                      data.final
                        ? paid > 0
                          ? 'me.paidReward'
                          : 'me.paidPenalty'
                        : paid > 0
                          ? 'me.ifReward'
                          : 'me.ifPenalty',
                      { amount: toman(paid) },
                    )}
            </p>
          </div>
          <dl className="m-0 grid grid-cols-3 gap-2 lg:gap-3">
            {stats.map((stat) => (
              <div
                key={stat.key}
                className="flex flex-col gap-1 rounded-[18px] bg-hero-raised px-3 py-3 text-start shadow-[inset_0_0_0_1px_var(--hero-line)] lg:px-4"
              >
                <dt className="text-[12px] text-on-hero-2 lg:text-[13px]">{stat.label}</dt>
                <dd
                  className={`m-0 text-[15px] leading-6 font-bold lg:text-[18px] ${stat.tone ?? ''}`}
                >
                  {stat.value}
                </dd>
                {stat.note && (
                  <span className="text-[11px] text-on-hero-2 lg:text-[12px]">{stat.note}</span>
                )}
              </div>
            ))}
          </dl>
        </div>
      </div>
      <Tip data={data} />
    </section>
  );
}

/** The one goal that would lift my score the most: the furthest from its target. */
function Tip({ data }: { data: MyMonth }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  if (data.final || data.closed) return null;
  const behind = data.kpis
    .filter((kpi) => !kpi.trial && kpi.detail?.part != null && kpi.detail.part < 100)
    .sort((a, b) => (a.detail?.part ?? 0) * a.weight - (b.detail?.part ?? 0) * b.weight)[0];
  if (!behind?.detail) return null;
  return (
    <p className="m-0 flex items-start gap-3 rounded-[18px] bg-hero-raised px-4 py-3 text-[15px] leading-7 shadow-[inset_0_0_0_1px_var(--hero-line)]">
      <Icon name="target" size={18} className="mt-1 flex-none text-hero-accent" />
      {t(behind.direction === 'lower' ? 'me.tipLower' : 'me.tipHigher', {
        name: behind.name,
        value: f.number(behind.detail.value),
        target: f.number(behind.target),
        unit: behind.unit,
      })}
    </p>
  );
}

/** My score in the months before, as bars, this month last. */
function History({ data }: { data: MyMonth }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const months = [
    ...data.history,
    ...(data.score === null ? [] : [{ year: data.year, month: data.month, score: data.score }]),
  ];
  if (months.length < 2) return null;
  return (
    <SectionCard id="my-history" variant="panel" size="lg" title={t('me.history')}>
      <ol className="m-0 flex h-36 list-none items-end gap-4 p-0">
        {months.map((row, index) => {
          const last = index === months.length - 1;
          return (
            <li
              key={`${String(row.year)}-${String(row.month)}`}
              className="flex flex-col items-center gap-1.5"
            >
              <span className={`text-[13px] font-bold ${last ? 'text-primary-text' : ''}`}>
                {f.number(Math.round(row.score))}
              </span>
              <span
                aria-hidden="true"
                className={`w-8 rounded-lg ${last ? 'bg-primary' : 'bg-tint'}`}
                style={{ height: `${String(Math.max(Math.min(row.score, 100), 4) * 0.8)}px` }}
              />
              <span className="text-[12px] text-text-2">{f.month(firstDayOf(row))}</span>
            </li>
          );
        })}
      </ol>
    </SectionCard>
  );
}

function KpiRow({
  kpi,
  data,
  password,
  onChange,
  dispute,
}: {
  kpi: MyKpi;
  data: MyMonth;
  password: string;
  onChange: (data: MyMonth) => void;
  dispute: MyDispute | undefined;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const send = useObject();
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState('');
  const detail = kpi.detail;
  const target = t(kpi.direction === 'lower' ? 'pay.results.targetAtMost' : 'pay.results.target', {
    target: f.number(kpi.target),
    unit: kpi.unit,
    weight: f.number(kpi.weight),
  });
  const canObject = data.can_object && dispute?.status !== 'open';
  return (
    <li className="flex flex-col gap-2.5 rounded-card-sm bg-surface p-5 shadow-panel lg:rounded-card lg:px-6">
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="font-semibold">{kpi.name}</span>
          <span className="text-[13px] text-text-2">{target}</span>
        </span>
        {detail?.part != null && (
          <Chip tone={detail.part >= 100 ? 'good' : 'neutral'} small>
            {detail.part >= 100
              ? t('me.reached')
              : t('pay.results.part', { part: f.number(detail.part) })}
          </Chip>
        )}
      </div>
      {detail ? (
        <span className="text-[26px] leading-tight font-extrabold tabular-nums" dir="auto">
          {`${f.number(detail.value)} ${kpi.unit}`.trim()}
        </span>
      ) : (
        <span className="text-[15px] text-text-2">{t('me.noValue')}</span>
      )}
      {detail?.part != null && (
        <ProgressBar
          value={Math.min(detail.part, 100)}
          tone={detail.part >= 100 ? 'good' : 'primary'}
        />
      )}
      <span className="flex flex-wrap items-center gap-1.5">
        {kpi.metric !== MANUAL && (
          <Chip tone={detail?.source === 'override' ? 'warn' : 'neutral'} small>
            {detail?.source === 'override' ? t('pay.results.changed') : t('pay.results.auto')}
          </Chip>
        )}
        {kpi.trial && (
          <Chip tone="warn" small>
            {t('pay.trial')}
          </Chip>
        )}
        {detail && detail.evidence.length > 0 && (
          <span className="text-[13px] text-text-2" dir="auto">
            {f.list(detail.evidence.slice(0, 6))}
          </span>
        )}
      </span>
      {detail?.source === 'override' && detail.note && (
        <p className="m-0 text-[13px] text-text-2">{t('pay.results.why', { note: detail.note })}</p>
      )}
      {dispute && (
        <div className="flex flex-col gap-1 rounded-2xl bg-canvas p-3 text-[13px] leading-6">
          <span className="flex items-center gap-2">
            <Chip tone={DISPUTE_TONES[dispute.status]} small>
              {t(`pay.disputes.status.${dispute.status}`)}
            </Chip>
            <span className="text-text-2">{t('me.yourObjection')}</span>
          </span>
          <p className="m-0" dir="auto">
            {dispute.text}
          </p>
          {dispute.answer && (
            <p className="m-0 text-text-2" dir="auto">
              {t('me.hrAnswer', { answer: dispute.answer })}
            </p>
          )}
        </div>
      )}
      {canObject &&
        (writing ? (
          <div className="flex flex-col gap-2">
            <TextAreaField
              label={t('me.objectLabel')}
              placeholder={t('me.objectPlaceholder')}
              rows={2}
              maxLength={1000}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={!text.trim() || send.isPending}
                onClick={() =>
                  send.mutate(
                    {
                      year: data.year,
                      month: data.month,
                      password,
                      kpi: kpi.id,
                      text: text.trim(),
                    },
                    {
                      onSuccess: (next) => {
                        onChange(next);
                        setWriting(false);
                        setText('');
                        toast.success(t('me.objected'));
                      },
                      onError: () => toast.error(t('error')),
                    },
                  )
                }
              >
                {t('me.sendObjection')}
              </Button>
              <Button variant="outline" onClick={() => setWriting(false)}>
                {t('me.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="min-h-11 self-start font-semibold text-primary-text"
            onClick={() => setWriting(true)}
          >
            {t('me.object')}
          </button>
        ))}
    </li>
  );
}
