import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from '@/lib/router/searchParams';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Chip, type ChipTone } from '@/components/ui/Chip';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { SaveBar } from '@/components/ui/SaveBar';
import { Switch } from '@/components/ui/Switch';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { initialOf } from '@/lib/text';
import { toast } from '@/lib/toast';
import { serviceKindsQuery, useUpdateKind, type ServiceKind, type ServiceKindsData } from '../api';
import { kindTone } from '../contracts/tones';
import { teamLabel } from '../contracts/load';
import { KindContracts } from './kinds/KindContracts';
import { NewKindDialog } from './kinds/NewKindDialog';
import { StagesEditor } from './kinds/StagesEditor';
import { changesOf, draftOf, stagesBody, type KindDraft } from './kinds/draft';

const NO_TEAM = 'none';
/** A kind's initial in its colour (the contracts page's kind tones). */
const SWATCH: Record<ChipTone, string> = {
  primary: 'bg-tint text-primary-text',
  good: 'bg-good-tint text-good',
  warn: 'bg-warn-tint text-warn',
  danger: 'bg-danger-tint text-danger',
  info: 'bg-info-tint text-info',
  neutral: 'bg-neutral-tint text-neutral',
};
const CONFLICTS = ['stage_in_use', 'built_in_stage', 'needs_country', 'no_stages'] as const;
type KindConflict = (typeof CONFLICTS)[number];
const isConflict = (code: unknown): code is KindConflict =>
  CONFLICTS.some((known) => known === code);

/**
 * «تنظیم خدمت‌ها» (`can_assign_supervisor`): the services we sell and work on, as a list beside
 * the chosen one's editor (`?kind=`). Its name, team, country rule, offer switch, stages and the
 * contracts it is sold in. Every edit goes into one draft that the bar saves with one PATCH (a
 * refusal changes nothing and keeps the draft); leaving a kind with unsaved edits asks first.
 */
export default function KindsPage() {
  const { t } = useTranslation('supervisor');
  const { data } = useSuspenseQuery(serviceKindsQuery);
  const [params, setParams] = useSearchParams();
  const kind = data.kinds.find((one) => one.key === params.get('kind')) ?? data.kinds[0];
  const [draft, setDraft] = useState<{ id: number; value: KindDraft } | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const value = kind && draft?.id === kind.id ? draft.value : kind ? draftOf(kind) : null;
  const changes = kind && value ? changesOf(kind, value) : { fields: 0, stages: 0 };
  const dirty = changes.fields + changes.stages > 0;

  const open = (key: string) => {
    setDraft(null);
    setLeaving(null);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set('kind', key);
        return next;
      },
      { replace: true },
    );
  };
  const pick = (key: string) => {
    if (key === kind?.key) return;
    if (dirty) setLeaving(key);
    else open(key);
  };

  return (
    <PageStack>
      <PageHeader
        title={t('manager.kinds.title')}
        subtitle={t('manager.kinds.subtitle')}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Icon name="plus" size={18} />
            {t('manager.kinds.new')}
          </Button>
        }
      />
      <div className="flex flex-wrap items-start gap-4 lg:gap-5">
        <KindList data={data} current={kind?.id ?? null} onPick={pick} />
        {kind && value && (
          <Editor
            key={kind.id}
            kind={kind}
            data={data}
            value={value}
            changes={changes}
            onChange={(next) => setDraft({ id: kind.id, value: next })}
            onDone={() => setDraft(null)}
          />
        )}
      </div>
      <NewKindDialog
        open={creating}
        onClose={() => setCreating(false)}
        onMade={(made) => open(made.key)}
      />
      <Dialog
        open={leaving !== null}
        onClose={() => setLeaving(null)}
        title={t('manager.kinds.leave.title', { name: kind?.name ?? '' })}
        subtitle={t('manager.kinds.leave.text')}
        closeLabel={t('close')}
        size="center"
        footer={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => leaving && open(leaving)}>
              {t('manager.kinds.leave.discard')}
            </Button>
            <Button onClick={() => setLeaving(null)}>{t('manager.kinds.leave.stay')}</Button>
          </div>
        }
      >
        {null}
      </Dialog>
    </PageStack>
  );
}

