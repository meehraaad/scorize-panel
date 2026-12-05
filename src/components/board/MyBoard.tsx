import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { SearchField } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { PageWorkspace } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { TextField } from '@/components/ui/TextField';
import { NewTaskButton, NewTaskDialog } from '@/components/tasks/NewTask';
import type { Slots } from '@/components/tasks/CalendarSlots';
import {
  MAX_COLUMNS,
  candidatesQuery,
  myBoardQuery,
  useCardChange,
  useColumnChange,
  type BoardCard,
  type BoardColumn,
  type BoardPanel,
  type BoardScope,
  type BoardTask,
} from '@/lib/boards/api';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { KanbanBoard } from './KanbanBoard';

/** Lane dots, in turn. */
const DOTS = ['bg-primary', 'bg-info', 'bg-warn', 'bg-good'] as const;
const SEARCH_MIN = 2;
/** The empty board's starting layouts: a personal day, a team's flow, or names of my own. */
const LAYOUTS = ['day', 'flow', 'blank'] as const;
type Layout = (typeof LAYOUTS)[number];

/** The tasks page with one task open. */
const taskHref = (panel: BoardPanel, task: number) =>
  `/tasks?${new URLSearchParams({ panel, task: String(task) }).toString()}`;

/**
 * «برد من» (meeting0, canvas 6A/6B): my own board in a panel, which only I see. Columns I name and
 * order; on them my tasks, dragged by their grip (onto a card: before it) or moved from their
 * window. A card only arranges a task: moving or removing it never changes the task. With no
 * columns yet, a column to name or the three suggested ones. `top`: above the heading (the tasks
 * hub's tabs); `switcher`: beside the actions (the team board's «برد فروش | برد من»).
 * Needs the `tasks` namespace on the route.
 */
export function MyBoardView({
  panel,
  scope = 'mine',
  top,
  switcher,
  slots,
}: {
  panel: BoardPanel;
  /** `team`: the panel's team board (meeting0 round 2): its admin keeps it, each moves their own. */
  scope?: BoardScope;
  top?: ReactNode;
  switcher?: ReactNode;
  /** The composer's «از تقویم» (the panel's week). */
  slots?: Slots | undefined;
}) {
  const { t } = useTranslation('tasks');
  const { data, isPending, isError } = useQuery(myBoardQuery(panel, scope));
  const columns = data?.columns ?? [];
  const manage = data?.can_manage ?? false;
  const team = scope === 'team';
  const [naming, setNaming] = useState(false);

  return (
    <PageWorkspace fullscreen={false} onExitFullscreen={() => undefined}>
      <div className="flex flex-none flex-col gap-3 border-y border-hair bg-surface px-4 py-4 lg:px-6">
        {top}
        <PageHeader
          size="workspace"
          title={t(team ? 'board.teamTitle' : 'board.title')}
          subtitle={
            <span
              title={t(team ? 'board.teamHint' : 'board.private')}
              className="inline-flex h-6 items-center gap-1.5 rounded-full bg-neutral-tint px-2.5 text-caption font-semibold text-text-2"
            >
              <Icon name={team ? 'users' : 'lock'} size={12} />
              {t(team ? 'board.teamBadge' : 'board.privateBadge')}
              <span className="sr-only">{t(team ? 'board.teamHint' : 'board.private')}</span>
            </span>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {switcher}
              {(!team || manage) && <NewTaskButton panel={panel} slots={slots} />}
            </div>
          }
        />
      </div>
      {isError ? (
        <p role="alert" className="m-0 p-6 text-sm text-text-2">
          {t('board.error')}
        </p>
      ) : isPending ? (
        <div aria-busy="true" className="flex-1 animate-pulse bg-board" />
      ) : columns.length === 0 ? (
        manage ? (
          <EmptyBoard panel={panel} scope={scope} />
        ) : (
          <TeamWaiting />
        )
      ) : (
        <Board
          panel={panel}
          scope={scope}
          manage={manage}
          columns={columns}
          slots={slots}
          onNewColumn={columns.length < MAX_COLUMNS ? () => setNaming(true) : undefined}
        />
      )}
      <NewColumnDialog panel={panel} scope={scope} open={naming} onClose={() => setNaming(false)} />
    </PageWorkspace>
  );
}

