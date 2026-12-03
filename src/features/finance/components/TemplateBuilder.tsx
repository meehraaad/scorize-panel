import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ChoiceGroup, TextAreaField } from '@/components/ui/Choices';
import { Notice } from '@/components/ui/Notice';
import { TagList } from '@/components/ui/Tags';
import { TextField } from '@/components/ui/TextField';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import type { DryRun, SmsTemplate, SmsToken, SmsUnit } from '../api';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import {
  useActivateTemplate,
  useArchiveTemplate,
  useDryRun,
  useSaveTemplate,
  useTokenise,
} from '../mutations';
import {
  buildParts,
  coveredBy,
  guessOther,
  isDirection as isDirectionRole,
  missingRoles,
  otherWordOf,
  rolesFor,
  rolesFromParts,
  templateProblem,
  type Role,
} from '../smsParts';

const UNITS: readonly SmsUnit[] = ['rial', 'toman'];
const MAX_SAMPLE = 1000;
const MAX_SAMPLES = 10;
// How each role looks on its token (tokens only, both themes).
const ROLE_CLASS: Record<Role, string> = {
  fixed: 'bg-surface shadow-[inset_0_0_0_1px_var(--line-2)]',
  keyword_in: 'bg-good-tint text-good shadow-[inset_0_0_0_1px_var(--good)] font-semibold',
  keyword_out: 'bg-warn-tint text-warn shadow-[inset_0_0_0_1px_var(--warn)] font-semibold',
  amount: 'bg-tint text-primary-text shadow-[inset_0_0_0_1px_var(--primary)]',
  card: 'bg-info-tint text-info shadow-[inset_0_0_0_1px_var(--info)]',
  date: 'bg-good-tint text-good shadow-[inset_0_0_0_1px_var(--good)]',
  time: 'bg-good-tint text-good shadow-[inset_0_0_0_1px_var(--good)]',
  datetime: 'bg-good-tint text-good shadow-[inset_0_0_0_1px_var(--good)]',
  balance: 'bg-info-tint text-info shadow-[inset_0_0_0_1px_var(--line-2)]',
  reference: 'bg-tint text-primary-text shadow-[inset_0_0_0_1px_var(--line-2)]',
  ignore: 'bg-neutral-tint text-neutral shadow-[inset_0_0_0_1px_var(--line-2)] line-through',
  rest: 'bg-neutral-tint text-neutral shadow-[inset_0_0_0_1px_var(--line-2)] line-through',
};

/**
 * One template in the builder (canvas board 6): its sample and senders, the marks on the sample's
 * tokens, and the dry run on every sample. A dry run stores nothing. Saving an active template makes
 * a new version (deposits keep the one that read them); only a saved draft whose first sample reads,
 * and that no other active template also reads, can be activated (Django checks both again).
 */
