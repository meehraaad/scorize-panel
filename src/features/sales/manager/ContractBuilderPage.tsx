import { useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { useSearchParams } from '@/lib/router/searchParams';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { BackLink } from '@/components/ui/BackLink';
import { ChoiceGroup, SelectField, TextAreaField, TogglePill } from '@/components/ui/Choices';
import { Chip } from '@/components/ui/Chip';
import { DatePicker } from '@/components/ui/DatePicker';
import { Dialog } from '@/components/ui/Dialog';
import { DigitField } from '@/components/ui/DigitField';
import { DiffText } from '@/components/ui/DiffText';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { SaveBar } from '@/components/ui/SaveBar';
import { SectionCard } from '@/components/ui/SectionCard';
import { Switch } from '@/components/ui/Switch';
import { TextField } from '@/components/ui/TextField';
import { namesIn, numberClauses, token, useClauseLabel, type ClauseKind } from '@/lib/contractText';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import {
  contractBuilderQuery,
  templateParam,
  type BuilderClause,
  type BuilderPrice,
  type ContractBuilder,
  type ContractServiceRow,
  type OfferRules,
  type ServiceMode,
  type TextVersion,
  VARIABLE_KINDS,
} from '../api';
import {
  useOrderClauses,
  useSaveClause,
  useSavePrices,
  useSaveRules,
  useSaveServices,
  useSaveVariables,
  useUpdateTemplate,
} from '../api/managerMutations';
import { ContractSheet } from '@/components/sales/ContractSheet';
import { useSalesFormat } from '../format';
import { CONTRACTS_AREA, salesPath } from '../paths';
import { previewClauses, sampleDocument, sampleValues, type ClauseDraft } from './contractPreview';

const TABS = ['settings', 'text', 'history'] as const;
type Tab = (typeof TABS)[number];
/** What the manager picks from for the offer's discounts and durations. */
const DISCOUNT_STEPS = [5, 10, 15, 20, 25, 30];
const DURATION_STEPS = [3, 6, 9, 12, 18, 24];

/**
 * One contract's page (S74): its name and whether sellers can pick it on top, then three tabs:
 * settings and restrictions (services and price in its currency, who it is for, what a seller may
 * change), its text (clauses beside the printed contract), and the history of its text. The
 * standard contract is `/manager/contracts/templates/standard`, the others their id.
 */
export default function ContractBuilderPage() {
  const { t } = useTranslation('sales');
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.find((value) => value === params.get('tab')) ?? 'settings';
  const template = templateParam(useParams().kind ?? null);
  const { data } = useSuspenseQuery(contractBuilderQuery(template));
  // Each contract keeps its own forms: switching starts them from its own data.
  const kind = template ?? 'standard';

  return (
    <>
      <BackLink to={salesPath(`${CONTRACTS_AREA}/templates`)}>
        {t('manager.contracts.back')}
      </BackLink>
      <Header key={`header-${kind}`} template={data.template} />
      <ChoiceGroup
        legend={t('manager.builder.tabs')}
        hideLegend
        look="segmented"
        value={tab}
        onChange={(next) =>
          setParams(
            (search) => {
              search.set('tab', next);
              return search;
            },
            { replace: true },
          )
        }
        options={TABS.map((value) => ({ value, label: t(`manager.builder.tab.${value}`) }))}
      />
      {tab === 'settings' ? (
        <Settings key={`settings-${kind}`} data={data} />
      ) : tab === 'text' ? (
        <Clauses key={`clauses-${kind}`} data={data} />
      ) : (
        <Versions data={data} />
      )}
    </>
  );
}

/** The contract's name (pen to rename), what it is for, and whether sellers can pick it. */
function Header({ template }: { template: ContractBuilder['template'] }) {
  const { t } = useTranslation('sales');
  if (template.id === null)
    return (
      <section className="flex flex-col gap-1 rounded-card bg-hero p-5 text-on-hero">
        <h1 className="m-0 text-xl font-bold">{template.name}</h1>
        <p className="m-0 text-sm opacity-80">{t('manager.builder.templates.standardNote')}</p>
      </section>
    );
  return <TemplateSettings template={{ ...template, id: template.id }} />;
}

// region The contract's name
/** A template's name, description, and whether sellers can start from it. */
function TemplateSettings({
  template,
}: {
  template: ContractBuilder['template'] & { id: number };
}) {
  const { t } = useTranslation('sales');
  const update = useUpdateTemplate();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(template.name);
  const [description, setDescription] = useState(template.description);
  const send = (body: Parameters<typeof update.mutate>[0], done: string, after?: () => void) =>
    update.mutate(body, {
      onSuccess: () => {
        toast.success(done);
        after?.();
      },
      onError: () => toast.error(t('error')),
    });

  if (editing)
    return (
      <form
        className="flex flex-col gap-3 rounded-2xl bg-canvas p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim())
            send(
              { id: template.id, name: name.trim(), description: description.trim() },
              t('manager.builder.templates.saved'),
              () => setEditing(false),
            );
        }}
      >
        <TextField
          label={t('manager.builder.templates.name')}
          value={name}
          maxLength={100}
          onChange={(event) => setName(event.target.value)}
        />
        <TextField
          label={t('manager.builder.templates.description')}
          value={description}
          maxLength={300}
          onChange={(event) => setDescription(event.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={!name.trim() || update.isPending}>
            {t('manager.builder.save')}
          </Button>
          <Button variant="outline" onClick={() => setEditing(false)}>
            {t('manager.builder.cancel')}
          </Button>
        </div>
      </form>
    );
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-canvas px-4 py-3">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[15px] font-bold">{template.name}</span>
        <span className="text-[13px] text-text-2">
          {template.description || t('manager.builder.templates.noDescription')}
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-3">
        <Switch
          label={t('manager.builder.templates.offered')}
          checked={template.is_active}
          disabled={update.isPending}
          onChange={(is_active) =>
            send(
              { id: template.id, is_active },
              t(
                is_active
                  ? 'manager.builder.templates.turnedOn'
                  : 'manager.builder.templates.turnedOff',
                { name: template.name },
              ),
            )
          }
        />
        <IconButton
          icon="pen"
          tone="muted"
          aria-label={t('manager.builder.templates.rename', { name: template.name })}
          onClick={() => setEditing(true)}
        />
      </span>
    </div>
  );
}
// endregion