function Board({
  panel,
  scope,
  manage,
  columns,
  slots,
  onNewColumn,
}: {
  panel: BoardPanel;
  scope: BoardScope;
  manage: boolean;
  columns: BoardColumn[];
  slots: Slots | undefined;
  /** The dashed «+» after the last column (under the cap). */
  onNewColumn: (() => void) | undefined;
}) {
  const { t } = useTranslation('tasks');
  const move = useCardChange(panel, scope);
  const [editing, setEditing] = useState<BoardColumn | null>(null);
  const [adding, setAdding] = useState<BoardColumn | null>(null);
  // «کار تازه» from a column's picker: the composer, with that column picked.
  const [composing, setComposing] = useState<BoardColumn | null>(null);
  const [opened, setOpened] = useState<BoardCard | null>(null);
  const [now] = useState(() => Date.now());
  const cards = columns.flatMap((column) => column.cards);

  return (
    <>
      <KanbanBoard
        label={t(scope === 'team' ? 'board.teamTitle' : 'board.title')}
        open
        tabsLabel={t('board.columns')}
        after={
          manage &&
          onNewColumn && (
            <button
              type="button"
              onClick={onNewColumn}
              aria-label={t('board.newColumn')}
              title={t('board.newColumn')}
              className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border-[1.5px] border-dashed border-line-2 text-text-2 hover:border-primary hover:text-primary-text focus-visible:outline-2 focus-visible:outline-focus"
            >
              <Icon name="plus" size={18} />
            </button>
          )
        }
        sortable
        lanes={columns.map((column, index) => ({
          id: column.id,
          title: column.name,
          dot: DOTS[index % DOTS.length] ?? 'bg-primary',
        }))}
        cards={cards}
        laneOf={(card) => card.column}
        canDrag={(card) => card.can_move}
        onMove={(card, column, before) =>
          move.mutate(
            { kind: 'move', card: card.id, column, before: before?.id ?? null },
            { onError: () => toast.error(t('board.failed')) },
          )
        }
        renderCard={(card) => <CardFace card={card} now={now} onOpen={() => setOpened(card)} />}
        emptyText={t('board.emptyColumn')}
        limitLabel={(count) => count}
        laneActions={(lane) =>
          manage && (
            <button
              type="button"
              onClick={() => setEditing(columns.find((column) => column.id === lane.id) ?? null)}
              aria-label={t('board.columnMenu', { name: lane.title })}
              className="flex size-9 cursor-pointer items-center justify-center rounded-full text-text-2 hover:bg-surface focus-visible:outline-2 focus-visible:outline-focus"
            >
              <Icon name="more" size={18} />
            </button>
          )
        }
        laneFooter={(lane) => {
          if (!manage) return null;
          // Right under the cards: «+ کار»; its full words are its name and tooltip.
          const label = t(scope === 'team' ? 'board.team.addTask' : 'board.addTask');
          return (
            <button
              type="button"
              onClick={() => setAdding(columns.find((column) => column.id === lane.id) ?? null)}
              aria-label={label}
              title={label}
              className="mt-1.5 inline-flex min-h-tap flex-none cursor-pointer items-center gap-2 self-stretch rounded-xl px-3 text-small font-semibold text-text-2 hover:bg-surface hover:text-primary-text focus-visible:outline-2 focus-visible:outline-focus"
            >
              <Icon name="plus" size={16} />
              {t('board.addShort')}
            </button>
          );
        }}
      />
      {editing && (
        <ColumnDialog
          key={editing.id}
          panel={panel}
          scope={scope}
          column={editing}
          columns={columns}
          onClose={() => setEditing(null)}
        />
      )}
      {adding && (
        <AddTaskDialog
          panel={panel}
          scope={scope}
          column={adding}
          onClose={() => setAdding(null)}
          onNew={() => {
            setComposing(adding);
            setAdding(null);
          }}
        />
      )}
      {composing && (
        <NewTaskDialog
          open
          panel={panel}
          slots={slots}
          into={{ board: scope, column: composing.id }}
          onClose={() => setComposing(null)}
        />
      )}
      {opened && (
        <CardDialog
          key={opened.id}
          panel={panel}
          scope={scope}
          manage={manage}
          card={opened}
          columns={columns}
          onClose={() => setOpened(null)}
        />
      )}
    </>
  );
}

