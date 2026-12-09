import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSearchParams } from '@/lib/router/searchParams';
import { Avatar } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { useFormat } from '@/lib/i18n/useFormat';
import {
  SERVICE_REPORT_PERIODS,
  servicesReportPeriodOf,
  servicesReportQuery,
  type OwnerNumbers,
  type ResponseNumbers,
} from './api';
import { teamLabel } from './contracts/load';
import { contractsLanePath, teamPersonPath } from './paths';

const MINUTES_IN_HOUR = 60;
/** The board's median colours: green up to 3 hours, amber up to 6, red above. */
const QUICK_MINUTES = 3 * MINUTES_IN_HOUR;
const LATE_MINUTES = 6 * MINUTES_IN_HOUR;

const medianTone = (minutes: number | null, onHero = false) => {
  if (minutes === null) return onHero ? 'text-on-hero-2' : 'text-text-2';
  if (minutes > LATE_MINUTES) return onHero ? 'text-hero-danger' : 'text-danger';
  if (minutes > QUICK_MINUTES) return onHero ? 'text-hero-current' : 'text-warn';
  return onHero ? 'text-live' : 'text-good';
};

function useMinutes() {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  return (minutes: number | null) =>
    minutes === null
      ? t('dash')
      : minutes < MINUTES_IN_HOUR
        ? t('servicesReport.minutes', { n: f.number(minutes) })
        : t('servicesReport.hours', {
            n: f.number(Math.round((minutes / MINUTES_IN_HOUR) * 10) / 10),
          });
}

/**
 * «وضعیت خدمت‌ها» (ServiceStatus.dc.html): how soon customers are answered in each service's
 * conversation, over `?period=`, for everyone, per team and per owner. A team card filters the
 * owners (`?team=`). Managers see every service.
 */
export default function ServicesReportPage() {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const minutes = useMinutes();
  const [params, setParams] = useSearchParams();
  const period = servicesReportPeriodOf(params);
  const team = params.get('team');
  const { data, isPlaceholderData } = useQuery(servicesReportQuery(period));

  const update = (patch: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(patch)) {
          if (value === null) next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace: true, preventScrollReset: true },
    );

  const header = (
    <PageHeader
      title={t('servicesReport.title')}
      subtitle={t('servicesReport.subtitle')}
      actions={
        <FilterTabs
          label={t('servicesReport.period')}
          look="pills"
          value={period}
          onChange={(value) => update({ period: value === 'month' ? null : value })}
          options={SERVICE_REPORT_PERIODS.map((value) => ({
            value,
            label: t(`servicesReport.periods.${value}`),
          }))}
        />
      }
    />
  );
  if (!data)
    return (
      <PageStack>
        {header}
        <SkeletonRows rows={6} />
      </PageStack>
    );

  const { total } = data;
  const unowned = data.owners.find((row) => row.id === null);
  const teams = data.teams.filter(
    (row): row is ResponseNumbers & { team: string } => row.team !== null,
  );
  const picked = teams.some((row) => row.team === team) ? team : null;
  const owners = data.owners
    .filter((row) => (picked ? row.id !== null && row.team === picked : true))
    .sort((a, b) => b.waiting - a.waiting);
  const slowShare = total.answered ? Math.round((total.slow / total.answered) * 100) : 0;
  const tiles = [
    {
      key: 'services' as const,
      value: f.number(total.services),
      tone: 'text-on-hero',
      note: t('servicesReport.tiles.unowned', { n: f.number(unowned?.services ?? 0) }),
    },
    {
      key: 'waiting' as const,
      value: f.number(total.waiting),
      tone: total.waiting ? 'text-hero-danger' : 'text-on-hero',
      note: t('servicesReport.tiles.waitingNote'),
    },
    {
      key: 'median' as const,
      value: minutes(total.median_minutes),
      tone: medianTone(total.median_minutes, true),
      note: t('servicesReport.tiles.answered', { n: f.number(total.answered) }),
    },
    {
      key: 'slow' as const,
      value: t('servicesReport.tiles.pct', { n: f.number(slowShare) }),
      tone: total.slow ? 'text-hero-current' : 'text-on-hero',
      note: t('servicesReport.tiles.slowNote', { n: f.number(total.slow) }),
    },
  ];

  return (
    <PageStack>
      {header}
      <div aria-busy={isPlaceholderData} className="contents">
        <section
          aria-label={t('servicesReport.tiles.label')}
          className="grid grid-cols-2 gap-2.5 rounded-card-sm bg-hero p-4 text-on-hero shadow-hero lg:grid-cols-4 lg:gap-3 lg:rounded-card lg:p-6"
        >
          {tiles.map((tile) => (
            <div
              key={tile.key}
              className="flex flex-col gap-0.5 rounded-2xl bg-hero-raised px-4 py-3"
            >
              <span className="text-label text-on-hero-2">
                {t(`servicesReport.tiles.${tile.key}`)}
              </span>
              <span className={`text-title leading-tight font-extrabold tabular-nums ${tile.tone}`}>
                {tile.value}
              </span>
              <span className="text-label text-on-hero-2">{tile.note}</span>
            </div>
          ))}
        </section>

        {teams.length > 0 && (
          <section
            aria-label={t('servicesReport.teams')}
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(260px,1fr))] lg:gap-3"
          >
            {teams.map((row) => (
              <TeamCard
                key={row.team}
                row={row}
                on={picked === row.team}
                onPick={() => update({ team: picked === row.team ? null : row.team })}
              />
            ))}
          </section>
        )}

        <section className="flex flex-col gap-2 rounded-card-sm bg-surface py-4 shadow-panel lg:rounded-card lg:py-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 lg:px-6">
            <h2 id="report-owners" className="m-0 flex-1 text-[17px] font-bold">
              {picked
                ? t('servicesReport.ownersOf', { team: teamLabel(t, picked) })
                : t('servicesReport.owners')}
            </h2>
            <span className="text-label text-text-2">{t('servicesReport.mostWaiting')}</span>
          </div>
          {owners.length === 0 ? (
            <EmptyState variant="inset" icon="chart">
              {t('servicesReport.empty')}
            </EmptyState>
          ) : (
            <OwnersTable rows={owners} />
          )}
          <p className="m-0 px-4 text-label text-text-2 lg:px-6">
            {t('servicesReport.hint', { days: f.number(data.days) })}
          </p>
        </section>
      </div>
    </PageStack>
  );
}