// region Clauses, beside the contract as it will print
function Clauses({ data }: { data: ContractBuilder }) {
  const { t } = useTranslation('sales');
  const label = useClauseLabel();
  const template = data.template.id;
  const order = useOrderClauses(template);
  const active = data.clauses.filter((clause) => clause.is_active);
  const out = data.clauses.filter((clause) => !clause.is_active);
  const numbers = numberClauses(active);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<ClauseDraft | null>(null);
  const [big, setBig] = useState(false);
  const { clauses, highlight } = previewClauses(
    active,
    draft,
    t('manager.builder.preview.newClause'),
  );
  const doc = sampleDocument(data, clauses, t('manager.builder.preview.customer'));
  const values = sampleValues(data);
  const empty = t('manager.builder.preview.empty');

  const move = (index: number, by: -1 | 1) => {
    const ids = active.map((clause) => clause.id);
    const [id] = ids.splice(index, 1);
    if (id === undefined) return;
    ids.splice(index + by, 0, id);
    order.mutate(ids, { onError: () => toast.error(t('error')) });
  };

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-5">
        <SectionCard
          id="clauses"
          variant="panel"
          title={t('manager.builder.clauses.title', { n: active.length })}
          subtitle={t('manager.builder.clauses.subtitle')}
          end={
            !adding && (
              <Button variant="outline" onClick={() => setAdding(true)}>
                {t('manager.builder.clauses.add')}
              </Button>
            )
          }
        >
          {active.length === 0 && !adding ? (
            <EmptyState>{t('manager.builder.clauses.empty')}</EmptyState>
          ) : (
            <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
              {active.map((clause, index) => (
                <ClauseRow
                  key={clause.id}
                  data={data}
                  clause={clause}
                  name={nameOf(
                    clause,
                    label(numbers[index] ?? { kind: 'article', article: 0, n: 0 }),
                  )}
                  first={index === 0}
                  last={index === active.length - 1}
                  moving={order.isPending}
                  onMove={(by) => move(index, by)}
                  onDraft={setDraft}
                />
              ))}
            </ol>
          )}
          {adding && (
            <ClauseForm
              data={data}
              // A first clause starts the contract's first article; then clauses fill it.
              kind={active.length === 0 ? 'article' : 'clause'}
              onDraft={setDraft}
              onDone={() => setAdding(false)}
            />
          )}
        </SectionCard>
        <Variables
          key={`${String(template)}-${data.variables.map((row) => row.name).join('|')}`}
          data={data}
        />
        {out.length > 0 && (
          <SectionCard id="clauses-out" variant="panel" title={t('manager.builder.clauses.out')}>
            <ul className="m-0 flex list-none flex-col p-0">
              {out.map((clause) => (
                <OutRow key={clause.id} template={template} clause={clause} />
              ))}
            </ul>
          </SectionCard>
        )}
      </div>

      <section
        aria-labelledby="contract-preview"
        className="flex min-w-0 flex-col gap-3 rounded-card bg-surface p-4 shadow-panel sm:p-5 xl:sticky xl:top-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex min-w-0 flex-col gap-0.5">
            <h2 id="contract-preview" className="m-0 text-base font-bold">
              {t('manager.builder.preview.title')}
            </h2>
            <span className="text-[13px] text-text-2">{t('manager.builder.preview.hint')}</span>
          </span>
          <Button variant="outline" className="h-10 px-4 text-[13px]" onClick={() => setBig(true)}>
            {t('manager.builder.preview.open')}
          </Button>
        </div>
        {/* Beside the clauses on wide screens; on smaller ones the button opens it whole. */}
        <div className="hidden max-h-[calc(100dvh-10rem)] overflow-y-auto rounded-2xl bg-canvas p-3 xl:block">
          <ContractSheet
            doc={doc}
            framed={false}
            highlight={highlight}
            emptyClauses={empty}
            values={values}
          />
        </div>
      </section>

      <Dialog
        open={big}
        onClose={() => setBig(false)}
        size="wide"
        title={t('manager.builder.preview.title')}
        subtitle={data.template.name}
        closeLabel={t('close')}
      >
        <ContractSheet doc={doc} framed={false} emptyClauses={empty} values={values} />
      </Dialog>
    </div>
  );
}

