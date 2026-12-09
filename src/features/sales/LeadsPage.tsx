import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from '@/lib/router/searchParams';
import { Button } from '@/components/ui/Button';
import { TogglePill, SelectField } from '@/components/ui/Choices';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs, SearchField } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pager } from '@/components/ui/Pager';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { StatGrid } from '@/components/ui/StatGrid';
import { useFormat } from '@/lib/i18n/useFormat';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { renamedSource, salesSourcesQuery, sourceTree, type SystemSource } from '@/lib/leads/api';
import { FIRST_CALL_TARGET_MINUTES, SCORE_BANDS, SOURCES, type LeadSource } from '@/lib/sales/api';
import { pagesOf } from '@/lib/api/page';
import {
  LEAD_FILTERS,
  leadDetailsQuery,
  leadFilterOf,
  leadsQuery,
  tagsQuery,
  type LeadFilter,
  type LeadQuery,
  type LeadsData,
} from './api';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { hasPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { MANAGER_PERMISSION } from './api/managerPermission';
import { BulkBar } from './components/BulkBar';
import { useSalesFormat } from './format';
import { LeadTable } from './components/LeadTable';
import { NewLeadDialog } from './components/NewLeadDialog';

type ModeFilter = 'all' | 'in_person' | 'online';
const MODE_FILTERS: readonly ModeFilter[] = ['all', 'in_person', 'online'];

/**
 * Every lead of the seller, by stage, with its score and next follow-up; a sales manager's are
 * everyone's, each naming its seller, with a seller filter. Canvas "لیدها".
 */
export default function LeadsPage() {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const [params, setParams] = useSearchParams();
  const stage = leadFilterOf(params.get('stage'));
  // In the address like the stage, so coming back from a customer keeps it.
  const uncalled = params.get('uncalled') === '1';
  // Starts as `firstLeadQuery`, which the route prefetches.
  const [source, setSource] = useState<LeadQuery['source']>('all');
  const teamSources = useQuery(salesSourcesQuery);
  const [band, setBand] = useState<LeadQuery['band']>('all');
  const [overdue, setOverdue] = useState(false);
  const [noFollowUp, setNoFollowUp] = useState(false);
  const [tag, setTag] = useState<number | null>(null);
  const [seller, setSeller] = useState<number | 'none' | null>(null);
  // With the source on bought consultations: in person or not, and the type.
  const [mode, setMode] = useState<ModeFilter>('all');
  const [consultationType, setConsultationType] = useState<number | null>(null);
  // Under the source: what its leads were for («ارزیابی رایگان» of «فرم سایت یا وبینار»).
  const [detail, setDetail] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const query: LeadQuery = {
    stage,
    source,
    band,
    overdue,
    tag,
    search: useDebouncedValue(search.trim()),
    page,
    // Absent unless chosen: the first page stays the one the route prefetched.
    ...(seller === null ? {} : { seller }),
    ...(noFollowUp ? { noFollowUp } : {}),
    ...(uncalled ? { uncalled } : {}),
    ...(mode === 'all' ? {} : { consultation: mode }),
    ...(consultationType === null ? {} : { consultationType }),
    ...(detail === null ? {} : { detail }),
  };
  const { data, isPending, isPlaceholderData } = useQuery(leadsQuery(query));
  const tagsOn = data?.supports.tags === true;
  // A sales manager puts selected leads under another source (an active team source, sub-sources
  // under their category), or back under their own system source.
  const manager = hasPermission(useUser(), MANAGER_PERMISSION) && ON_SERVER.leadSourceSettings;
  const moveTargets =
    manager && teamSources.data
      ? [
          { value: '', label: t('leads.bulk.ownSource') },
          ...sourceTree(teamSources.data.filter((row) => !row.system && row.active)).map(
            ({ row, depth }) => ({
              value: row.code,
              label: depth ? t('leads.subSource', { name: row.name }) : row.name,
            }),
          ),
        ]
      : undefined;
  const { data: tags } = useQuery({ ...tagsQuery, enabled: tagsOn });
  // Asked for only once a source is picked, on a server that has them.
  const { data: details } = useQuery({
    ...leadDetailsQuery(source, seller),
    enabled: source !== 'all' && data?.supports.details === true,
  });

  // Any filter change starts again at page 1 with nothing selected.
  const refilter =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
      setSelected(new Set());
    };
  const setStage = refilter((value: LeadFilter) =>
    setParams(
      (current) => {
        if (value === 'all') current.delete('stage');
        else current.set('stage', value);
        return current;
      },
      { replace: true },
    ),
  );
  const setUncalled = refilter((value: boolean) =>
    setParams(
      (current) => {
        if (value) current.set('uncalled', '1');
        else current.delete('uncalled');
        return current;
      },
      { replace: true },
    ),
  );
  const openNew = params.get('new') === '1';
  const setOpenNew = (open: boolean) =>
    setParams(
      (current) => {
        if (open) current.set('new', '1');
        else current.delete('new');
        return current;
      },
      { replace: true },
    );

  const pages = pagesOf(data);
  const typeOptions = (data?.consultation_types ?? []).filter(
    (item) => mode === 'all' || item.mode === mode,
  );
  const consulted = source === 'consultation' && data?.supports.consultations === true;
  const chooseSource = refilter((value: LeadQuery['source']) => {
    setSource(value);
    setDetail(null);
    if (value !== 'consultation') {
      setMode('all');
      setConsultationType(null);
    }
  });
  const chooseMode = refilter((value: ModeFilter) => {
    setMode(value);
    // A type of the other mode would find nobody.
    const kept = data?.consultation_types?.find((item) => item.id === consultationType);
    if (kept && value !== 'all' && kept.mode !== value) setConsultationType(null);
  });

  return (
    <PageStack>
      <PageHeader
        title={t('leads.title')}
        subtitle={data ? t('leads.subtitle', { n: f.number(data.counts.all) }) : undefined}
        actions={
          <Button onClick={() => setOpenNew(true)}>
            <Icon name="plus" size={18} />
            {t('leads.add')}
          </Button>
        }
      />
      {data && (
        <LeadStats
          stats={data.stats}
          onShowUncalled={
            data.supports.uncalled && !uncalled && data.stats.uncalled
              ? () => setUncalled(true)
              : undefined
          }
        />
      )}

      <section aria-label={t('leads.list')} className="flex flex-col gap-4">
        <FilterTabs
          label={t('leads.stageFilter')}
          value={stage}
          onChange={setStage}
          options={LEAD_FILTERS.filter(
            (value) => !data || data.supports.stages.includes(value),
          ).map((value) => ({
            value,
            label: value === 'all' ? t('leads.all') : t(`stage.${value}`),
            ...(data ? { count: f.number(data.counts[value]) } : {}),
          }))}
        />
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchField
            label={t('leads.search')}
            placeholder={t('leads.searchPlaceholder')}
            value={search}
            onChange={refilter(setSearch)}
          />
          <SelectField
            inline
            label={t('leads.source')}
            value={source}
            onChange={chooseSource}
            options={[
              { value: 'all', label: t('leads.allSources') },
              // Each source with its sub-sources under it (a category's filter takes theirs
              // too), team sources archived ones too: their leads are still there.
              ...(teamSources.data
                ? sourceTree(teamSources.data).map(({ row, depth }) => {
                    const name = row.system
                      ? (renamedSource(teamSources.data, row.code) ??
                        t(`source.${row.code as SystemSource}`, { defaultValue: row.name }))
                      : row.name;
                    return {
                      value: row.code as LeadSource,
                      label: depth ? t('leads.subSource', { name }) : name,
                    };
                  })
                : SOURCES.map((value) => ({ value, label: t(`source.${value}`) }))),
            ]}
          />
          {source !== 'all' && details && details.results.length > 0 && (
            <SelectField
              inline
              label={t('leads.detail')}
              value={detail ?? ''}
              onChange={refilter((value: string) => setDetail(value || null))}
              options={[
                { value: '', label: t('leads.allDetails') },
                ...details.results.map((item) => ({
                  value: item.text,
                  label: t('leads.detailOption', { name: item.text, n: f.number(item.count) }),
                })),
              ]}
            />
          )}
          {data?.supports.band !== false && (
            <SelectField
              inline
              label={t('leads.band')}
              value={band}
              onChange={refilter(setBand)}
              options={[
                { value: 'all', label: t('leads.allBands') },
                ...SCORE_BANDS.map((value) => ({ value, label: t(`leads.bandOption.${value}`) })),
              ]}
            />
          )}
          {tagsOn && tags && tags.length > 0 && (
            <SelectField
              inline
              label={t('leads.tag')}
              value={tag === null ? 'all' : String(tag)}
              onChange={refilter((value: string) => setTag(value === 'all' ? null : Number(value)))}
              options={[
                { value: 'all', label: t('leads.allTags') },
                ...tags.map((item) => ({
                  value: String(item.id),
                  label: item.active ? item.name : t('tags.archivedName', { name: item.name }),
                })),
              ]}
            />
          )}
          {data?.sellers && data.sellers.length > 0 && (
            <SelectField
              inline
              label={t('owner.filter')}
              value={seller === null ? 'all' : String(seller)}
              onChange={refilter((value: string) => {
                setSeller(value === 'all' ? null : value === 'none' ? 'none' : Number(value));
                // Another seller's leads have their own sub-sources.
                setDetail(null);
              })}
              options={[
                { value: 'all', label: t('owner.all') },
                { value: 'none', label: t('owner.unassigned') },
                ...data.sellers.map((item) => ({ value: String(item.id), label: item.name })),
              ]}
            />
          )}
          {consulted && (
            <SelectField
              inline
              label={t('leads.consultationMode')}
              value={mode}
              onChange={chooseMode}
              options={MODE_FILTERS.map((value) => ({
                value,
                label: t(`leads.modeOption.${value}`),
              }))}
            />
          )}
          {consulted && typeOptions.length > 0 && (
            <SelectField
              inline
              label={t('leads.consultationType')}
              value={consultationType === null ? 'all' : String(consultationType)}
              onChange={refilter((value: string) =>
                setConsultationType(value === 'all' ? null : Number(value)),
              )}
              options={[
                { value: 'all', label: t('leads.allConsultationTypes') },
                ...typeOptions.map((item) => ({
                  value: String(item.id),
                  label: item.active ? item.name : t('leads.oldType', { name: item.name }),
                })),
              ]}
            />
          )}
          {data?.supports.overdue !== false && (
            <TogglePill
              label={t('leads.overdueOnly')}
              checked={overdue}
              onChange={refilter(setOverdue)}
            />
          )}
          {data?.supports.no_follow_up && (
            <TogglePill
              label={
                data.stats.no_follow_up
                  ? t('leads.noFollowUpCount', { n: f.number(data.stats.no_follow_up) })
                  : t('leads.noFollowUpOnly')
              }
              checked={noFollowUp}
              onChange={refilter(setNoFollowUp)}
            />
          )}
          {data?.supports.uncalled && (
            <TogglePill
              label={
                data.stats.uncalled
                  ? t('leads.uncalledCount', { n: f.number(data.stats.uncalled) })
                  : t('leads.uncalledOnly')
              }
              checked={uncalled}
              onChange={setUncalled}
            />
          )}
        </div>

        <Card aria-busy={isPending || isPlaceholderData}>
          {selected.size > 0 && data?.supports.bulk && (
            <BulkBar
              ids={[...selected]}
              tags={tagsOn ? (tags ?? []).filter((item) => item.active) : []}
              sources={moveTargets}
              onDone={() => setSelected(new Set())}
            />
          )}
          {!data ? (
            <SkeletonRows rows={6} />
          ) : data.results.length === 0 ? (
            <EmptyState variant="padded">{t('leads.empty')}</EmptyState>
          ) : (
            <LeadTable
              rows={data.results}
              selected={selected}
              onSelect={setSelected}
              selectable={data.supports.bulk}
              tags={tagsOn ? tags : undefined}
            />
          )}
          {data && data.count > 0 && (
            <Pager
              status={t('leads.pager', {
                shown: f.number(data.results.length),
                total: f.number(data.count),
              })}
              page={page}
              pages={pages}
              pending={isPlaceholderData}
              onPage={(next) => {
                setPage(next);
                setSelected(new Set());
              }}
            />
          )}
        </Card>
      </section>

      <NewLeadDialog open={openNew} onClose={() => setOpenNew(false)} />
    </PageStack>
  );
}

