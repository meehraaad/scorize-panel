import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from '@/lib/router/searchParams';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { SelectField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { PasswordGate } from '@/components/ui/PasswordGate';
import { SectionCard } from '@/components/ui/SectionCard';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { TextAreaField } from '@/components/ui/TextField';
import { ApiError } from '@/lib/api/client';
import { useUser } from '@/lib/auth/session';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { PayDetailsSections } from '../components/PayDetailsSections';
import { PayCalculation } from '../calc/PayCalculation';
import type { CalcExtras } from '../calc/model';
import { firstDayOf, payMonth, type PayMonth } from '../pay/api';
import { DISPUTE_TONES } from '../pay/disputeTones';
import { MonthBar } from '../pay/components/MonthBar';
import { mySummaryQuery } from '../profileApi';
import { useMyMonth, useObject, type MyDispute, type MyKpi, type MyMonth } from './api';
import { useMeUnlock } from './unlockContext';

const monthNumber = ({ year, month }: PayMonth) => year * 12 + month;

/** The month in the address (`?year=1405&month=8`) as a shift from this one (never later). */
function shiftOf(params: URLSearchParams) {
  const year = Number(params.get('year'));
  const month = Number(params.get('month'));
  if (!year || !month || month < 1 || month > 12) return 0;
  return Math.min(monthNumber({ year, month }) - monthNumber(payMonth(0)), 0);
}

/**
 * «حقوق و محاسبه» (artboard «من · حقوق و محاسبه»): my month's calculation, read with my password
 * on every visit (Django checks it each time). The password typed once in «من» is sent again for
 * another month. Beside it: objecting to a number (open, closed, or not yet open) and how to raise
 * this month's score.
 */
export default function PayPage() {
  const { t } = useTranslation('hr');
  const unlock = useMyMonth();
  const kept = useMeUnlock();
  const [params, setParams] = useSearchParams();
  const shift = shiftOf(params);
  const [opened, setOpened] = useState<{ data: MyMonth; shift: number } | null>(null);
  const toShift = (next: number) => {
    const month = payMonth(next);
    setParams(next === 0 ? {} : { year: String(month.year), month: String(month.month) }, {
      replace: true,
    });
  };
  // The month last asked for, so the password kept below doesn't read it a second time
  const asked = useRef<number | null>(null);
  // Each read's number: only the latest one's answer is shown (quick clicks answer out of order)
  const reads = useRef(0);
  const open = (password: string, next: number) => {
    asked.current = next;
    const read = ++reads.current;
    // A promise, not mutate's callbacks: those are dropped when the page remounts mid-read
    unlock.mutateAsync({ password, ...payMonth(next) }).then(
      (data) => {
        if (read !== reads.current) return;
        kept.setPassword(password);
        setOpened({ data, shift: next });
      },
      (error: unknown) => {
        if (read !== reads.current) return;
        if (!opened && error instanceof ApiError && error.status === 400) kept.setPassword(null);
        if (opened || !(error instanceof ApiError && [400, 409, 429].includes(error.status)))
          toast.error(t('error'));
        if (opened) {
          // Back to the month on screen, so its arrows work again (and the same one can be retried)
          asked.current = opened.shift;
          toShift(opened.shift);
        }
      },
    );
  };
  // Opened before in «من» (or the month in the address changed): read it with the same password
  useEffect(() => {
    if (kept.password && asked.current !== shift) {
      open(kept.password, shift);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the month or password changes
  }, [shift, kept.password]);

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      {/* The password gate has its own heading */}
      {opened && kept.password && <h1 className="sr-only">{t('me.tab.pay')}</h1>}
      {!opened || !kept.password ? (
        kept.password && unlock.isPending ? (
          <Card className="p-5">
            <SkeletonRows rows={4} />
          </Card>
        ) : (
          <PasswordGate
            id="me-lock"
            title={t('me.tab.pay')}
            subtitle={t('me.lockHint')}
            submit={t('me.unlock')}
            pending={unlock.isPending}
            error={unlock.error}
            onSubmit={(password) => open(password, shift)}
          />
        )
      ) : (
        <Opened
          data={opened.data}
          shift={opened.shift}
          pending={unlock.isPending}
          password={kept.password}
          onShift={toShift}
          onChange={(data) => setOpened({ ...opened, data })}
        />
      )}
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
      <MonthBar month={data} shift={shift} onShift={onShift} latest={0}>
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
      ) : !data.worked && data.kpis.length === 0 ? (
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
      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
        <DisputeCard data={data} password={password} onChange={onChange} />
        <RaiseCard />
      </div>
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

/**
 * «عددی درست نیست؟»: when this month's numbers can be objected to, in words (open until a day,
 * over, or opening once the month is shown), and «اعتراض به <ماه>» to pick the number.
 */
function DisputeCard({
  data,
  password,
  onChange,
}: {
  data: MyMonth & CalcExtras;
  password: string;
  onChange: (data: MyMonth) => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const month = f.month(firstDayOf(data));
  const days = data.objection_days ?? null;
  const taken = new Set(data.disputes.filter((row) => row.status === 'open').map((row) => row.kpi));
  const free = data.kpis.filter((kpi) => !taken.has(kpi.id) && (kpi.weight > 0 || kpi.trial));
  const state = data.can_object
    ? t('me.dispute.open', { month, date: data.disputes_until ? f.date(data.disputes_until) : '' })
    : data.final || data.closed
      ? t('me.dispute.over', { month })
      : t('me.dispute.later', { month, n: days === null ? '' : f.number(days) });
  return (
    <SectionCard id="me-dispute" variant="panel" title={t('me.dispute.title')}>
      {days !== null && (
        <p className="m-0 text-small text-text-2">{t('me.dispute.rule', { n: f.number(days) })}</p>
      )}
      <p className="m-0 text-small font-medium">{state}</p>
      {data.can_object && free.length > 0 && (
        <Button variant="outline" className="self-start" onClick={() => setOpen(true)}>
          {t('me.dispute.action', { month })}
        </Button>
      )}
      {open && (
        <ObjectDialog
          data={data}
          kpis={free}
          password={password}
          onClose={() => setOpen(false)}
          onChange={onChange}
        />
      )}
    </SectionCard>
  );
}

function ObjectDialog({
  data,
  kpis,
  password,
  onClose,
  onChange,
}: {
  data: MyMonth;
  kpis: MyKpi[];
  password: string;
  onClose: () => void;
  onChange: (data: MyMonth) => void;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const send = useObject();
  const [kpi, setKpi] = useState(String(kpis[0]?.id ?? ''));
  const [text, setText] = useState('');
  const submit = () =>
    send.mutate(
      { year: data.year, month: data.month, password, kpi: Number(kpi), text: text.trim() },
      {
        onSuccess: (next) => {
          onChange(next);
          onClose();
          toast.success(t('me.objected'));
        },
        onError: (error) =>
          toast.error(
            error instanceof ApiError &&
              error.status === 409 &&
              (error.body as { code?: unknown } | null)?.code === 'closed'
              ? t('me.dispute.closedNow')
              : t('error'),
          ),
      },
    );
  return (
    <Dialog
      open
      guard={text.trim() !== ''}
      onClose={onClose}
      title={t('me.dispute.action', { month: f.month(firstDayOf(data)) })}
      closeLabel={t('me.cancel')}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button disabled={!kpi || !text.trim() || send.isPending} onClick={submit}>
            {t('me.sendObjection')}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t('me.cancel')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <SelectField
          label={t('me.dispute.which')}
          options={kpis.map((row) => ({
            value: String(row.id),
            label: row.detail
              ? `${row.name}: ${f.number(row.detail.value)} ${row.unit}`.trim()
              : row.name,
          }))}
          value={kpi}
          onChange={setKpi}
        />
        <TextAreaField
          label={t('me.objectLabel')}
          placeholder={t('me.objectPlaceholder')}
          rows={3}
          maxLength={1000}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
    </Dialog>
  );
}

/** «برای <ماه>»: this month so far and what one more unit of the weakest KPI is worth (real math). */
function RaiseCard() {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { data } = useQuery(mySummaryQuery);
  const lift = data?.raise;
  if (!data || !lift) return null;
  const unit = (n: number) => `${f.number(n)} ${lift.unit}`.trim();
  return (
    <SectionCard
      id="me-raise"
      variant="panel"
      title={t('me.raise.title', { month: f.month(firstDayOf(data)) })}
    >
      <p className="m-0 text-small font-medium">
        {t('me.raise.now', { name: lift.name, value: unit(lift.value), target: unit(lift.target) })}
      </p>
      {lift.per_unit && (
        <p className="m-0 text-small text-text-2">
          {t(lift.per_unit.money > 0 ? 'me.raise.perUnitMoney' : 'me.raise.perUnit', {
            unit: lift.unit || t('me.raise.oneMore'),
            points: f.number(lift.per_unit.points),
            amount: t('toman', { amount: f.number(lift.per_unit.money) }),
          })}
        </p>
      )}
    </SectionCard>
  );
}