/** How a clause is named in the list and its buttons: "ماده ۲: تعهدات"، "۲-۱"، "تبصره ۱". */
const nameOf = (clause: { kind: ClauseKind; title: string }, number: string) =>
  clause.kind === 'article' && clause.title ? `${number}: ${clause.title}` : number;

function ClauseRow({
  data,
  clause,
  name,
  first,
  last,
  moving,
  onMove,
  onDraft,
}: {
  data: ContractBuilder;
  clause: BuilderClause;
  /** Its number as the contract prints it, and an article's title. */
  name: string;
  first: boolean;
  last: boolean;
  moving: boolean;
  onMove: (by: -1 | 1) => void;
  onDraft: (draft: ClauseDraft | null) => void;
}) {
  const { t } = useTranslation('sales');
  const [editing, setEditing] = useState(false);
  const article = clause.kind === 'article';
  return (
    <li
      className={`flex flex-col gap-2.5 rounded-2xl p-4 ${article ? 'bg-canvas' : 'ms-5 shadow-[inset_0_0_0_1px_var(--line-2)]'}`}
    >
      <div className="flex items-center gap-2">
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <span className={`text-[15px] ${article ? 'font-extrabold' : 'font-bold'}`}>{name}</span>
          {clause.locked && (
            <Chip tone="neutral" small>
              {t('manager.builder.clauses.locked')}
            </Chip>
          )}
        </span>
        <IconButton
          icon="chevronDown"
          tone="muted"
          className="rotate-180"
          aria-label={t('manager.builder.clauses.up', { name })}
          disabled={first || moving}
          onClick={() => onMove(-1)}
        />
        <IconButton
          icon="chevronDown"
          tone="muted"
          aria-label={t('manager.builder.clauses.down', { name })}
          disabled={last || moving}
          onClick={() => onMove(1)}
        />
        <IconButton
          icon="pen"
          tone="muted"
          aria-label={t('manager.builder.clauses.edit', { name })}
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
        />
      </div>
      {editing ? (
        <ClauseForm
          data={data}
          clause={clause}
          name={name}
          onDraft={onDraft}
          onDone={() => setEditing(false)}
        />
      ) : (
        clause.text && (
          <p className="m-0 line-clamp-3 text-sm leading-7 whitespace-pre-line text-neutral">
            {clause.text}
          </p>
        )
      )}
    </li>
  );
}

const KINDS = ['article', 'clause', 'note'] as const satisfies readonly ClauseKind[];

/**
 * A new clause (no `clause`) or one being changed: an article (title, an optional paragraph), a
 * clause or a note (a text); fixed or not; or take it out. The text may name the kind of
 * contract's variables, put in where the cursor is. What is typed shows in the preview at once
 * (`onDraft`), before it is saved.
 */