function LeadStats({
  stats,
  onShowUncalled,
}: {
  stats: LeadsData['stats'];
  /** Shown on the «لید تازه، بدون تماس» tile while the filter is off and someone is waiting. */
  onShowUncalled?: (() => void) | undefined;
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const { overdue, first_call_minutes: firstCall } = stats;
  return (
    <StatGrid
      label={t('leads.stats.label')}
      stats={[
        {
          label: t('leads.stats.newWaiting'),
          value: f.number(stats.new_waiting),
          tone: stats.new_waiting > 0 ? 'urgent' : 'default',
          note:
            stats.oldest_new_minutes === null
              ? t('leads.stats.noneWaiting')
              : t('leads.stats.oldest', {
                  age: s.duration(stats.oldest_new_minutes),
                }),
          ...(onShowUncalled
            ? { action: { label: t('leads.stats.showUncalled'), onClick: onShowUncalled } }
            : {}),
        },
        {
          label: t('leads.stats.today'),
          value: f.number(stats.today),
          note: t('leads.stats.beforeNoon', { n: f.number(stats.today_before_noon) }),
        },
        // Unknown until the server stores follow-ups and first calls (S3, S6).
        ...(overdue === null
          ? []
          : [
              {
                label: t('leads.stats.overdue'),
                value: f.number(overdue),
                tone: overdue > 0 ? ('urgent' as const) : ('default' as const),
                note:
                  overdue > 0
                    ? t('leads.stats.maxOverdue', { n: f.number(stats.max_overdue_days) })
                    : t('leads.stats.noneOverdue'),
              },
            ]),
        ...(firstCall === null
          ? []
          : [
              {
                label: t('leads.stats.firstCall'),
                value: f.number(firstCall),
                tone:
                  firstCall > FIRST_CALL_TARGET_MINUTES ? ('urgent' as const) : ('good' as const),
                note: t('leads.stats.target', { n: f.number(FIRST_CALL_TARGET_MINUTES) }),
              },
            ]),
      ]}
    />
  );
}
