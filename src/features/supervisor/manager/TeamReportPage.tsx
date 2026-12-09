import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from '@/lib/router/searchParams';
import { Delta, type GoodWhen } from '@/components/charts/Delta';
import { FilterTabs } from '@/components/ui/Filters';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useFormat } from '@/lib/i18n/useFormat';
import {
  TEAM_REPORT_AGAINST,
  TEAM_REPORT_PERIODS,
  changeOf,
  teamReportFilterOf,
  teamReportQuery,
  type TeamReportData,
} from '../api/teamReport';
import { useDuration } from '../components/useDuration';
import { TeamReportCompare } from './TeamReportCompare';
import { TeamReportOverview } from './TeamReportOverview';

type View = 'overview' | 'compare';

/**
 * The executive manager's report on the whole team (`can_assign_supervisor`): the period's
 * numbers against another period, then either what is stuck today, the stage bottlenecks and each
 * person (overview), or the two periods side by side (`?view=compare`). The view, period and
 * compared period live in the address.
 */
export default function TeamReportPage() {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const [params, setParams] = useSearchParams();
  const filter = teamReportFilterOf(params);
  const view: View = params.get('view') === 'compare' ? 'compare' : 'overview';
  const { data } = useQuery(teamReportQuery(filter));

  const set = (key: string, value: string, fallback: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === fallback) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );

  return (
    <PageStack>
      <PageHeader
        title={t('manager.report.title')}
        subtitle={
          data &&
          t('manager.report.subtitle', {
            start: f.dateShort(data.period.start),
            end: f.dateShort(data.period.end),
            from: f.dateShort(data.compared.start),
            to: f.dateShort(data.compared.end),
          })
        }
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FilterTabs
          look="pills"
          label={t('manager.report.view.label')}
          value={view}
          onChange={(value) => set('view', value, 'overview')}
          options={(['overview', 'compare'] as const).map((value) => ({
            value,
            label: t(`manager.report.view.${value}`),
          }))}
        />
        <FilterTabs
          label={t('reports.period')}
          value={filter.period}
          onChange={(value) => set('period', value, 'month')}
          options={TEAM_REPORT_PERIODS.map((value) => ({
            value,
            label: t(`reports.periods.${value}`),
          }))}
        />
        <FilterTabs
          label={t('manager.report.against.label')}
          value={filter.against}
          onChange={(value) => set('against', value, 'previous')}
          options={TEAM_REPORT_AGAINST.map((value) => ({
            value,
            label: t(`manager.report.against.${value}`),
          }))}
        />
      </div>
      {data ? (
        <>
          <Hero data={data} />
          {view === 'compare' ? (
            <TeamReportCompare data={data} />
          ) : (
            <TeamReportOverview data={data} />
          )}
        </>
      ) : (
        <SkeletonRows rows={8} />
      )}
    </PageStack>
  );
}

/** A change between two numbers, or null when either is missing. */
/** The period's main numbers on the dark hero, each with its change against the other period. */
function Hero({ data }: { data: TeamReportData }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const duration = useDuration();
  const { numbers: now, against } = data;
  const percent = (value: number | null) =>
    value === null ? t('dash') : t('reports.percent', { n: f.number(value) });
  const tiles: {
    key: 'accepted' | 'submitted' | 'granted' | 'sameDay' | 'onTime';
    value: string;
    note: string;
    change: number | null;
    goodWhen?: GoodWhen;
    percent?: boolean;
  }[] = [
    {
      key: 'accepted',
      value: f.number(now.accepted),
      note: t('reports.stat.results', { n: f.number(now.results) }),
      change: now.accepted - against.accepted,
    },
    {
      key: 'submitted',
      value: f.number(now.submitted),
      note: t('manager.report.hero.submittedNote'),
      change: now.submitted - against.submitted,
    },
    {
      key: 'granted',
      value: f.number(now.granted),
      note: t('manager.report.hero.visasNote', {
        refused: f.number(now.refused),
        waiting: f.number(data.alerts.visas_waiting),
      }),
      change: now.granted - against.granted,
    },
    {
      key: 'sameDay',
      value: percent(now.same_day),
      note: t('manager.report.hero.sameDayNote', {
        goal: f.number(data.goals.same_day),
        median: now.median_minutes === null ? t('dash') : duration(now.median_minutes),
      }),
      change: changeOf(now.same_day, against.same_day),
      percent: true,
    },
    {
      key: 'onTime',
      value: percent(now.on_time),
      note: t('reports.stat.goal', { n: f.number(data.goals.on_time) }),
      change: changeOf(now.on_time, against.on_time),
      percent: true,
    },
  ];
  return (
    <section
      aria-label={t('manager.report.hero.label')}
      className="rounded-card bg-hero p-4 text-on-hero lg:p-6"
    >
      <dl className="m-0 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map((tile) => (
          <div
            key={tile.key}
            className="flex flex-col gap-1 rounded-card-sm bg-hero-raised px-4 py-3.5"
          >
            <dt className="text-[13px] text-on-hero-2">{t(`manager.report.hero.${tile.key}`)}</dt>
            <dd className="m-0 flex flex-wrap items-baseline gap-2">
              <span className="text-[26px] leading-none font-bold tabular-nums">{tile.value}</span>
              {tile.change !== null && (
                <Delta
                  onHero
                  change={tile.change}
                  goodWhen={tile.goodWhen ?? 'up'}
                  text={
                    tile.percent
                      ? t('reports.percent', { n: f.number(Math.abs(tile.change)) })
                      : f.number(Math.abs(tile.change))
                  }
                  label={t('manager.report.change', {
                    n: f.number(tile.change),
                    period: t(`manager.report.against.${data.compared.against}`),
                  })}
                />
              )}
            </dd>
            <dd className="m-0 text-xs leading-5 text-on-hero-2">{tile.note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