function ClauseForm({
  data,
  clause,
  name = '',
  kind: startKind = 'clause',
  onDraft,
  onDone,
}: {
  data: ContractBuilder;
  clause?: BuilderClause;
  name?: string;
  /** What a new one starts as. */
  kind?: ClauseKind;
  onDraft: (draft: ClauseDraft | null) => void;
  onDone: () => void;
}) {
  const { t } = useTranslation('sales');
  const { t: tc } = useTranslation();
  const save = useSaveClause(data.template.id);
  const [kind, setKind] = useState<ClauseKind>(clause?.kind ?? startKind);
  const [title, setTitle] = useState(clause?.title ?? '');
  const [text, setText] = useState(clause?.text ?? '');
  const [locked, setLocked] = useState(clause?.locked ?? false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const article = kind === 'article';
  const ready = article ? title.trim() !== '' : text.trim() !== '';
  const id = clause?.id ?? null;
  const known = new Set([...data.builtins, ...data.variables].map((row) => row.name));
  const unknown = namesIn(text).filter((item) => !known.has(item));

  useEffect(() => {
    onDraft({ id, kind, title, text });
  }, [id, kind, title, text, onDraft]);
  // Closed (saved or not): the preview shows the saved text again.
  useEffect(() => () => onDraft(null), [onDraft]);

  /** Puts `{{name}}` where the cursor is (at the end when the text was never focused). */
  const insert = (variable: string) => {
    const field = textRef.current;
    const start = field?.selectionStart ?? text.length;
    const end = field?.selectionEnd ?? text.length;
    const piece = token(variable);
    setText(text.slice(0, start) + piece + text.slice(end));
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + piece.length, start + piece.length);
    });
  };

  const send = (body: Parameters<typeof save.mutate>[0], done: string) =>
    save.mutate(body, {
      onSuccess: () => {
        toast.success(done);
        onDone();
      },
      onError: () => toast.error(t('error')),
    });

  return (
    <form
      className="flex flex-col gap-3 rounded-2xl bg-surface p-4 shadow-[inset_0_0_0_1px_var(--line-2)]"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready)
          send(
            {
              ...(clause && { id: clause.id }),
              kind,
              title: article ? title.trim() : '',
              text: text.trim(),
              locked,
            },
            t(clause ? 'manager.builder.clauses.saved' : 'manager.builder.clauses.added'),
          );
      }}
    >
      <ChoiceGroup
        legend={t('manager.builder.clauses.kind')}
        look="segmented"
        options={KINDS.map((value) => ({ value, label: tc(`clauseNumber.kinds.${value}`) }))}
        value={kind}
        onChange={setKind}
        hint={t(`manager.builder.clauses.kindHint.${kind}`)}
      />
      {article && (
        <TextField
          label={t('manager.builder.clauses.name')}
          value={title}
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
        />
      )}
      <TextAreaField
        ref={textRef}
        label={
          article ? t('manager.builder.clauses.articleText') : t('manager.builder.clauses.text')
        }
        hint={t('manager.builder.clauses.textHint')}
        rows={4}
        maxLength={5000}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-semibold text-text-2">
          {t('manager.builder.variables.insert')}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {[...data.variables, ...data.builtins].map((row) => (
            <button
              key={row.name}
              type="button"
              className="min-h-9 rounded-full bg-tint px-3 text-[13px] font-semibold text-primary-text"
              aria-label={t('manager.builder.variables.insertOne', { name: row.name })}
              onClick={() => insert(row.name)}
            >
              {row.name}
            </button>
          ))}
        </div>
        {unknown.length > 0 && (
          <p className="m-0 text-[13px] text-warn">
            {t('manager.builder.variables.unknown', { names: unknown.join('، ') })}
          </p>
        )}
      </div>
      <Switch
        label={t('manager.builder.clauses.fix')}
        description={t('manager.builder.clauses.fixText')}
        checked={locked}
        onChange={setLocked}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!ready || save.isPending}>
          {t('manager.builder.save')}
        </Button>
        <Button variant="outline" onClick={onDone}>
          {t('manager.builder.cancel')}
        </Button>
        {clause && (
          <Button
            variant="danger"
            className="ms-auto"
            disabled={save.isPending}
            onClick={() =>
              send({ id: clause.id, is_active: false }, t('manager.builder.clauses.removed'))
            }
          >
            {t('manager.builder.clauses.remove', { name })}
          </Button>
        )}
      </div>
    </form>
  );
}

/**
 * The kind of contract's blanks (S69): each a name the clauses use as `{{name}}` and the value a
 * seller starts from; the seller fills them for each customer. What the system fills (the
 * customer's name, the amount…) is listed beside them.
 */