/** A card's face: its task, a tag (whose, late, done) and when it is due; it opens the card's window. */
function CardFace({ card, now, onOpen }: { card: BoardCard; now: number; onOpen: () => void }) {
  const { t } = useTranslation('tasks');
  const f = useFormat();
  const { task } = card;
  const late = !task.done && new Date(task.due_at).getTime() < now;
  const tag = task.done ? 'done' : late ? 'late' : task.kind === 'mine' ? 'mine' : 'request';
  const tone = {
    done: 'bg-good-tint text-good',
    late: 'bg-warn-tint text-urgent',
    mine: 'bg-neutral-tint text-text-2',
    request: 'bg-tint text-primary-text',
  }[tag];
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t('board.openCard', { text: task.text })}
      className="flex w-full cursor-pointer flex-col gap-3 rounded-2xl bg-surface p-4 pe-11 text-start shadow-board-card hover:shadow-[inset_0_0_0_1px_var(--line-3)] focus-visible:outline-2 focus-visible:outline-focus"
    >
      <span
        className={`text-sm leading-7 font-bold [overflow-wrap:anywhere] ${task.done ? 'text-text-2 line-through' : ''}`}
      >
        {task.text}
      </span>
      <span className="flex flex-wrap items-center justify-between gap-1.5">
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tone}`}>
          {t(`board.tag.${tag}`)}
        </span>
        <span className="text-xs text-text-2">
          {card.who && `${card.who} · `}
          {task.timed
            ? t('board.due', { day: f.dateShort(task.due_at), time: f.time(task.due_at) })
            : t('board.dueDay', { day: f.dateShort(task.due_at) })}
        </span>
      </span>
    </button>
  );
}

/** The empty board's mark: three columns, tallest first. */
function BoardMark({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 34 34"
      aria-hidden="true"
      className="text-primary"
      fill="currentColor"
    >
      <rect x="23" y="5" width="8" height="24" rx="3" />
      <rect x="13" y="5" width="8" height="16" rx="3" opacity=".55" />
      <rect x="3" y="5" width="8" height="10" rx="3" opacity=".25" />
    </svg>
  );
}

/** Two faint cards under a column that isn't made yet. */
function GhostCards() {
  return (
    <span aria-hidden="true" className="flex flex-col gap-3 max-sm:hidden">
      <span className="flex h-20 animate-pulse flex-col justify-center gap-2.5 rounded-2xl bg-surface px-4">
        <span className="h-1.5 w-2/3 rounded-full bg-line-2" />
        <span className="h-1.5 w-1/2 rounded-full bg-hair" />
      </span>
      <span className="flex h-20 animate-pulse flex-col justify-center gap-2.5 rounded-2xl bg-surface px-4 opacity-50">
        <span className="h-1.5 w-1/2 rounded-full bg-hair" />
        <span className="h-1.5 w-1/2 rounded-full bg-hair" />
      </span>
    </span>
  );
}

/**
 * No columns yet: the board shows itself. Its columns stand faint with their names ready to edit,
 * from a starting layout (a day, a flow, or blank); «ساختن برد» makes the named ones.
 */
function EmptyBoard({ panel, scope }: { panel: BoardPanel; scope: BoardScope }) {
  const { t } = useTranslation('tasks');
  const f = useFormat();
  const change = useColumnChange(panel, scope);
  const team = scope === 'team';
  const namesOf = (layout: Layout) =>
    layout === 'day'
      ? [t('board.suggested.today'), t('board.suggested.week'), t('board.suggested.waiting')]
      : layout === 'flow'
        ? [
            t('board.teamSuggested.queue'),
            t('board.teamSuggested.doing'),
            t('board.teamSuggested.done'),
          ]
        : [''];
  const [layout, setLayout] = useState<Layout>(team ? 'flow' : 'day');
  const [names, setNames] = useState(() => namesOf(team ? 'flow' : 'day'));
  const [checked, setChecked] = useState(false);
  const named = names.map((name) => name.trim()).filter(Boolean);
  const pick = (next: Layout) => {
    setLayout(next);
    setNames(namesOf(next));
    setChecked(false);
  };
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setChecked(true);
    if (named.length === 0) return;
    change.mutate({ kind: 'add', names: named }, { onError: () => toast.error(t('board.failed')) });
  };
  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto bg-board px-4 pt-8 pb-6 lg:px-10 lg:pt-10"
    >
      <span className="flex size-14 items-center justify-center rounded-[18px] bg-surface shadow-float">
        <BoardMark size={30} />
      </span>
      <h2 className="m-0 mt-4 text-title font-extrabold tracking-tight">
        {t('board.start.title')}
      </h2>
      <p className="m-0 mt-1.5 text-lead text-text-2">{t('board.start.text')}</p>

      <div
        role="radiogroup"
        aria-label={t('board.start.layouts')}
        className="mt-4 flex gap-1 rounded-full bg-neutral-tint p-1"
      >
        {LAYOUTS.map((item) => {
          const on = item === layout;
          return (
            <button
              key={item}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick(item)}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-4 text-small focus-visible:outline-2 focus-visible:outline-focus ${
                on
                  ? 'bg-surface font-bold shadow-board-card'
                  : 'font-semibold text-text-2 hover:text-text'
              }`}
            >
              {t(`board.start.${item}`)}
            </button>
          );
        })}
      </div>

      <div className="mt-7 flex w-full max-w-6xl flex-col flex-wrap justify-center gap-3 sm:flex-row sm:items-start lg:gap-4">
        {names.map((name, index) => (
          <div key={`${layout}-${String(index)}`} className="flex flex-col gap-3 sm:w-72">
            <label className="flex min-h-row items-center gap-2.5 rounded-2xl bg-surface px-3.5 shadow-board-card focus-within:outline-2 focus-within:outline-focus">
              <span
                aria-hidden="true"
                className={`size-2.5 flex-none rounded-full ${DOTS[index % DOTS.length] ?? 'bg-primary'}`}
              />
              <span className="sr-only">{t('board.start.nameN', { n: f.number(index + 1) })}</span>
              <input
                value={name}
                maxLength={60}
                placeholder={t('board.columnName')}
                onChange={(event) =>
                  setNames(names.map((item, at) => (at === index ? event.target.value : item)))
                }
                className="min-w-0 flex-1 border-0 bg-transparent py-2 text-body font-bold outline-none placeholder:text-text-3"
              />
              <Icon name="pen" size={16} className="flex-none text-text-3" />
            </label>
            <GhostCards />
          </div>
        ))}
        {names.length < MAX_COLUMNS && (
          <button
            type="button"
            onClick={() => setNames([...names, ''])}
            aria-label={t('board.start.more')}
            title={t('board.start.more')}
            className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-line-2 px-3.5 text-small font-semibold text-text-2 hover:border-primary hover:text-primary-text focus-visible:outline-2 focus-visible:outline-focus"
          >
            <Icon name="plus" size={18} />
            <span className="sm:hidden">{t('board.start.more')}</span>
          </button>
        )}
      </div>

      {checked && named.length === 0 && (
        <p role="alert" className="m-0 mt-4 text-small text-urgent">
          {t('board.nameRequired')}
        </p>
      )}
      <div className="mt-7 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
        <Button type="submit" size="lg" disabled={change.isPending} className="max-sm:w-full">
          {t('board.start.create')}
        </Button>
        <span className="text-label text-text-3">{t('board.start.later')}</span>
      </div>
    </form>
  );
}

