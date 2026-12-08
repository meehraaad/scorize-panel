import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { PageStack } from '@/components/ui/PageColumns';
import { PasswordGate } from '@/components/ui/PasswordGate';
import { SectionCard } from '@/components/ui/SectionCard';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { TextAreaField } from '@/components/ui/TextField';
import { ApiError } from '@/lib/api/client';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { safeHref } from '@/lib/url';
import { Facts } from '../components/Facts';
import { MeHero } from '../components/FileSummary';
import { PayDetailsSections } from '../components/PayDetailsSections';
import { WorkOverview } from '../components/WorkOverview';
import { PayCalculation } from '../calc/PayCalculation';
import { CONTRACT_TONE, dayOf } from '../format';
import { firstDayOf, payMonth, type PayMonth } from '../pay/api';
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
        options={ME_TABS.map((value) => ({ value, label: t(`me.tab.${value}`) }))}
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
            title={t('me.tab.pay')}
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
        <MonthBody
          data={data}
          password={password}
          onChange={onChange}
          onMonth={(row) => {
            const now = payMonth(0);
            onShift(row.year * 12 + row.month - (now.year * 12 + now.month));
          }}
        />
      )}
    </div>
  );
}

function MonthBody({
  data,
  password,
  onChange,
  onMonth,
}: {
  data: MyMonth;
  password: string;
  onChange: (data: MyMonth) => void;
  onMonth: (month: PayMonth) => void;
}) {
  const user = useUser();
  return (
    <>
      <PayCalculation
        data={data}
        person={null}
        fullName={user.staff?.full_name ?? `${user.first_name} ${user.last_name}`.trim()}
        showState={false}
        onMonth={onMonth}
        kpiExtra={(kpi) => (
          <KpiObjection
            kpi={kpi}
            data={data}
            password={password}
            onChange={onChange}
            dispute={data.disputes.find((row) => row.kpi === kpi.id)}
          />
        )}
      />
      <History data={data} />
      <PayDetailsSections data={data} />
    </>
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

/** My objection to one KPI's value: its answer once sent, else «اعتراض» while the month is open to them. */
function KpiObjection({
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
  const send = useObject();
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState('');
  const canObject = data.can_object && dispute?.status !== 'open';
  if (!dispute && !canObject) return null;
  return (
    <div className="flex basis-full flex-col gap-2">
      {dispute && (
        <div className="flex flex-col gap-1 rounded-2xl bg-canvas p-3 text-small">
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
            className="min-h-tap self-start text-small font-semibold text-primary-text"
            onClick={() => setWriting(true)}
          >
            {t('me.object')}
          </button>
        ))}
    </div>
  );
}
