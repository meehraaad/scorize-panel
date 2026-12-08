import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { ProgressBar } from '@/components/ui/Progress';
import { useFormat } from '@/lib/i18n/useFormat';
import type { MyKpi } from '../me/api';
import { hrPath, planPath } from '../paths';
import { firstDayOf, type PayMonth } from '../pay/api';
import type { StaffPayMonth } from '../profileApi';

const SOURCE_TONE: Record<'auto' | 'manual' | 'override', ChipTone> = {
  auto: 'info',
  manual: 'neutral',
  override: 'warn',
};
const DISPUTE_TONE: Record<string, ChipTone> = {
  open: 'warn',
  accepted: 'good',
  rejected: 'danger',
};

const monthNumber = ({ year, month }: PayMonth) => year * 12 + month - 1;

/**
 * HR's «عملکرد و KPI» of one person (canvas StaffKpi): the month's score against the months
 * before, each KPI's value, where it came from and its target and weight, corrections, the month's
 * rewards and deductions and the person's objections. Everything from the pay tab's month (pay's
 * key); the money is an estimate until the month is shown to staff.
 */
export function KpiTab({
  data,
  month,
  shift,
  onShift,
  position,
}: {
  data: StaffPayMonth;
  month: PayMonth;
  shift: number;
  onShift: (nextShift: number) => void;
  position: { id: number; name: string } | null;
}) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const pct = (value: number) => t('me.percent', { n: f.number(Math.round(value)) });
  const previous = data.history.at(-1);
  const delta =
    data.score !== null && previous && monthNumber(previous) === monthNumber(month) - 1
      ? Math.round(data.score - previous.score)
      : null;
  const counted = data.lines.filter((line) => !line.trial && line.amount !== 0);
  const total = counted.reduce((sum, line) => sum + line.amount, 0);
  const shown = data.closed || data.final;
  const signed = (amount: number) =>
    `${amount > 0 ? '+' : amount < 0 ? '−' : ''}${f.number(Math.abs(amount))}`;
  const bars = [
    ...data.history.slice(-5),
    ...(data.score !== null ? [{ ...month, score: data.score }] : []),
  ];
  const kpis = data.kpis;
  const names = new Map(data.kpis.map((kpi) => [kpi.id, kpi.name]));
  const corrected = kpis.filter((kpi) => kpi.detail?.source === 'override' && kpi.detail.note);

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <IconButton
            icon="chevronStart"
            aria-label={t('pay.previous')}
            onClick={() => onShift(shift - 1)}
          />
          <span className="min-w-32 text-center text-sm font-bold" aria-live="polite">
            {f.monthYear(firstDayOf(month))}
          </span>
          <IconButton
            icon="chevronEnd"
            aria-label={t('pay.next')}
            disabled={shift >= 0}
            onClick={() => onShift(shift + 1)}
          />
        </div>
        {position && (
          <span className="text-small text-text-2">
            {t('kpiTab.plan', { name: position.name })}
            {' · '}
            <Link
              to={planPath(`position:${String(position.id)}`)}
              className="font-semibold text-primary-text"
            >
              {t('kpiTab.editPlan')}
            </Link>
          </span>
        )}
      </div>

      {!data.worked || kpis.length === 0 ? (
        <EmptyState variant="card" title={t('kpiTab.none')}>
          {t('kpiTab.noneHint')}
        </EmptyState>
      ) : (
        <>
          <section
            aria-label={t('kpiTab.score')}
            className="flex flex-col gap-5 rounded-card-sm bg-surface p-5 shadow-panel sm:flex-row sm:items-end sm:justify-between lg:rounded-card lg:px-7 lg:py-6"
          >
            <div className="flex flex-col gap-1">
              <span className="text-small text-text-2">
                {t(shift === 0 ? 'kpiTab.scoreSoFar' : 'kpiTab.scoreOf', {
                  month: f.month(firstDayOf(month)),
                })}
              </span>
              <span className="text-[40px] leading-none font-extrabold tabular-nums">
                {data.score === null ? '—' : f.number(Math.round(data.score))}
                {data.score !== null && (
                  <span className="text-section font-semibold text-text-2"> / {f.number(100)}</span>
                )}
              </span>
              <span className="text-small text-text-2">
                {[
                  delta !== null &&
                    previous &&
                    t('kpiTab.delta', {
                      n: signed(delta),
                      month: f.month(firstDayOf(previous)),
                    }),
                  counted.length > 0 &&
                    t(shown ? 'kpiTab.money' : 'kpiTab.moneyAbout', {
                      amount: t('toman', { amount: signed(total) }),
                    }),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
            {bars.length > 1 && (
              <ol
                aria-label={t('kpiTab.months')}
                className="m-0 flex h-28 list-none items-end gap-2 p-0 sm:gap-3"
              >
                {bars.map((bar) => {
                  const current = monthNumber(bar) === monthNumber(month);
                  return (
                    <li
                      key={monthNumber(bar)}
                      className="flex h-full w-9 flex-col items-center justify-end gap-1"
                    >
                      <span className="text-caption font-semibold tabular-nums">
                        {f.number(Math.round(bar.score))}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`w-full rounded-md ${current ? 'bg-primary' : 'bg-tint'}`}
                        style={{
                          height: `${String(Math.max(4, Math.min(bar.score, 100) * 0.7))}%`,
                        }}
                      />
                      <span className="text-caption text-text-2">{f.month(firstDayOf(bar))}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5">
            <section
              aria-labelledby="kpi-list"
              className="flex min-w-0 flex-col gap-2 rounded-card-sm bg-surface p-5 shadow-panel lg:rounded-card lg:px-7 lg:py-6"
            >
              <h2 id="kpi-list" className="m-0 text-section font-bold">
                {t('kpiTab.kpis')}
              </h2>
              <ul className="m-0 flex list-none flex-col p-0">
                {kpis.map((kpi) => (
                  <KpiRow key={kpi.id} kpi={kpi} pct={pct} />
                ))}
              </ul>
              {corrected.map((kpi) => (
                <p key={kpi.id} className="m-0 rounded-xl bg-canvas px-4 py-3 text-small">
                  {t('kpiTab.corrected', {
                    name: kpi.name,
                    from: f.number(kpi.detail?.measured ?? 0),
                    to: f.number(kpi.detail?.value ?? 0),
                    note: kpi.detail?.note ?? '',
                  })}
                </p>
              ))}
            </section>

            <aside className="flex flex-col gap-4 rounded-card-sm bg-surface p-5 shadow-panel lg:rounded-card lg:px-6">
              <h2 className="m-0 text-section font-bold">{t('kpiTab.lines')}</h2>
              {data.lines.length === 0 ? (
                <p className="m-0 text-small text-text-2">{t('kpiTab.noLines')}</p>
              ) : (
                <dl className="m-0 flex flex-col">
                  {data.lines
                    .filter((line) => line.amount !== 0)
                    .map((line, index) => (
                      <div
                        key={`${line.label}-${String(index)}`}
                        className="flex items-baseline justify-between gap-3 border-t border-hair py-2.5 first:border-t-0"
                      >
                        <dt className="text-small">
                          {line.label}
                          {line.trial && <span className="text-text-2"> · {t('pay.trial')}</span>}
                        </dt>
                        <dd
                          className={`m-0 font-semibold tabular-nums ${
                            line.trial
                              ? 'text-text-2'
                              : line.amount > 0
                                ? 'text-good'
                                : 'text-danger'
                          }`}
                        >
                          <bdi dir="ltr">{signed(line.amount)}</bdi>
                        </dd>
                      </div>
                    ))}
                  <div className="flex items-baseline justify-between gap-3 border-t border-hair py-2.5">
                    <dt className="font-bold">{t('kpiTab.total')}</dt>
                    <dd className="m-0 font-bold tabular-nums">
                      <bdi dir="ltr">{signed(total)}</bdi>
                    </dd>
                  </div>
                </dl>
              )}

              <h2 className="m-0 border-t border-hair pt-4 text-section font-bold">
                {t('kpiTab.disputes')}
              </h2>
              {data.disputes.length === 0 ? (
                <p className="m-0 text-small text-text-2">{t('kpiTab.noDisputes')}</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-3 p-0">
                  {data.disputes.map((dispute) => (
                    <li key={dispute.id} className="flex flex-col gap-1.5 rounded-xl bg-canvas p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-small font-semibold">
                          {names.get(dispute.kpi) ?? ''} · {f.month(firstDayOf(month))}
                        </span>
                        <Chip tone={DISPUTE_TONE[dispute.status] ?? 'neutral'} small>
                          {t(`kpiTab.dispute.${dispute.status}`)}
                        </Chip>
                      </div>
                      <p className="m-0 text-small text-text-2">«{dispute.text}»</p>
                      {dispute.status === 'accepted' &&
                        dispute.value !== null &&
                        dispute.new_value !== null && (
                          <p className="m-0 text-small">
                            {t('kpiTab.raised', {
                              from: f.number(dispute.value),
                              to: f.number(dispute.new_value),
                            })}
                          </p>
                        )}
                      {dispute.answer && <p className="m-0 text-small">{dispute.answer}</p>}
                      {dispute.status === 'open' && (
                        <Link
                          to={hrPath('settings/results')}
                          className="text-small font-semibold text-primary-text"
                        >
                          {t('kpiTab.answer')}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

function KpiRow({ kpi, pct }: { kpi: MyKpi; pct: (value: number) => string }) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const value = (n: number) => `${f.number(n)} ${kpi.unit}`.trim();
  const part = kpi.detail?.part ?? null;
  return (
    <li className="flex flex-col gap-2 border-t border-hair py-3.5 first:border-t-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{kpi.name}</span>
        {kpi.detail && (
          <Chip tone={SOURCE_TONE[kpi.detail.source]} small>
            {t(`kpiTab.source.${kpi.detail.source}`)}
          </Chip>
        )}
        {kpi.trial && (
          <Chip tone="warn" small>
            {t('pay.trial')}
          </Chip>
        )}
        <span className="ms-auto">
          {part === null ? (
            <Chip tone="neutral" small>
              {t('calc.noValue')}
            </Chip>
          ) : part >= 100 ? (
            <Chip tone="good" small>
              {t('kpiTab.reached')}
            </Chip>
          ) : (
            <Chip tone="primary" small>
              {pct(part)}
            </Chip>
          )}
        </span>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-[22px] leading-7 font-bold tabular-nums">
          {kpi.detail ? f.number(kpi.detail.value) : '—'}
        </span>
        <span className="text-small text-text-2">
          {kpi.weight > 0
            ? t(kpi.direction === 'lower' ? 'kpiTab.targetAtMost' : 'kpiTab.target', {
                target: value(kpi.target),
                weight: f.number(kpi.weight),
              })
            : t('kpiTab.measured')}
        </span>
      </div>
      {kpi.weight > 0 && (
        <ProgressBar
          value={Math.min(part ?? 0, 100)}
          size="sm"
          tone={part !== null && part >= 100 ? 'good' : 'primary'}
        />
      )}
    </li>
  );
}