/** A team board its admin hasn't laid out: its shape, faint, and the way to my own board. */
function TeamWaiting() {
  const { t } = useTranslation('tasks');
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden bg-board px-4 pt-8 lg:px-10">
      <div aria-hidden="true" className="flex justify-center gap-7 opacity-60 max-sm:hidden">
        {[3, 2, 3].map((count, lane) => (
          <span key={lane} className="flex w-72 flex-col gap-3">
            <span className="h-10 rounded-2xl bg-neutral-tint" />
            {Array.from({ length: count - 1 }, (_, at) => (
              <span key={at} className="h-20 rounded-2xl bg-surface" />
            ))}
          </span>
        ))}
      </div>
      <div className="absolute inset-0 flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3 rounded-[28px] bg-surface px-8 py-8 text-center shadow-float">
          <span className="flex size-14 items-center justify-center rounded-[18px] bg-tint text-primary-text">
            <Icon name="clock" size={26} />
          </span>
          <h2 className="m-0 text-section font-extrabold">{t('board.waiting.title')}</h2>
          <p className="m-0 text-small text-text-2">{t('board.waiting.text')}</p>
          <Link
            to="?board=mine"
            className="mt-1.5 inline-flex min-h-tap items-center gap-2 rounded-full bg-hero px-5 text-small font-bold text-on-hero focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('board.waiting.mine')}
            <Icon name="chevronEnd" size={16} />
          </Link>
        </div>
      </div>
    </div>
  );
}