function TeamCard({
  row,
  on,
  onPick,
}: {
  row: ResponseNumbers & { team: string };
  on: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const minutes = useMinutes();
  const onTime = row.answered - row.slow;
  const share = (n: number) => `${String(row.answered ? (n / row.answered) * 100 : 0)}%`;
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPick}
      className={`flex flex-col gap-2.5 rounded-card-sm bg-surface px-4 py-4 text-start text-text shadow-panel hover:bg-canvas lg:px-5 ${
        on ? 'outline-[1.5px] -outline-offset-[1.5px] outline-primary outline-solid' : ''
      }`}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className="text-[16px] font-bold">{teamLabel(t, row.team)}</span>
        <span className="text-label text-text-2">
          {t('servicesReport.servicesN', { n: f.number(row.services) })}
        </span>
      </span>
      <span className="flex items-baseline gap-1.5">
        <span
          className={`text-[24px] leading-tight font-extrabold tabular-nums ${medianTone(row.median_minutes)}`}
        >
          {minutes(row.median_minutes)}
        </span>
        <span className="text-label text-text-2">{t('servicesReport.median')}</span>
      </span>
      <span
        role="img"
        aria-label={t('servicesReport.barAria', {
          onTime: f.number(onTime),
          late: f.number(row.slow),
        })}
        className="flex h-2 w-full overflow-hidden rounded-full bg-canvas"
      >
        <span className="bg-good" style={{ inlineSize: share(onTime) }} />
        <span className="bg-danger" style={{ inlineSize: share(row.slow) }} />
      </span>
      <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-label">
        <span className="text-text-2">
          {t('servicesReport.answeredN', { n: f.number(row.answered) })}
        </span>
        <span className={row.slow ? 'font-semibold text-danger' : 'text-text-2'}>
          {t('servicesReport.slowN', { n: f.number(row.slow) })}
        </span>
        <span className={row.waiting ? 'font-semibold text-warn' : 'text-text-2'}>
          {t('servicesReport.waitingN', { n: f.number(row.waiting) })}
        </span>
      </span>
    </button>
  );
}

function OwnersTable({ rows }: { rows: OwnerNumbers[] }) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const minutes = useMinutes();
  const columns = ['services', 'waiting', 'answered', 'median', 'slow'] as const;
  return (
    <div
      className="relative overflow-x-auto"
      tabIndex={0}
      role="region"
      aria-labelledby="report-owners"
    >
      <table className="w-full min-w-[720px] border-collapse text-sm tabular-nums">
        <thead className="text-label text-text-2">
          <tr>
            <th scope="col" className="px-4 py-2 text-start font-semibold lg:ps-6">
              {t('servicesReport.owner')}
            </th>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-3 py-2 text-start font-semibold">
                {t(`servicesReport.${column}`)}
              </th>
            ))}
            <th scope="col" className="px-4 py-2 lg:pe-6">
              <span className="sr-only">{t('servicesReport.action')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const nobody = row.id === null;
            const name = row.name ?? t('servicesReport.noOwner');
            return (
              <tr
                key={row.id ?? 'none'}
                className={`shadow-[inset_0_1px_0_var(--hair)] ${nobody ? 'bg-warn-tint' : ''}`}
              >
                <th scope="row" className="px-4 py-2.5 text-start font-semibold lg:ps-6">
                  <span className="flex items-center gap-2.5">
                    {nobody ? (
                      <span
                        aria-hidden="true"
                        className="flex size-9 flex-none items-center justify-center rounded-full bg-warn-tint text-sm font-bold text-warn shadow-[inset_0_0_0_1px_var(--warn)]"
                      >
                        {t('servicesReport.nobodyMark')}
                      </span>
                    ) : (
                      <Avatar name={name} size="sm" />
                    )}
                    <span className="flex min-w-0 flex-col">
                      <span>{name}</span>
                      <span className="text-label font-normal text-text-2">
                        {nobody ? t('servicesReport.nobodyYet') : teamLabel(t, row.team)}
                      </span>
                    </span>
                  </span>
                </th>
                <td className="px-3 py-2.5">{f.number(row.services)}</td>
                <td className={`px-3 py-2.5 font-bold ${row.waiting ? 'text-danger' : ''}`}>
                  {f.number(row.waiting)}
                </td>
                <td className="px-3 py-2.5">{nobody ? t('dash') : f.number(row.answered)}</td>
                <td className={`px-3 py-2.5 font-bold ${medianTone(row.median_minutes)}`}>
                  {minutes(row.median_minutes)}
                </td>
                <td className={`px-3 py-2.5 ${row.slow ? 'text-danger' : ''}`}>
                  {nobody ? t('dash') : f.number(row.slow)}
                </td>
                <td className="px-4 py-2.5 text-end lg:pe-6">
                  <Link
                    to={row.id === null ? contractsLanePath('unowned') : teamPersonPath(row.id)}
                    className="inline-flex min-h-tap items-center text-small font-semibold whitespace-nowrap text-primary-text hover:underline"
                  >
                    {nobody ? t('servicesReport.pickOwner') : t('servicesReport.theirLoad')}
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
