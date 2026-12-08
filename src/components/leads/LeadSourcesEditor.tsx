import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Choices';
import { Chip } from '@/components/ui/Chip';
import { ConfirmIconButton } from '@/components/ui/ConfirmIconButton';
import { SectionCard } from '@/components/ui/SectionCard';
import { Switch } from '@/components/ui/Switch';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { renamedSource, sourceTree, type LeadSourceRow, type SystemSource } from '@/lib/leads/api';
import {
  useAddSource,
  useDeleteSource,
  useEditSource,
  useRenameSystemSource,
  type SourcesEndpoint,
} from '@/lib/leads/sources';
import { toast } from '@/lib/toast';

/** The name error Django sends (`{name: ['…']}`), or null. */
const nameErrorOf = (error: unknown) =>
  error instanceof ApiError && error.status === 400
    ? ((error.body as { name?: string[] } | null)?.name?.[0] ?? null)
    : null;

const tidy = (name: string) => name.trim().split(/\s+/).join(' ');

/** The name a source shows: a system source's own (renamed, else the panel's). */
function useSourceName() {
  const { t } = useTranslation('leads');
  return (source: LeadSourceRow) =>
    source.system
      ? (renamedSource([source], source.code) ??
        t(`source.${source.code as SystemSource}`, { defaultValue: source.name }))
      : source.name;
}

/**
 * What a team source can sit under: «no category», a system source, or a team source at the top
 * (never itself). One level only, so a source with sub-sources gets no choice.
 */
function useCategories(sources: readonly LeadSourceRow[]) {
  const { t } = useTranslation('leads');
  const nameOf = useSourceName();
  return (self?: LeadSourceRow) => [
    { value: '', label: t('editor.noCategory') },
    ...sources
      .filter((source) => !source.parent && source.active && source.code !== self?.code)
      .map((source) => ({ value: source.code, label: nameOf(source) })),
  ];
}

/**
 * Keeping lead sources, for the marketing team's «لیدها» and the sales manager's settings: a new
 * source, the team's own (rename, put under a category, archive, delete) and the system's (rename
 * only; a renamed one can go back to its default name). A category is a system source or a team
 * source at the top; its sub-sources sit one level under it. Needs the `leads` namespace.
 */
export function LeadSourcesEditor({
  endpoint,
  sources,
}: {
  endpoint: SourcesEndpoint;
  sources: readonly LeadSourceRow[];
}) {
  const { t } = useTranslation('leads');
  const nameOf = useSourceName();
  // Team sources in tree order: a team category's sub-sources right under it.
  const own = sourceTree(sources).filter(({ row }) => !row.system);
  const system = sources.filter((source) => source.system);
  const childrenOf = (code: string) => sources.filter((source) => source.parent === code);
  return (
    <>
      <NewSource endpoint={endpoint} sources={sources} />
      <SectionCard
        id="own-sources"
        variant="panel"
        title={t('editor.own')}
        subtitle={t('editor.ownHint')}
      >
        {own.length === 0 ? (
          <p className="m-0 text-body leading-7 text-text-2">{t('editor.empty')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {own.map(({ row, depth }) => (
              <SourceRow
                key={row.code}
                source={row}
                sources={sources}
                nested={depth > 0}
                parentName={nameOf(sources.find((item) => item.code === row.parent) ?? row)}
                hasChildren={childrenOf(row.code).length > 0}
                endpoint={endpoint}
              />
            ))}
          </ul>
        )}
      </SectionCard>
      <SectionCard
        id="system-sources"
        variant="panel"
        title={t('editor.system')}
        subtitle={t('editor.systemHint')}
      >
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {system.map((source) => (
            <SystemRow
              key={source.code}
              source={source}
              subSources={childrenOf(source.code)}
              endpoint={endpoint}
            />
          ))}
        </ul>
      </SectionCard>
    </>
  );
}

function NewSource({
  endpoint,
  sources,
}: {
  endpoint: SourcesEndpoint;
  sources: readonly LeadSourceRow[];
}) {
  const { t } = useTranslation('leads');
  const add = useAddSource(endpoint);
  const categories = useCategories(sources)();
  const [name, setName] = useState('');
  const [parent, setParent] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    if (!name.trim()) return;
    add.mutate(parent ? { name: tidy(name), parent } : { name: tidy(name) }, {
      onSuccess: () => {
        setName('');
        setParent('');
        setError(null);
        toast.success(t('editor.added'));
      },
      onError: (failure) => setError(nameErrorOf(failure) ?? t('editor.error')),
    });
  };
  return (
    <SectionCard id="new-source" variant="panel" title={t('editor.new')}>
      <form
        className="flex flex-wrap items-start gap-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <TextField
          className="min-w-0 flex-[1_1_240px]"
          label={t('editor.name')}
          hideLabel
          placeholder={t('editor.namePlaceholder')}
          value={name}
          maxLength={40}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          error={error ?? undefined}
        />
        <SelectField
          label={t('editor.category')}
          hideLabel
          value={parent}
          onChange={setParent}
          options={categories}
        />
        <Button type="submit" disabled={!name.trim() || add.isPending}>
          {t('editor.add')}
        </Button>
      </form>
    </SectionCard>
  );
}