function Variables({ data }: { data: ContractBuilder }) {
  const { t } = useTranslation('sales');
  const save = useSaveVariables(data.template.id);
  // Older servers send no kind (text) and no `required` (required).
  const [rows, setRows] = useState(() =>
    data.variables.map((row) => ({
      ...row,
      kind: row.kind ?? ('text' as const),
      required: row.required ?? true,
    })),
  );
  const builtin = new Set(data.builtins.map((row) => row.name));
  const names = rows.map((row) => row.name.trim());
  const problem = names.some((name) => !name || /[{}]/.test(name))
    ? t('manager.builder.variables.nameNeeded')
    : names.some((name) => builtin.has(name))
      ? t('manager.builder.variables.builtin')
      : new Set(names).size !== names.length
        ? t('manager.builder.variables.twice')
        : null;
  const dirty =
    JSON.stringify(rows) !==
    JSON.stringify(
      data.variables.map((row) => ({
        ...row,
        kind: row.kind ?? 'text',
        required: row.required ?? true,
      })),
    );
  const set = (index: number, row: Partial<(typeof rows)[number]>) =>
    setRows(rows.map((item, at) => (at === index ? { ...item, ...row } : item)));

  return (
    <SectionCard
      id="variables"
      variant="panel"
      title={t('manager.builder.variables.title')}
      subtitle={t('manager.builder.variables.subtitle')}
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!problem)
            save.mutate(
              rows.map((row) => ({
                name: row.name.trim(),
                default: row.default.trim(),
                kind: row.kind,
                required: row.required,
              })),
              {
                onSuccess: () => toast.success(t('manager.builder.variables.saved')),
                onError: () => toast.error(t('error')),
              },
            );
        }}
      >
        {rows.length === 0 && (
          <p className="m-0 text-sm text-text-2">{t('manager.builder.variables.empty')}</p>
        )}
        {rows.map((row, index) => {
          const defaultLabel = t('manager.builder.variables.default');
          return (
            <div
              key={index}
              className="flex flex-col gap-2 rounded-2xl p-3 shadow-[inset_0_0_0_1px_var(--line-2)]"
            >
              <div className="grid items-end gap-2 sm:grid-cols-[1fr_11rem_1fr_auto]">
                <TextField
                  label={t('manager.builder.variables.name')}
                  value={row.name}
                  maxLength={50}
                  onChange={(event) => set(index, { name: event.target.value })}
                />
                <SelectField
                  label={t('manager.builder.variables.kind')}
                  value={row.kind}
                  // A default typed for another kind would not fit: it starts empty.
                  onChange={(kind) => set(index, { kind, default: '' })}
                  options={VARIABLE_KINDS.map((kind) => ({
                    value: kind,
                    label: t(`manager.builder.variables.kinds.${kind}`),
                  }))}
                />
                {row.kind === 'date' ? (
                  <DatePicker
                    label={defaultLabel}
                    clearable
                    value={row.default}
                    onChange={(value) => set(index, { default: value })}
                  />
                ) : row.kind === 'number' ? (
                  <DigitField
                    mode="decimal"
                    label={defaultLabel}
                    value={row.default}
                    onChange={(value) => set(index, { default: value })}
                  />
                ) : (
                  <TextField
                    label={defaultLabel}
                    value={row.default}
                    maxLength={200}
                    onChange={(event) => set(index, { default: event.target.value })}
                  />
                )}
                <IconButton
                  icon="trash"
                  tone="muted"
                  aria-label={t('manager.builder.variables.remove', {
                    name: row.name || t('manager.builder.variables.name'),
                  })}
                  onClick={() => setRows(rows.filter((_, at) => at !== index))}
                />
              </div>
              <Switch
                label={t('manager.builder.variables.required')}
                description={t('manager.builder.variables.requiredText')}
                checked={row.required}
                onChange={(required) => set(index, { required })}
              />
            </div>
          );
        })}
        {problem && <p className="m-0 text-[13px] text-warn">{problem}</p>}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() =>
              setRows([...rows, { name: '', default: '', kind: 'text', required: true }])
            }
          >
            {t('manager.builder.variables.add')}
          </Button>
          {dirty && (
            <Button type="submit" disabled={problem !== null || save.isPending}>
              {t('manager.builder.variables.save')}
            </Button>
          )}
        </div>
        <p className="m-0 text-[13px] leading-6 text-text-2">
          {t('manager.builder.variables.system', {
            names: data.builtins.map((row) => row.name).join('، '),
          })}
        </p>
      </form>
    </SectionCard>
  );
}

function OutRow({ template, clause }: { template: number | null; clause: BuilderClause }) {
  const { t } = useTranslation('sales');
  const save = useSaveClause(template);
  const name = clause.title || clause.text.split(/\s+/).slice(0, 8).join(' ');
  return (
    <li className="flex items-center justify-between gap-3 py-2.5 shadow-[inset_0_1px_0_var(--hair)] first:shadow-none">
      <span className="min-w-0 truncate text-sm text-text-2">{name}</span>
      <Button
        variant="outline"
        className="h-10 px-4 text-[13px]"
        disabled={save.isPending}
        onClick={() =>
          save.mutate(
            { id: clause.id, is_active: true },
            {
              onSuccess: () => toast.success(t('manager.builder.clauses.back')),
              onError: () => toast.error(t('error')),
            },
          )
        }
      >
        {t('manager.builder.clauses.restore', { name })}
      </Button>
    </li>
  );
}
// endregion