/** A new column's name (the empty board's form and the new-column window). */
function ColumnForm({
  panel,
  scope,
  onDone,
}: {
  panel: BoardPanel;
  scope: BoardScope;
  onDone?: () => void;
}) {
  const { t } = useTranslation('tasks');
  const change = useColumnChange(panel, scope);
  const [name, setName] = useState('');
  const [checked, setChecked] = useState(false);
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setChecked(true);
    if (!name.trim()) return;
    change.mutate(
      { kind: 'add', names: [name.trim()] },
      { onSuccess: () => onDone?.(), onError: () => toast.error(t('board.failed')) },
    );
  };
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      <TextField
        label={t('board.columnName')}
        value={name}
        maxLength={60}
        onChange={(event) => setName(event.target.value)}
        error={checked && !name.trim() ? t('board.nameRequired') : undefined}
      />
      <Button type="submit" disabled={change.isPending}>
        {t('board.create')}
      </Button>
    </form>
  );
}

function NewColumnDialog({
  panel,
  scope,
  open,
  onClose,
}: {
  panel: BoardPanel;
  scope: BoardScope;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('tasks');
  return (
    <Dialog open={open} onClose={onClose} title={t('board.newColumn')} closeLabel={t('close')}>
      {open && <ColumnForm panel={panel} scope={scope} onDone={onClose} />}
    </Dialog>
  );
}

/** A column's window: rename it, move it earlier or later, or delete it (its cards; not their tasks). */
function ColumnDialog({
  panel,
  scope,
  column,
  columns,
  onClose,
}: {
  panel: BoardPanel;
  scope: BoardScope;
  column: BoardColumn;
  columns: BoardColumn[];
  onClose: () => void;
}) {
  const { t } = useTranslation('tasks');
  const change = useColumnChange(panel, scope);
  const [name, setName] = useState(column.name);
  const [deleting, setDeleting] = useState(false);
  const at = columns.findIndex((item) => item.id === column.id);
  const ids = columns.map((item) => item.id);
  const shift = (by: -1 | 1) => {
    const next = [...ids];
    next.splice(at, 1);
    next.splice(at + by, 0, column.id);
    change.mutate({ kind: 'order', ids: next }, { onError: () => toast.error(t('board.failed')) });
  };
  const fail = () => toast.error(t('board.failed'));
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('board.columnTitle', { name: column.name })}
      closeLabel={t('close')}
    >
      <div className="flex flex-col gap-6">
        <form
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            change.mutate(
              { kind: 'rename', id: column.id, name: name.trim() },
              { onSuccess: onClose, onError: fail },
            );
          }}
        >
          <TextField
            label={t('board.columnName')}
            value={name}
            maxLength={60}
            onChange={(event) => setName(event.target.value)}
            error={!name.trim() ? t('board.nameRequired') : undefined}
          />
          <Button type="submit" disabled={change.isPending}>
            {t('board.save')}
          </Button>
        </form>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={at === 0 || change.isPending}
            onClick={() => shift(-1)}
          >
            {t('board.earlier')}
          </Button>
          <Button
            variant="outline"
            disabled={at === columns.length - 1 || change.isPending}
            onClick={() => shift(1)}
          >
            {t('board.later')}
          </Button>
        </div>
        <div className="flex flex-col gap-2 rounded-card-sm bg-warn-tint p-4">
          <p className="m-0 text-sm leading-7">
            {t('board.deleteHint', { n: column.cards.length })}
          </p>
          <Button
            variant={deleting ? 'danger' : 'outline'}
            disabled={change.isPending}
            className="self-start"
            onClick={() =>
              deleting
                ? change.mutate(
                    { kind: 'remove', id: column.id },
                    { onSuccess: onClose, onError: fail },
                  )
                : setDeleting(true)
            }
          >
            {t(deleting ? 'board.deleteSure' : 'board.delete')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** «+ گذاشتن یکی از کارهایم»: my open tasks not on the board, found by text, into this column. */
function AddTaskDialog({
  panel,
  scope,
  column,
  onClose,
  onNew,
}: {
  panel: BoardPanel;
  scope: BoardScope;
  column: BoardColumn;
  onClose: () => void;
  /** A new task straight into this column (the composer). */
  onNew: () => void;
}) {
  const { t } = useTranslation('tasks');
  const f = useFormat();
  const [text, setText] = useState('');
  const typed = text.trim();
  const search = useDebouncedValue(typed.length >= SEARCH_MIN ? typed : '');
  const found = useQuery(candidatesQuery(panel, search, scope));
  const add = useCardChange(panel, scope);
  const put = (task: BoardTask) =>
    add.mutate(
      { kind: 'add', column: column.id, task: task.id },
      {
        onSuccess: () => toast.success(t('board.added', { name: column.name })),
        onError: () => toast.error(t('board.failed')),
      },
    );
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('board.addTitle', { name: column.name })}
      subtitle={t(scope === 'team' ? 'board.team.addHint' : 'board.addHint')}
      closeLabel={t('close')}
    >
      <div className="flex flex-col gap-4">
        <Button onClick={onNew} className="w-full gap-1.5">
          <Icon name="plus" size={18} />
          {t('board.newHere')}
        </Button>
        <SearchField
          label={t('board.search')}
          placeholder={t('board.search')}
          value={text}
          onChange={setText}
          className="w-full"
        />
        {found.isPending ? (
          <p className="m-0 text-sm text-text-2">{t('board.loading')}</p>
        ) : (found.data ?? []).length === 0 ? (
          <p className="m-0 text-sm text-text-2">{t('board.noCandidates')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {(found.data ?? []).map((task) => (
              <li key={task.id}>
                <button
                  type="button"
                  disabled={add.isPending}
                  onClick={() => put(task)}
                  className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-start shadow-[inset_0_0_0_1px_var(--line-2)] hover:bg-tint focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-60"
                >
                  <span className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">
                    {task.text}
                  </span>
                  <span className="flex-none text-xs text-text-2">{f.dateShort(task.due_at)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

/** A card's window: its task (open it on the tasks page), its column, or off the board. */
function CardDialog({
  panel,
  scope,
  manage,
  card,
  columns,
  onClose,
}: {
  panel: BoardPanel;
  scope: BoardScope;
  /** Takes cards off (the team board: its admin). */
  manage: boolean;
  card: BoardCard;
  columns: BoardColumn[];
  onClose: () => void;
}) {
  const { t } = useTranslation('tasks');
  const change = useCardChange(panel, scope);
  const fail = () => toast.error(t('board.failed'));
  return (
    <Dialog
      open
      onClose={onClose}
      title={card.task.text}
      subtitle={t('board.cardHint')}
      closeLabel={t('close')}
    >
      <div className="flex flex-col gap-5">
        {card.can_move && (
          <SelectField
            label={t('board.column')}
            value={String(card.column)}
            onChange={(value) =>
              change.mutate(
                { kind: 'move', card: card.id, column: Number(value), before: null },
                { onSuccess: onClose, onError: fail },
              )
            }
            options={columns.map((column) => ({ value: String(column.id), label: column.name }))}
          />
        )}
        <div className="flex flex-wrap gap-2">
          <Link
            to={taskHref(panel, card.task.id)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t('board.openTask')}
          </Link>
          {manage && (
            <Button
              variant="outline"
              disabled={change.isPending}
              onClick={() =>
                change.mutate(
                  { kind: 'remove', card: card.id },
                  { onSuccess: onClose, onError: fail },
                )
              }
            >
              {t('board.remove')}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
