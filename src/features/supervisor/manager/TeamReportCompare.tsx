import { useTranslation } from 'react-i18next';
import { Delta, type GoodWhen } from '@/components/charts/Delta';
import { ReportTable } from '@/components/ui/ReportTable';
import { SectionCard } from '@/components/ui/SectionCard';
import { useFormat } from '@/lib/i18n/useFormat';
import { changeOf, type TeamReportData, type TeamReportNumbers } from '../api/teamReport';
import { MonthsChart } from '../components/ReportMain';
import { useDuration } from '../components/useDuration';

interface Metric {
  key: keyof TeamReportNumbers;
  goodWhen: GoodWhen;
  kind: 'count' | 'percent' | 'minutes';
}

const METRICS: readonly Metric[] = [
  { key: 'accepted', goodWhen: 'up', kind: 'count' },
  { key: 'submitted', goodWhen: 'up', kind: 'count' },
  { key: 'results', goodWhen: 'up', kind: 'count' },
  { key: 'granted', goodWhen: 'up', kind: 'count' },
  { key: 'refused', goodWhen: 'down', kind: 'count' },
  { key: 'same_day', goodWhen: 'up', kind: 'percent' },
  { key: 'median_minutes', goodWhen: 'down', kind: 'minutes' },
  { key: 'on_time', goodWhen: 'up', kind: 'percent' },
];

/** The two periods side by side: the main numbers, each person, and the last six months. */
export function TeamReportCompare({ data }: { data: TeamReportData }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const range = (period: { start: string; end: string }) =>
    t('manager.report.compare.range', {
      start: f.dateShort(period.start),
      end: f.dateShort(period.end),
    });
  const now = range(data.period);
  const before = range(data.compared);
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-7">
        <Numbers data={data} now={now} before={before} />
        <PeopleTable data={data} />
      </div>
      <MonthsChart months={data.months} />
    </>
  );
}

/** Each number as two dots on one line, the other period's and this one's, with the change. */
function Numbers({ data, now, before }: { data: TeamReportData; now: string; before: string }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const duration = useDuration();
  const show = (metric: Metric, value: number | null) =>
    value === null
      ? t('dash')
      : metric.kind === 'percent'
        ? t('reports.percent', { n: f.number(value) })
        : metric.kind === 'minutes'
          ? duration(value)
          : f.number(value);
  return (
    <SectionCard
      variant="panel"
      id="report-compare-numbers"
      title={t('manager.report.compare.numbers')}
      end={
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-text-2">
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2.5 rounded-full bg-text-3" />
            {before}
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2.5 rounded-full bg-primary" />
            {now}
          </span>
        </span>
      }
    >
      <ul className="m-0 flex list-none flex-col p-0">
        {METRICS.map((metric) => {
          const a = data.against[metric.key];
          const b = data.numbers[metric.key];
          const change = changeOf(b, a);
          const max = metric.kind === 'percent' ? 100 : Math.max(a ?? 0, b ?? 0, 1);
          const x = (value: number) => `${String(Math.round((value / max) * 94))}%`;
          return (
            <li
              key={metric.key}
              className="grid grid-cols-[7.5rem_minmax(0,1fr)_auto] items-center gap-3 py-2.5 shadow-[inset_0_1px_0_var(--hair)]"
            >
              <span className="text-sm font-semibold">
                {t(`manager.report.compare.metric.${metric.key}`)}
              </span>
              <span aria-hidden="true" className="relative h-5">
                <span className="absolute inset-x-0 top-2 h-1 rounded-full bg-track" />
                {a !== null && (
                  <span
                    className="absolute top-1 size-3 rounded-full bg-text-3"
                    style={{ insetInlineStart: x(a) }}
                  />
                )}
                {b !== null && (
                  <span
                    className="absolute top-0.5 size-4 rounded-full border-2 border-surface bg-primary"
                    style={{ insetInlineStart: x(b) }}
                  />
                )}
              </span>
              <span className="flex flex-col items-end gap-0.5">
                <span className="text-[15px] font-bold tabular-nums">
                  {t('manager.report.compare.pair', {
                    before: show(metric, a),
                    now: show(metric, b),
                  })}
                </span>
                {change !== null && (
                  <Delta
                    change={change}
                    goodWhen={metric.goodWhen}
                    text={show(metric, Math.abs(change))}
                    label={t('manager.report.change', {
                      n: f.number(change),
                      period: t(`manager.report.against.${data.compared.against}`),
                    })}
                  />
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}

function PeopleTable({ data }: { data: TeamReportData }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const duration = useDuration();
  const pair = (before: string, now: string) => t('manager.report.compare.pair', { before, now });
  const minutes = (value: number | null) => (value === null ? t('dash') : duration(value));
  const percent = (value: number | null) =>
    value === null ? t('dash') : t('reports.percent', { n: f.number(value) });
  return (
    <SectionCard
      variant="panel"
      id="report-compare-people"
      title={t('manager.report.compare.people')}
    >
      <ReportTable
        labelledBy="report-compare-people"
        columns={[
          t('manager.report.compare.column.name'),
          t('manager.report.people.accepted'),
          t('manager.report.people.reply'),
          t('manager.report.compare.column.onTime'),
        ]}
        rows={data.people.map((person) => ({
          key: String(person.id),
          cells: [
            <span key="name" className="font-semibold whitespace-nowrap">
              {person.name}
            </span>,
            pair(f.number(person.against.accepted), f.number(person.now.accepted)),
            pair(minutes(person.against.median_minutes), minutes(person.now.median_minutes)),
            pair(percent(person.against.on_time), percent(person.now.on_time)),
          ],
        }))}
      />
    </SectionCard>
  );
}