// region Settings and restrictions (S74)
/**
 * The contract's settings in three steps on one page, saved together: the services and their
 * price in the contract's currency; who it is for (countries, degrees, the amount and number of
 * applications); and what a seller may change (discounts, prepayment, instalments, durations).
 */
function Settings({ data }: { data: ContractBuilder }) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const template = data.template.id;
  const savePrices = useSavePrices(template);
  const saveRules = useSaveRules(template);
  const saveServices = useSaveServices(template);
  const [rows, setRows] = useState(data.prices);
  const [form, setForm] = useState(data.rules);
  // The kind's services and one price (SVC7); null while Django's client services are off.
  const listing = data.services ?? null;
  const [services, setServices] = useState<ContractServiceRow[]>(listing?.rows ?? []);
  const [price, setPrice] = useState<number | null>(listing?.price ?? null);
  const { limits } = data;
  // Every kind of contract, the standard one too, may be in any currency of the system.
  const standard = template === null;
  const free = !standard;
  const money = (value: number) => s.exact(value, form.currency);
  const set = <K extends keyof OfferRules>(key: K, value: OfferRules[K]) =>
    setForm({ ...form, [key]: value });
  const change = (index: number, row: Partial<BuilderPrice>) =>
    setRows(rows.map((item, at) => (at === index ? { ...item, ...row } : item)));
  const toggle = (list: number[], value: number, on: boolean) =>
    (on ? [...list, value] : list.filter((item) => item !== value)).sort((a, b) => a - b);
  const dirty =
    JSON.stringify([rows, form, services, price]) !==
    JSON.stringify([data.prices, data.rules, listing?.rows ?? [], listing?.price ?? null]);
  const listed = services.length > 0;
  const servicesBad = listed && services.every((row) => row.key === 'writing');
  const rangeBad =
    form.min_amount !== null && form.max_amount !== null && form.min_amount > form.max_amount;
  const appliesBad = form.min_applies > form.max_applies;
  const valid =
    form.durations.length > 0 &&
    !rangeBad &&
    !appliesBad &&
    !servicesBad &&
    (!listed || price !== null);
  const saving = savePrices.isPending || saveRules.isPending || saveServices.isPending;

  const saveRest = () =>
    saveRules.mutate(form, {
      onSuccess: () => toast.success(t('manager.builder.settings.saved')),
      onError: () => toast.error(t('error')),
    });
  const save = () =>
    savePrices.mutate(
      rows.map((row) => ({
        feature: row.feature,
        price: row.price ?? 0,
        is_active: row.is_active,
      })),
      {
        onSuccess: () =>
          listing
            ? saveServices.mutate(
                {
                  price: listed ? price : null,
                  rows: services.map(({ key, mode }) => ({ key, mode })),
                },
                { onSuccess: saveRest, onError: () => toast.error(t('error')) },
              )
            : saveRest(),
        onError: () => toast.error(t('error')),
      },
    );
  const setMode = (key: string, mode: ServiceMode) =>
    setServices(services.map((row) => (row.key === key ? { ...row, mode } : row)));
  const addable = (listing?.catalog ?? []).filter(
    (kind) => !services.some((row) => row.key === kind.key),
  );

  const amountField = (key: 'min_amount' | 'max_amount', error?: string) => (
    <AmountField
      label={t(`manager.builder.settings.${key}`)}
      hint={t('manager.builder.settings.amountHint')}
      error={error}
      value={form[key]}
      onChange={(value) => set(key, value)}
    />
  );
  const countField = (key: 'min_applies' | 'max_applies', error?: string) => (
    <AmountField
      label={t(`manager.builder.settings.${key}`)}
      hint={t(`manager.builder.settings.${key}Hint`)}
      error={error}
      value={form[key]}
      onChange={(value) => set(key, Math.min(60, Math.max(1, value ?? 1)))}
    />
  );
  const numberField = (
    key: 'approval_above' | 'min_prepayment' | 'max_instalments',
    max: number,
  ) => (
    <AmountField
      label={t(`manager.builder.rules.${key}`)}
      hint={t(`manager.builder.rules.${key}Hint`)}
      value={form[key]}
      onChange={(value) => set(key, Math.min(max, Math.max(0, value ?? 0)))}
    />
  );
  const steps = (
    key: 'discounts' | 'durations',
    values: number[],
    label: 'manager.builder.rules.percent' | 'manager.builder.rules.months',
  ) => (
    <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
      <legend className="mb-2.5 text-[15px] font-medium">
        {t(`manager.builder.rules.${key}`)}
      </legend>
      <div className="flex flex-wrap gap-2">
        {values.map((value) => (
          <TogglePill
            key={value}
            label={t(label, { n: f.number(value) })}
            checked={form[key].includes(value)}
            onChange={(on) => set(key, toggle(form[key], value, on))}
          />
        ))}
      </div>
    </fieldset>
  );
  // What this contract is limited to: none chosen means all of them.
  const limit = (key: 'countries' | 'degrees') => (
    <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
      <legend className="mb-1 text-[15px] font-medium">{t(`manager.builder.rules.${key}`)}</legend>
      <p className="m-0 text-[13px] text-text-2">
        {form[key].length
          ? t(`manager.builder.rules.${key}Only`, { n: f.number(form[key].length) })
          : t(`manager.builder.rules.${key}All`)}
      </p>
      <div className="flex flex-wrap gap-2">
        {limits[key].map((option) => (
          <TogglePill
            key={option.id}
            label={option.name}
            checked={form[key].includes(option.id)}
            onChange={(on) => set(key, toggle(form[key], option.id, on))}
          />
        ))}
      </div>
    </fieldset>
  );

  return (
    <div className="flex flex-col gap-5">
      <SectionCard
        id="prices"
        variant="panel"
        title={t('manager.builder.settings.step1')}
        subtitle={t(
          free ? 'manager.builder.prices.subtitleFree' : 'manager.builder.prices.subtitle',
        )}
      >
        <SelectField
          label={t('manager.builder.settings.currency')}
          hint={t('manager.builder.settings.currencyHint')}
          value={form.currency}
          onChange={(currency) => set('currency', currency)}
          options={limits.currencies.map((item) => ({ value: item.id, label: item.name }))}
        />
        {listed ? (
          <>
            <AmountField
              label={t('manager.builder.services.price')}
              hint={
                price === null
                  ? t('manager.builder.services.priceHint')
                  : `${money(price)} · ${t('manager.builder.services.priceHint')}`
              }
              error={price === null ? t('manager.builder.services.priceMissing') : undefined}
              value={price}
              onChange={setPrice}
            />
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {services.map((row) => (
                <li
                  key={row.key}
                  className="flex flex-wrap items-center gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_1px_var(--line-2)]"
                >
                  <span className="min-w-0 flex-1 text-[15px] font-medium">{row.name}</span>
                  <ChoiceGroup
                    legend={t('manager.builder.services.modeOf', { name: row.name })}
                    hideLegend
                    look="segmented"
                    value={row.mode}
                    onChange={(mode) => setMode(row.key, mode)}
                    options={(['fixed', 'optional'] as const).map((mode) => ({
                      value: mode,
                      label: t(`manager.builder.services.mode.${mode}`),
                    }))}
                  />
                  <IconButton
                    icon="trash"
                    aria-label={t('manager.builder.services.remove', { name: row.name })}
                    onClick={() => setServices(services.filter((item) => item.key !== row.key))}
                  />
                </li>
              ))}
            </ul>
            {servicesBad && (
              <p role="alert" className="m-0 text-[13px] text-danger">
                {t('manager.builder.services.onlyWriting')}
              </p>
            )}
          </>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {rows.map((row, index) => (
              <li
                key={row.feature}
                className="grid grid-cols-1 items-start gap-2 rounded-2xl p-4 shadow-[inset_0_0_0_1px_var(--line-2)] sm:grid-cols-[1fr_auto]"
              >
                <AmountField
                  label={t('manager.builder.settings.priceOf', {
                    name: t(`manager.contracts.feature.${row.feature}`),
                  })}
                  hint={
                    row.price
                      ? money(row.price)
                      : free && row.price === 0
                        ? t('manager.builder.prices.free')
                        : t('manager.builder.prices.none')
                  }
                  value={row.price}
                  onChange={(price) => change(index, { price })}
                />
                <Switch
                  label={t('manager.builder.prices.offered')}
                  checked={row.is_active && (free ? row.price !== null : !!row.price)}
                  disabled={free ? row.price === null : !row.price}
                  onChange={(is_active) => change(index, { is_active })}
                />
              </li>
            ))}
          </ul>
        )}
        {listing && addable.length > 0 && (
          <AddService
            options={addable}
            first={!listed}
            onAdd={(key) => {
              const kind = addable.find((item) => item.key === key);
              if (kind) setServices([...services, { key, name: kind.name, mode: 'fixed' }]);
            }}
          />
        )}
      </SectionCard>

      <SectionCard
        id="limits"
        variant="panel"
        title={t('manager.builder.settings.step2')}
        subtitle={t('manager.builder.settings.step2Hint')}
      >
        {limit('countries')}
        {limit('degrees')}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {amountField('min_amount')}
          {amountField('max_amount', rangeBad ? t('manager.builder.settings.rangeBad') : undefined)}
          {countField('min_applies')}
          {countField(
            'max_applies',
            appliesBad ? t('manager.builder.settings.appliesBad') : undefined,
          )}
        </div>
        <p className="m-0 text-[13px] leading-6 text-text-2">
          {t('manager.builder.settings.outsideRange')}
        </p>
      </SectionCard>

      <SectionCard
        id="rules"
        variant="panel"
        title={t('manager.builder.settings.step3')}
        subtitle={t('manager.builder.rules.subtitle')}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {numberField('approval_above', 100)}
          {numberField('min_prepayment', 100)}
          {numberField('max_instalments', 12)}
        </div>
        {steps('discounts', DISCOUNT_STEPS, 'manager.builder.rules.percent')}
        {steps('durations', DURATION_STEPS, 'manager.builder.rules.months')}
      </SectionCard>

      <SaveBar
        dirty={dirty}
        message={t(dirty ? 'manager.builder.settings.unsaved' : 'manager.builder.settings.clean')}
      >
        {dirty && (
          <Button
            variant="outline"
            onClick={() => {
              setRows(data.prices);
              setForm(data.rules);
              setServices(listing?.rows ?? []);
              setPrice(listing?.price ?? null);
            }}
          >
            {t('manager.builder.settings.undo')}
          </Button>
        )}
        <Button disabled={!dirty || !valid || saving} onClick={save}>
          {t('manager.builder.save')}
        </Button>
      </SaveBar>
    </div>
  );
}
// endregion