/** A name field that saves on blur or Enter, and shows Django's name error under it. */
function NameField({
  shown,
  onSave,
  error,
  onEdit,
  label,
}: {
  shown: string;
  onSave: (name: string) => void;
  error: string | null;
  onEdit: () => void;
  label: string;
}) {
  const [name, setName] = useState(shown);
  const [was, setWas] = useState(shown);
  // A save elsewhere (or a reset) shows the new name.
  if (was !== shown) {
    setWas(shown);
    setName(shown);
  }
  const save = () => {
    const next = tidy(name);
    if (!next) setName(shown);
    else if (next !== shown) onSave(next);
  };
  return (
    <TextField
      className="min-w-0 flex-[1_1_200px]"
      label={label}
      hideLabel
      value={name}
      maxLength={40}
      onChange={(event) => {
        setName(event.target.value);
        onEdit();
      }}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === 'Enter') save();
      }}
      error={error ?? undefined}
    />
  );
}

function SystemRow({
  source,
  subSources,
  endpoint,
}: {
  source: LeadSourceRow;
  subSources: readonly LeadSourceRow[];
  endpoint: SourcesEndpoint;
}) {
  const { t } = useTranslation('leads');
  const f = useFormat();
  const rename = useRenameSystemSource(endpoint);
  const [error, setError] = useState<string | null>(null);
  const renamed = renamedSource([source], source.code);
  const standard = t(`source.${source.code as SystemSource}`, { defaultValue: source.name });
  const shown = renamed ?? standard;

  const save = (name: string) =>
    rename.mutate(
      // Its own default name back is a reset, not a rename.
      { code: source.code, name: name === standard ? '' : name },
      {
        onSuccess: () => {
          setError(null);
          toast.success(t(name === standard ? 'editor.reset' : 'editor.saved'));
        },
        onError: (failure) => {
          const message = nameErrorOf(failure);
          if (message) setError(message);
          else toast.error(t('editor.error'));
        },
      },
    );

  return (
    <li className="flex flex-col gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_1px_var(--line-2)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-2">
          <span className="text-lead font-semibold">{shown}</span>
          <Chip tone="neutral" small>
            {t('editor.locked')}
          </Chip>
        </span>
        <span className="text-caption text-text-2">
          {t('editor.count', { n: f.number(source.leads ?? 0) })}
        </span>
      </div>
      <div className="flex flex-wrap items-start gap-2.5">
        <NameField
          shown={shown}
          label={t('editor.renameSystem', { name: standard })}
          onSave={save}
          error={error}
          onEdit={() => setError(null)}
        />
        {renamed && (
          <Button variant="quiet" disabled={rename.isPending} onClick={() => save(standard)}>
            {t('editor.useDefault')}
          </Button>
        )}
      </div>
      {renamed && (
        <p className="m-0 text-caption text-text-2">{t('editor.defaultWas', { name: standard })}</p>
      )}
      {subSources.length > 0 && (
        <p className="m-0 text-caption text-text-2">
          {t('editor.subSources', { names: subSources.map((item) => item.name).join('، ') })}
        </p>
      )}
    </li>
  );
}

function SourceRow({
  source,
  sources,
  nested,
  parentName,
  hasChildren,
  endpoint,
}: {
  source: LeadSourceRow;
  sources: readonly LeadSourceRow[];
  /** Under a team category, drawn indented below it. */
  nested: boolean;
  parentName: string;
  hasChildren: boolean;
  endpoint: SourcesEndpoint;
}) {
  const { t } = useTranslation('leads');
  const categories = useCategories(sources)(source);
  const f = useFormat();
  const edit = useEditSource(endpoint);
  const remove = useDeleteSource(endpoint);
  const [error, setError] = useState<string | null>(null);
  const id = source.id ?? 0;
  const used = (source.leads ?? 0) > 0;

  const change = (body: { name?: string; active?: boolean; parent?: string }) =>
    edit.mutate(
      { id, ...body },
      {
        onSuccess: () => {
          setError(null);
          toast.success(t('editor.saved'));
        },
        onError: (failure) => {
          const message = nameErrorOf(failure);
          if (message) setError(message);
          else toast.error(t('editor.error'));
        },
      },
    );

  return (
    <li
      className={`flex flex-col gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_1px_var(--line-2)] ${nested ? 'ms-6' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-lead font-semibold">{source.name}</span>
          {source.parent && (
            <Chip tone="neutral" small>
              {t('editor.under', { name: parentName })}
            </Chip>
          )}
          {hasChildren && (
            <Chip tone="neutral" small>
              {t('editor.isCategory')}
            </Chip>
          )}
          {!source.active && (
            <Chip tone="neutral" small>
              {t('editor.archived')}
            </Chip>
          )}
        </span>
        <span className="text-caption text-text-2">
          {t('editor.count', { n: f.number(source.leads ?? 0) })}
        </span>
      </div>
      <div className="flex flex-wrap items-start gap-2.5">
        <NameField
          shown={source.name}
          label={t('editor.name')}
          onSave={(name) => change({ name })}
          error={error}
          onEdit={() => setError(null)}
        />
        {!hasChildren && (
          <SelectField
            label={t('editor.categoryOf', { name: source.name })}
            hideLabel
            value={source.parent ?? ''}
            disabled={edit.isPending}
            onChange={(parent) => change({ parent })}
            options={categories}
          />
        )}
        <ConfirmIconButton
          aria-label={t(used ? 'editor.archive' : 'editor.delete', { name: source.name })}
          action={used ? 'archive' : 'delete'}
          disabled={remove.isPending || (used && !source.active)}
          onConfirm={() =>
            remove.mutate(id, {
              onSuccess: (result) =>
                toast.success(t(result ? 'editor.archivedDone' : 'editor.deleted')),
              onError: () => toast.error(t('editor.error')),
            })
          }
        />
      </div>
      <Switch
        label={t('editor.active')}
        description={t(source.active ? 'editor.activeHint' : 'editor.archivedHint')}
        checked={source.active}
        disabled={edit.isPending}
        onChange={(active) => change({ active })}
      />
    </li>
  );
}