export function TemplateBuilder({
  template,
  sample: startSample = '',
  onSaved,
}: {
  template: SmsTemplate | null;
  /** A new template's first sample (a real unread message, to sanitise before saving). */
  sample?: string;
  onSaved: (template: SmsTemplate) => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const tokenise = useTokenise();
  const dryRun = useDryRun();
  const save = useSaveTemplate();
  const activate = useActivateTemplate();
  const archive = useArchiveTemplate();
  const [name, setName] = useState(template?.name ?? '');
  const [unit, setUnit] = useState<SmsUnit>(template?.unit ?? 'rial');
  const [senders, setSenders] = useState<string[]>(template?.senders ?? []);
  const [sender, setSender] = useState('');
  const [sample, setSample] = useState(template?.samples[0] ?? startSample);
  const [extras, setExtras] = useState<string[]>(template?.samples.slice(1) ?? []);
  const [extra, setExtra] = useState('');
  const [tokens, setTokens] = useState<SmsToken[] | null>(null);
  // The sample text the tokens (and so the marks) came from.
  const [readText, setReadText] = useState<string | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  // The bank's word for the other way than the marked one (one template reads both).
  const [other, setOther] = useState('');
  const [current, setCurrent] = useState<number | null>(null);
  const [unmapped, setUnmapped] = useState(false);
  const [result, setResult] = useState<DryRun | null>(null);
  // The saved parts as the builder writes them (fixed runs may be split differently): what "changed" compares to.
  const [baseline, setBaseline] = useState(template?.parts ?? null);
  const run = useRef(0);
  const archived = template?.status === 'archived';
  const failed = (error: unknown) => toast.error(t(financeError(error)));

  const read = (text: string, fromTemplate: boolean) =>
    tokenise.mutate(text, {
      onSuccess: ({ tokens: found }) => {
        const mapped = fromTemplate && template ? rolesFromParts(found, template.parts) : null;
        const marked = mapped?.find(isDirectionRole);
        const saved = template && marked ? otherWordOf(template.parts, marked) : '';
        setTokens(found);
        setReadText(text);
        setRoles(mapped ?? found.map(() => 'fixed'));
        setOther(mapped ? saved : '');
        if (mapped) setBaseline(buildParts(found, mapped, saved));
        setUnmapped(fromTemplate && mapped === null);
        setCurrent(found.findIndex((token) => token.kind === 'num'));
        setResult(null);
      },
      onError: failed,
    });

  // A saved template opens with its marks on its first sample.
  useEffect(() => {
    if (template?.samples[0]) read(template.samples[0], true);
    // Once, for the template this builder was opened with (the page gives each its own key).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const parts = useMemo(
    () => (tokens ? buildParts(tokens, roles, other) : []),
    [tokens, roles, other],
  );
  const marked = roles.find(isDirectionRole);
  const missing = useMemo(() => (tokens ? missingRoles(roles) : []), [tokens, roles]);
  const problem = useMemo(
    () => (tokens ? templateProblem(tokens, roles, other) : null),
    [tokens, roles, other],
  );
  const samples = useMemo(
    () => [sample, ...extras].filter((text) => text.trim()),
    [sample, extras],
  );
  // The sample was edited after it was read: the marks belong to the old text, so nothing is tried or saved.
  const stale = tokens !== null && readText !== null && sample !== readText;
  const ready = tokens !== null && missing.length === 0 && !problem && !stale;
  const body = { name: name.trim(), unit, senders, parts, samples };
  const dirty =
    !template ||
    JSON.stringify(body) !==
      JSON.stringify({
        name: template.name,
        unit: template.unit,
        senders: template.senders,
        parts: baseline ?? template.parts,
        samples: template.samples,
      });

  // The dry run follows the marks, the unit, the senders and the samples (a moment after the last change).
  const key = JSON.stringify([parts, unit, senders, samples]);
  useEffect(() => {
    if (!ready) return;
    const id = ++run.current;
    const timer = window.setTimeout(() => {
      dryRun.mutate(
        { parts, unit, senders, samples, template: template?.id },
        { onSuccess: (answer) => id === run.current && setResult(answer) },
      );
    }, 400);
    return () => window.clearTimeout(timer);
    // `key` stands for its parts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);

  // Typing in a field re-renders the builder: the token grid only follows the sample and its marks.
  const covered = useMemo(() => (tokens ? coveredBy(tokens, roles) : []), [tokens, roles]);
  const token = current !== null && current >= 0 ? tokens?.[current] : undefined;
  const first = result?.results[0];
  const clashes = (first?.clashes.length ?? 0) + (first?.other?.clashes.length ?? 0) > 0;
  const replaces = new Set(
    (result?.results ?? []).flatMap((row) => [...row.replaces, ...(row.other?.replaces ?? [])]),
  ).size;
  const reads = Boolean(first?.reading) && !clashes && !result?.error;
  const lines = useMemo(() => (tokens ? splitLines(tokens) : []), [tokens]);

  const submit = () =>
    save.mutate(
      { id: template?.id, ...body },
      {
        onSuccess: (saved) => {
          toast.success(
            t(saved.id !== template?.id && template ? 'templates.newVersion' : 'templates.saved'),
          );
          onSaved(saved);
        },
        onError: failed,
      },
    );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {archived && <Notice tone="info">{t('templates.archivedNote')}</Notice>}
      {template?.status === 'active' && <Notice tone="info">{t('templates.activeNote')}</Notice>}

      <Card aria-labelledby="tpl-step-1" className="flex flex-col gap-4 p-5 lg:p-7">
        <h2 id="tpl-step-1" className="m-0 font-display text-lg font-bold">
          {t('templates.step1')}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField
            label={t('templates.name')}
            maxLength={64}
            value={name}
            disabled={archived}
            onChange={(event) => setName(event.target.value)}
          />
          <ChoiceGroup
            legend={t('templates.unit')}
            look="duo"
            value={unit}
            onChange={setUnit}
            options={UNITS.map((value) => ({ value, label: t(`templates.units.${value}`) }))}
          />
        </div>
        <div className="flex flex-col gap-2">
          <TagList
            label={t('templates.senders')}
            tags={senders}
            latin
            removeLabel={(tag) => t('accounts.removeSender', { sender: tag })}
            onRemove={(tag) => setSenders(senders.filter((item) => item !== tag))}
            disabled={archived}
          />
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const value = sender.trim();
              if (!value || value.length > 32) return;
              setSenders([...new Set([...senders, value])].sort());
              setSender('');
            }}
          >
            <div className="min-w-48 flex-1">
              <TextField
                label={t('templates.addSender')}
                hint={t('templates.senderHint')}
                dir="ltr"
                latinDigits
                maxLength={32}
                value={sender}
                disabled={archived}
                onChange={(event) => setSender(event.target.value)}
              />
            </div>
            <Button variant="outline" type="submit" disabled={!sender.trim() || archived}>
              {t('accounts.addSenderAction')}
            </Button>
          </form>
        </div>
        <TextAreaField
          label={t('templates.sample')}
          hint={t('templates.sampleHint')}
          rows={5}
          maxLength={MAX_SAMPLE}
          dir="auto"
          value={sample}
          disabled={archived}
          onChange={(event) => setSample(event.target.value)}
        />
        <Button
          variant="outline"
          className="self-start"
          disabled={!sample.trim() || tokenise.isPending || archived}
          onClick={() => read(sample, false)}
        >
          {t(tokens ? 'templates.readAgain' : 'templates.read')}
        </Button>
      </Card>

      {tokens && (
        <Card aria-labelledby="tpl-step-2" className="flex flex-col gap-4 p-5 lg:p-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="tpl-step-2" className="m-0 font-display text-lg font-bold">
              {t('templates.step2')}
            </h2>
            <span className="text-sm text-text-2">{t('templates.step2Hint')}</span>
          </div>
          {unmapped && <Notice tone="warn">{t('templates.unmapped')}</Notice>}
          {stale && <Notice tone="warn">{t('templates.stale')}</Notice>}
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,17rem)]">
            <TokenGrid
              lines={lines}
              covered={covered}
              roles={roles}
              current={current}
              disabled={archived}
              onPick={setCurrent}
            />
            {token && current !== null && (
              <div className="flex flex-col gap-3">
                <ChoiceGroup
                  legend={t('templates.isWhat', { text: token.text })}
                  look="pills"
                  value={roles[current] ?? 'fixed'}
                  onChange={(role) => {
                    if (isDirectionRole(role)) {
                      const guess = guessOther(token.text);
                      if (guess) setOther(guess);
                    }
                    setRoles((all) =>
                      all.map((value, index) => (index === current ? role : value)),
                    );
                  }}
                  options={rolesFor(token).map((role) => ({
                    value: role,
                    label: t(`templates.roles.${role}`),
                  }))}
                />
                <p className="m-0 text-sm leading-7 text-text-2">
                  {t(`templates.roleHint.${roles[current] ?? 'fixed'}`)}
                </p>
                {isDirectionRole(roles[current]) && (
                  <TextField
                    label={t(
                      roles[current] === 'keyword_in'
                        ? 'templates.otherWord.out'
                        : 'templates.otherWord.in',
                    )}
                    hint={t('templates.otherWordHint')}
                    dir="auto"
                    maxLength={64}
                    value={other}
                    disabled={archived}
                    onChange={(event) => setOther(event.target.value)}
                  />
                )}
              </div>
            )}
          </div>
        </Card>
      )}

      {tokens && (
        <Card aria-labelledby="tpl-step-3" className="flex flex-col gap-4 p-5 lg:p-7">
          <h2 id="tpl-step-3" className="m-0 font-display text-lg font-bold">
            {t('templates.step3')}
          </h2>
          {missing.length > 0 ? (
            <Notice tone="warn">
              {t('templates.missing', {
                list: f.list(missing.map((role) => t(`templates.roles.${role}`))),
              })}
            </Notice>
          ) : problem ? (
            <Notice tone="warn">{t(`templates.problem.${problem}`)}</Notice>
          ) : result?.error ? (
            <Notice tone="error">{t('templates.compileError')}</Notice>
          ) : (
            <div
              role="status"
              className={`flex flex-col gap-2 rounded-2xl p-4 ${reads ? 'bg-good-tint' : 'bg-warn-tint'}`}
            >
              <span className={`font-semibold ${reads ? 'text-good' : 'text-warn'}`}>
                {!first
                  ? t('templates.trying')
                  : clashes
                    ? t('templates.clash')
                    : first.reading
                      ? t('templates.reads')
                      : t('templates.noRead')}
              </span>
              {first?.reading && (
                <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  <dt className="text-text-2">{t('compare.amount')}</dt>
                  <dd className="m-0 tabular-nums">
                    {first.reading.unit === 'rial'
                      ? t('templates.amountRial', {
                          toman: m.toman(first.reading.amount),
                          rial: f.number(first.reading.raw_amount),
                        })
                      : m.toman(first.reading.amount)}
                  </dd>
                  <dt className="text-text-2">{t('templates.card')}</dt>
                  <dd className="m-0 tabular-nums">•••• {f.digits(first.reading.card_tail)}</dd>
                  <dt className="text-text-2">{t('templates.bankTime')}</dt>
                  <dd className="m-0 tabular-nums">
                    {first.reading.occurred_at
                      ? f.dateTime(first.reading.occurred_at)
                      : t('templates.noTime')}
                  </dd>
                  <dt className="text-text-2">{t('templates.direction')}</dt>
                  <dd className="m-0">
                    {t(first.reading.direction === 'out' ? 'templates.out' : 'templates.in')}
                  </dd>
                  {first.reading.balance != null && (
                    <>
                      <dt className="text-text-2">{t('templates.roles.balance')}</dt>
                      <dd className="m-0 tabular-nums">{m.toman(first.reading.balance)}</dd>
                    </>
                  )}
                  {first.reading.reference && (
                    <>
                      <dt className="text-text-2">{t('templates.roles.reference')}</dt>
                      <dd className="m-0 tabular-nums">{f.digits(first.reading.reference)}</dd>
                    </>
                  )}
                </dl>
              )}
            </div>
          )}

          {missing.length === 0 && !result?.error && first?.reading && marked && (
            <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-text-2">
              {!other.trim() ? (
                t(marked === 'keyword_in' ? 'templates.oneWay.in' : 'templates.oneWay.out')
              ) : first.other ? (
                <>
                  {t('templates.otherWay', {
                    direction: t(
                      first.reading.direction === 'in' ? 'templates.out' : 'templates.in',
                    ),
                  })}
                  <Chip
                    tone={
                      first.other.clashes.length ? 'info' : first.other.reading ? 'good' : 'neutral'
                    }
                    small
                  >
                    {first.other.clashes.length
                      ? t('templates.sampleClash')
                      : first.other.reading
                        ? t('templates.otherReads')
                        : t('templates.otherNoRead')}
                  </Chip>
                </>
              ) : null}
            </p>
          )}
          {replaces > 0 && reads && (
            <Notice tone="info">{t('templates.replaces', { n: f.number(replaces) })}</Notice>
          )}

          <div className="flex flex-col gap-2">
            <h3 className="m-0 text-sm font-semibold text-text-2">{t('templates.others')}</h3>
            {extras.length === 0 && (
              <span className="text-sm text-text-2">{t('templates.othersHint')}</span>
            )}
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {extras.map((text, index) => {
                const row = ready && !result?.error ? result?.results[index + 1] : undefined;
                return (
                  <li
                    key={`${String(index)}-${text}`}
                    className="flex items-center gap-3 rounded-2xl p-3 shadow-[inset_0_0_0_1px_var(--line-2)]"
                  >
                    <span dir="auto" className="min-w-0 flex-1 truncate text-sm">
                      {text}
                    </span>
                    {row && (
                      <Chip
                        tone={row.clashes.length ? 'info' : row.reading ? 'good' : 'neutral'}
                        small
                      >
                        {row.clashes.length
                          ? t('templates.sampleClash')
                          : row.reading
                            ? t('templates.sampleReads', { amount: m.toman(row.reading.amount) })
                            : t('templates.sampleSkipped')}
                      </Chip>
                    )}
                    {!archived && (
                      <Button
                        variant="quiet"
                        aria-label={t('templates.removeSample')}
                        onClick={() => setExtras(extras.filter((_, other) => other !== index))}
                      >
                        {t('templates.remove')}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            {!archived && extras.length + 1 < MAX_SAMPLES && (
              <div className="flex flex-col gap-2">
                <TextAreaField
                  label={t('templates.addSample')}
                  hint={t('templates.addSampleHint')}
                  rows={2}
                  maxLength={MAX_SAMPLE}
                  dir="auto"
                  value={extra}
                  onChange={(event) => setExtra(event.target.value)}
                />
                <Button
                  variant="outline"
                  className="self-start"
                  disabled={!extra.trim()}
                  onClick={() => {
                    setExtras([...extras, extra]);
                    setExtra('');
                  }}
                >
                  {t('templates.addSampleAction')}
                </Button>
              </div>
            )}
          </div>

          <p className="m-0 text-xs leading-6 text-text-2">{t('templates.privacy')}</p>
          {!archived && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={!dirty || !ready || !name.trim() || save.isPending}
                onClick={submit}
              >
                {t(template?.status === 'active' ? 'templates.saveVersion' : 'templates.saveDraft')}
              </Button>
              {template?.status === 'draft' && (
                <Button
                  disabled={dirty || !reads || senders.length === 0 || activate.isPending}
                  onClick={() =>
                    activate.mutate(template.id, {
                      onSuccess: () => toast.success(t('templates.activated')),
                      onError: failed,
                    })
                  }
                >
                  {t('templates.activate')}
                </Button>
              )}
              {template && (
                <Button
                  variant="danger"
                  disabled={archive.isPending}
                  onClick={() =>
                    archive.mutate(template.id, {
                      onSuccess: () => toast.success(t('templates.archived')),
                      onError: failed,
                    })
                  }
                >
                  {t('templates.archive')}
                </Button>
              )}
            </div>
          )}
          {template?.status === 'draft' && !archived && (dirty || senders.length === 0) && (
            <span className="text-xs text-text-2">
              {t(dirty ? 'templates.saveFirst' : 'templates.senderFirst')}
            </span>
          )}
        </Card>
      )}
    </div>
  );
}

/** The sample's tokens line by line, each with its index (line breaks themselves are not shown). */
function splitLines(tokens: SmsToken[]) {
  const lines: { token: SmsToken; index: number }[][] = [[]];
  tokens.forEach((token, index) => {
    if (token.kind === 'nl') lines.push([]);
    else lines.at(-1)?.push({ token, index });
  });
  return lines.filter((line) => line.length > 0);
}

/** The sample's tokens to tap, one row per line of the message. */
const TokenGrid = memo(function TokenGrid({
  lines,
  covered,
  roles,
  current,
  disabled,
  onPick,
}: {
  lines: ReturnType<typeof splitLines>;
  covered: boolean[];
  roles: Role[];
  current: number | null;
  disabled: boolean;
  onPick: (index: number) => void;
}) {
  const { t } = useTranslation('finance');
  return (
    <div dir="auto" className="flex flex-col gap-2 rounded-2xl bg-canvas p-4">
      {lines.map((line) => (
        <div key={line[0]?.index ?? 0} className="flex flex-wrap gap-1.5">
          {line.map(({ token: item, index }) =>
            covered[index] ? (
              <span
                key={index}
                className={`rounded-lg px-2 py-1.5 text-sm opacity-60 ${ROLE_CLASS.rest}`}
              >
                {item.text}
              </span>
            ) : (
              <button
                key={index}
                type="button"
                aria-pressed={current === index}
                aria-label={t('templates.tokenLabel', {
                  text: item.text,
                  role: t(`templates.roles.${roles[index] ?? 'fixed'}`),
                })}
                disabled={disabled}
                onClick={() => onPick(index)}
                className={`min-h-9 rounded-lg px-2 py-1 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  ROLE_CLASS[roles[index] ?? 'fixed']
                } ${current === index ? 'outline-2 outline-offset-2 outline-primary' : ''}`}
              >
                {item.text}
              </button>
            ),
          )}
        </div>
      ))}
    </div>
  );
});