function KindList({
  data,
  current,
  onPick,
}: {
  data: ServiceKindsData;
  current: number | null;
  onPick: (key: string) => void;
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  return (
    <nav aria-label={t('manager.kinds.list')} className="min-w-0 flex-[1_1_300px]">
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {data.kinds.map((kind) => {
          const on = kind.id === current;
          const team = data.teams.find((one) => one.key === kind.team)?.name;
          return (
            <li key={kind.id}>
              <button
                type="button"
                aria-current={on ? 'true' : undefined}
                onClick={() => onPick(kind.key)}
                className={`flex w-full items-center gap-3 rounded-2xl bg-surface p-3.5 text-start ${
                  on
                    ? 'shadow-[inset_0_0_0_1.5px_var(--primary)]'
                    : 'shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)]'
                }`}
              >
                <Swatch kind={kind} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold">{kind.name}</span>
                    {!kind.is_active && (
                      <Chip tone="neutral" small>
                        {t('manager.kinds.inactive')}
                      </Chip>
                    )}
                  </span>
                  <span className="text-label text-text-2">
                    {t('manager.kinds.meta', {
                      team: team ?? t('manager.kinds.noTeam'),
                      rule: t(
                        kind.needs_country
                          ? 'manager.kinds.perCountry'
                          : 'manager.kinds.oncePerCase',
                      ),
                      n: f.number(kind.stages.length),
                    })}
                  </span>
                </span>
                <span className="flex flex-col items-center">
                  <span className="text-lg font-extrabold tabular-nums">
                    {f.number(kind.services)}
                  </span>
                  <span className="text-[11px] text-text-2">{t('manager.kinds.openCount')}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Swatch({ kind, large = false }: { kind: ServiceKind; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center font-extrabold ${
        large ? 'size-13 rounded-2xl text-xl' : 'size-10 rounded-xl'
      } ${SWATCH[kindTone(kind.key)]}`}
    >
      {initialOf(kind.name)}
    </span>
  );
}

function Editor({
  kind,
  data,
  value,
  changes,
  onChange,
  onDone,
}: {
  kind: ServiceKind;
  data: ServiceKindsData;
  value: KindDraft;
  changes: { fields: number; stages: number };
  onChange: (value: KindDraft) => void;
  onDone: () => void;
}) {
  const { t } = useTranslation('supervisor');
  const f = useFormat();
  const update = useUpdateKind();
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<KindDraft>) => onChange({ ...value, ...patch });
  // Code reads a built-in kind per country or not; one with services keeps its rule.
  const locked = kind.built_in || kind.services > 0;
  const team = data.teams.find((one) => one.key === kind.team)?.name ?? t('manager.kinds.noTeam');
  const tool = kind.tool
    ? t(`manager.kinds.tool.${kind.tool}`)
    : t(kind.built_in ? 'manager.kinds.tool.none' : 'manager.kinds.tool.simple');
  // The board's segments: the teams kinds use (plus this one's), then «بدون تیم».
  const teams = [
    ...new Set(
      [...data.kinds.map((one) => one.team), value.team].filter((key): key is string => !!key),
    ),
  ];
  const total = changes.fields + changes.stages;

  const save = () => {
    setTried(true);
    if (!value.name.trim() || value.stages.some((row) => !row.name.trim())) return;
    update.mutate(
      {
        id: kind.id,
        name: value.name.trim(),
        team: value.team,
        is_active: value.is_active,
        ...(value.needs_country !== kind.needs_country && { needs_country: value.needs_country }),
        ...(changes.stages > 0 && { stages: stagesBody(value.stages) }),
      },
      {
        onSuccess: () => {
          toast.success(t('manager.kinds.saved', { name: value.name.trim() }));
          setTried(false);
          onDone();
        },
        onError: (error) => {
          const code =
            error instanceof ApiError ? (error.body as { code?: unknown } | null)?.code : null;
          toast.error(
            isConflict(code)
              ? t(`manager.kinds.conflict.${code}`)
              : error instanceof ApiError && error.status === 409
                ? t('manager.kinds.conflict.other')
                : t('saveError'),
          );
        },
      },
    );
  };

  return (
    <section aria-label={kind.name} className="flex min-w-0 flex-[999_1_640px] flex-col gap-4">
      <Card className="flex flex-col gap-5 p-5 lg:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <Swatch kind={kind} large />
          <div className="flex min-w-0 flex-[1_1_240px] flex-col">
            <h2 className="m-0 font-display text-xl font-extrabold">{kind.name}</h2>
            <span className="text-small text-text-2">
              {t('manager.kinds.badge', {
                kind: t(kind.built_in ? 'manager.kinds.builtIn' : 'manager.kinds.simpleKind'),
                team,
                n: f.number(kind.services),
              })}
            </span>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField
            label={t('manager.kinds.name')}
            value={value.name}
            onChange={(event) => set({ name: event.target.value })}
            error={tried && !value.name.trim() ? t('manager.kinds.nameRequired') : undefined}
          />
          <ChoiceGroup
            legend={t('manager.kinds.team')}
            look="segmented"
            value={value.team ?? NO_TEAM}
            onChange={(key) => set({ team: key === NO_TEAM ? null : key })}
            options={[
              ...teams.map((key) => ({ value: key, label: teamLabel(t, key) })),
              { value: NO_TEAM, label: t('manager.kinds.noTeam') },
            ]}
          />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-2xl bg-canvas p-3.5">
            <Switch
              label={t('manager.kinds.perCountry')}
              description={t(
                locked ? 'manager.kinds.perCountryFixed' : 'manager.kinds.perCountryHint',
              )}
              checked={value.needs_country}
              disabled={locked}
              onChange={(needs_country) => set({ needs_country })}
            />
          </div>
          <div className="rounded-2xl bg-canvas p-3.5">
            <Switch
              label={t('manager.kinds.activeLabel')}
              description={t('manager.kinds.activeHint')}
              checked={value.is_active}
              onChange={(is_active) => set({ is_active })}
            />
          </div>
        </div>
        <p className="m-0 flex items-center gap-3 rounded-2xl border border-dashed border-line-2 px-3.5 py-3 text-small">
          <Icon name="settings" size={18} className="flex-none text-primary-text" />
          <span>
            <span className="font-semibold">{t('manager.kinds.toolLabel')} </span>
            <span className="text-text-2">{tool}</span>
          </span>
        </p>
      </Card>
      <StagesEditor
        kind={kind}
        name={value.name || kind.name}
        rows={value.stages}
        perCountry={value.needs_country}
        countries={data.countries}
        tried={tried}
        onChange={(stages) => set({ stages })}
      />
      <KindContracts kind={kind} />
      {total > 0 && (
        <SaveBar dirty message={t('manager.kinds.dirty', { n: f.number(total) })}>
          <Button
            variant="outline"
            disabled={update.isPending}
            onClick={() => {
              setTried(false);
              onDone();
            }}
          >
            {t('manager.kinds.discard')}
          </Button>
          <Button disabled={update.isPending} onClick={save}>
            {t('manager.kinds.save')}
          </Button>
        </SaveBar>
      )}
    </section>
  );
}