/** Adds a service from the catalog; the first one moves the kind from per-service prices to one price. */
function AddService({
  options,
  first,
  onAdd,
}: {
  options: { key: string; name: string }[];
  first: boolean;
  onAdd: (key: string) => void;
}) {
  const { t } = useTranslation('sales');
  const [key, setKey] = useState(options[0]?.key ?? '');
  const chosen = options.some((item) => item.key === key) ? key : (options[0]?.key ?? '');
  return (
    <div className="flex flex-col gap-2 rounded-2xl p-4 shadow-[inset_0_0_0_1px_var(--line-2)]">
      {first && (
        <p className="m-0 text-[13px] leading-6 text-text-2">
          {t('manager.builder.services.intro')}
        </p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <SelectField
            label={t('manager.builder.services.add')}
            value={chosen}
            onChange={setKey}
            options={options.map((item) => ({ value: item.key, label: item.name }))}
          />
        </div>
        <Button variant="outline" disabled={!chosen} onClick={() => onAdd(chosen)}>
          {t('manager.builder.services.addButton')}
        </Button>
      </div>
    </div>
  );
}

// region Versions
function Versions({ data }: { data: ContractBuilder }) {
  const { t } = useTranslation('sales');
  return (
    <SectionCard
      id="versions"
      variant="panel"
      title={t('manager.builder.versions.title')}
      subtitle={t('manager.builder.versions.subtitle')}
    >
      {data.versions.length === 0 ? (
        <EmptyState>{t('manager.builder.versions.empty')}</EmptyState>
      ) : (
        <ol className="m-0 flex list-none flex-col p-0">
          {data.versions.map((version, index) => (
            <VersionRow key={version.number} version={version} current={index === 0} />
          ))}
        </ol>
      )}
    </SectionCard>
  );
}

function VersionRow({ version, current }: { version: TextVersion; current: boolean }) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  return (
    <li className="flex gap-3 py-4 shadow-[inset_0_1px_0_var(--hair)] first:shadow-none">
      <span
        aria-hidden="true"
        className={`flex size-10 flex-none items-center justify-center rounded-xl text-sm font-bold ${current ? 'bg-primary text-on-primary' : 'bg-tint text-primary-text'}`}
      >
        {f.number(version.number)}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-bold">
            {version.note || t('manager.builder.versions.first')}
          </span>
          {current && (
            <Chip tone="good" small>
              {t('manager.builder.versions.current')}
            </Chip>
          )}
        </span>
        <span className="text-[13px] text-text-2">
          {t('manager.builder.versions.meta', {
            n: f.number(version.number),
            clauses: f.number(version.clauses),
          })}
          {version.author && ` · ${version.author}`}
          {' · '}
          <time dateTime={version.created_at}>{f.timeAgo(version.created_at)}</time>
        </span>
        {version.changes
          .filter((change) => change.kind === 'changed' && change.before !== null)
          .map((change) => (
            <p
              key={change.title + change.text}
              className="m-0 rounded-xl bg-canvas p-3 text-sm leading-7"
            >
              <DiffText
                before={change.before ?? ''}
                after={change.text}
                addedLabel={t('manager.approvals.clauses.addedText')}
                removedLabel={t('manager.approvals.clauses.removedText')}
              />
            </p>
          ))}
      </div>
    </li>
  );
}
// endregion
