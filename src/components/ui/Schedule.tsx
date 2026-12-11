import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { addDays, sameDay, toCalendar } from '@/lib/calendar';
import { useCalendar } from '@/lib/i18n/useCalendar';
import { useFormat } from '@/lib/i18n/useFormat';
import { Icon } from './Icon';
import { WEEK_WIDTH, useWide } from './useWide';

/** How big a block is drawn, for what it shows inside. */
export interface BlockShape {
  /** Its height, px. */
  height: number;
  /** Tall enough for a second line. */
  tall: boolean;
  /** On the narrow day timeline (finger-sized). */
  large: boolean;
  /** Whether it is the chosen one. */
  chosen: boolean;
}

/**
 * One thing at a time on the schedule: a session, a follow-up call, a free time to book. The
 * schedule places it; the item says how it looks and what it shows.
 */
export interface ScheduleItem {
  /** Unique among the items shown. */
  id: string;
  start: Date;
  minutes: number;
  /** Its kind's colour (a CSS colour, e.g. a `--cal-*` token), as `--event` inside the block. */
  color: string;
  /** Read out for the block. */
  aria: string;
  /** Can't be picked (a full time): still drawn, still counted, never chosen. */
  disabled?: boolean | undefined;
  /** The block's look (colours, padding, type size); the schedule adds its place and focus ring. */
  look: (shape: BlockShape) => string;
  /** What the block shows. */
  content: (shape: BlockShape) => ReactNode;
  /** Its dot on the narrow day strip (a background class); default its colour. */
  dot?: string | undefined;
  /** Can be dragged to another time or day (with the schedule's `onMove`; a mouse or pen). */
  movable?: boolean | undefined;
}

/**
 * A quiet note behind a stretch of a day ("2 rooms free"): drawn under the blocks, never picked,
 * not read out (say the same in the schedule's hint or the blocks' labels).
 */
export interface ScheduleMark {
  start: Date;
  minutes: number;
  label: string;
}

/** A row above the hours with a brief of each day (its tasks), like a calendar app's all-day row. */
export interface DayRow {
  /** Beside the row, and read out for it ("Tasks"). */
  label: string;
  /** A day's brief; `compact` on a day shrunk for having no items. Null leaves it empty. */
  cell: (day: Date, compact: boolean) => ReactNode;
  /**
   * A click on a day's cell (outside its brief) adds something on that day, from today on. The
   * label names that button ("New task on Sunday").
   */
  onAdd?: ((day: Date) => void) | undefined;
  addLabel?: ((day: Date) => string) | undefined;
  /**
   * A small plus under a wide day's brief (named by `addLabel`): then only that button adds.
   * Without it the whole cell is the add button.
   */
  addButton?: boolean | undefined;
  /**
   * A day with no items whose brief has things to read (HR's first days, birthdays) keeps its
   * full width on the wide week instead of shrinking.
   */
  keepsWide?: ((day: Date) => boolean) | undefined;
}

/** A day row's cell: its brief, over a button that adds on that day when the row has `onAdd`. */
function DayRowCell({
  row,
  day,
  compact,
  canAdd,
}: {
  row: DayRow;
  day: Date;
  compact: boolean;
  canAdd: boolean;
}) {
  const brief = row.cell(day, compact);
  if (!row.onAdd || !canAdd) return brief;
  const add = row.onAdd;
  if (row.addButton && !compact)
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {brief}
        <button
          type="button"
          aria-label={row.addLabel?.(day)}
          title={row.addLabel?.(day)}
          onClick={() => add(day)}
          className="mt-auto inline-flex size-10 items-center justify-center self-end rounded-full text-text-2 hover:bg-tint hover:text-primary-text focus-visible:outline-2 focus-visible:outline-focus"
        >
          <Icon name="plus" size={16} />
        </button>
      </div>
    );
  return (
    <div className="group relative flex min-h-11 min-w-0 flex-1 flex-col justify-center">
      <button
        type="button"
        aria-label={row.addLabel?.(day)}
        onClick={() => add(day)}
        className="absolute inset-0 flex cursor-copy items-center justify-center rounded-lg text-text-3 hover:bg-tint/40 hover:text-primary-text focus-visible:outline-2 focus-visible:outline-focus"
      >
        {!brief && (
          <Icon
            name="plus"
            size={16}
            className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
          />
        )}
      </button>
      {/* The brief keeps its own link; the rest of the cell is the add button under it. */}
      {brief && (
        <div className="pointer-events-none relative z-10 flex min-w-0 flex-col [&>*]:pointer-events-auto">
          {brief}
        </div>
      )}
    </div>
  );
}

/** A day as the schedule sees it. */
export interface ScheduleDay {
  date: Date;
  items: readonly ScheduleItem[];
  /** Items one can pick (not disabled). */
  open: number;
}

export interface ScheduleProps {
  /** What the schedule holds ("My consultations", "Consultation times"): names it. */
  label: string;
  /** The first day shown (local midnight, the calendar's week start). */
  week: Date;
  /** Any range: this week's are drawn. */
  items: readonly ScheduleItem[];
  /** The chosen item's `id`; null before a choice. */
  value: string | null;
  onChange: (id: string | null) => void;
  /** The chosen item's card: beside it on a wide schedule, under the day when narrow. */
  details?: ReactNode;
  /** A brief of each day above the hours (wide), or above the day's timeline (narrow). */
  dayRow?: DayRow | undefined;
  /** This week's items are on their way: shapes instead of blocks. */
  loading?: boolean;
  /** Over the grid (or in place of the day, narrow) when nothing this week can be picked. */
  empty?: ReactNode;
  /**
   * Which hours show. `workday` (seeing a week): at least 9 to 18, wider when items fall outside.
   * `fit` (picking a time): only the hours the week's items take, at least three.
   */
  hours?: 'workday' | 'fit';
  /** Wide: one hour's height, px. */
  hourHeight?: number;
  /** Narrow: one hour's height, px (tall enough for a finger on the shortest item). */
  narrowHourHeight?: number;
  /** Narrow: only days with something to pick can be chosen, and the first of them opens. */
  pickableDaysOnly?: boolean;
  /** A day's count, under its name on the narrow timeline and read out on the day strip. */
  daySummary: (day: ScheduleDay) => string;
  /** The word in a wide column for a day with nothing ("Holiday", "Nothing"); '' for none. */
  emptyColumn: (date: Date, today: Date) => string;
  /** Narrow: shown for a chosen day with nothing on it. */
  emptyDay?: (date: Date) => ReactNode;
  /** Above the grid, inside the schedule (week buttons, a legend); told whether it is wide. */
  toolbar?: (wide: boolean) => ReactNode;
  /** The chosen day's colour on the narrow day strip (a CSS colour); default the primary. */
  color?: string;
  /** Now, for the current-time line (tests set it). */
  now?: Date;
  /**
   * Clicking or tapping an empty spot of a day: that time, snapped down to `snap` minutes (to add
   * something there). Mouse and touch only: pair it with a button that adds one from the keyboard.
   */
  onSlotPick?: ((start: Date) => void) | undefined;
  /**
   * A `movable` item dragged to another time or day: its new start, snapped to `snap` minutes.
   * Dragging needs a mouse or pen: give the item's card another way to move it.
   */
  onMove?: ((id: string, start: Date) => void) | undefined;
  /** Minutes the picked and dropped times snap to. */
  snap?: number;
  /** Quiet notes behind the blocks (each free hour's rooms); this week's are drawn. */
  marks?: readonly ScheduleMark[] | undefined;
  /**
   * Wide: a day's heading is a button that makes that day bigger (wider, taller hours, larger
   * blocks) to read everything on it; clicking it again puts it back.
   */
  zoomDays?: boolean;
}

const DEFAULT_FROM = 9;
const DEFAULT_TO = 18;
/** How much taller the hours are while a day is made bigger (`zoomDays`). */
const ZOOM_HOURS = 1.6;
/** The shortest block, px. */
const MIN_BLOCK = 22;

const minutesOf = (date: Date) => date.getHours() * 60 + date.getMinutes();
const dayKey = (date: Date) => date.toDateString();
const DAY_MINUTES = 24 * 60;
/** A time of a day, `minutes` after its midnight, kept inside the day. */
const timeOn = (day: Date, minutes: number, snap: number) =>
  new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate(),
    0,
    Math.min(Math.max(minutes, 0), DAY_MINUTES - snap),
  );
/** The column (`data-schedule-day`, its day's index) under a point, behind a dragged block. */
function dayIndexAt(x: number, y: number): number | null {
  const under =
    typeof document.elementsFromPoint === 'function' ? document.elementsFromPoint(x, y) : [];
  for (const element of under) {
    const index = element instanceof HTMLElement ? element.dataset['scheduleDay'] : undefined;
    if (index !== undefined) return Number(index);
  }
  return null;
}

/** Side-by-side lanes for items that overlap, like a calendar app's day. */
function layOut(items: readonly ScheduleItem[]) {
  const sorted = [...items].sort(
    (a, b) => a.start.getTime() - b.start.getTime() || b.minutes - a.minutes,
  );
  const placed: { item: ScheduleItem; lane: number; lanes: number }[] = [];
  let group: typeof placed = [];
  let laneEnds: number[] = [];
  let groupEnd = -Infinity;
  const close = () => {
    for (const entry of group) entry.lanes = laneEnds.length;
    placed.push(...group);
    group = [];
    laneEnds = [];
  };
  for (const item of sorted) {
    const start = item.start.getTime();
    const end = start + Math.max(item.minutes, 20) * 60_000;
    if (start >= groupEnd) close();
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start);
    if (lane === -1) lane = laneEnds.push(end) - 1;
    else laneEnds[lane] = end;
    group.push({ item, lane, lanes: 1 });
    groupEnd = Math.max(groupEnd, end);
  }
  close();
  return placed;
}

/** The hours some items take: a working day around them, or just theirs (at least three). */
function hoursOf(items: readonly ScheduleItem[], mode: 'workday' | 'fit') {
  const starts = items.map((item) => Math.floor(minutesOf(item.start) / 60));
  const ends = items.map((item) => Math.ceil((minutesOf(item.start) + item.minutes) / 60));
  if (mode === 'workday')
    return { from: Math.min(DEFAULT_FROM, ...starts), to: Math.max(DEFAULT_TO, ...ends) };
  if (!items.length) return { from: DEFAULT_FROM, to: DEFAULT_TO };
  const from = Math.min(...starts);
  return { from, to: Math.max(from + 3, ...ends) };
}

/**
 * The one schedule every calendar in the panel is drawn with: a week of days with each item as a
 * block as long as it lasts, overlapping ones side by side, a line at now, days with nothing
 * shrunk to a narrow column, a day row of briefs, and `details` (the chosen item's card) beside
 * the block. Narrow containers (phones, side columns, popups; measured, so only one layout is
 * drawn) get a day strip and that day's timeline with finger-sized blocks. What is on it (sessions,
 * calls, free times) and how each looks comes from `items`; `EventCalendar` (seeing) and
 * `WeekCalendar` (picking a time) are its two shapes so far.
 */
export function Schedule({
  label,
  week,
  items,
  value,
  onChange,
  details,
  dayRow,
  loading = false,
  empty,
  hours = 'workday',
  hourHeight = 66,
  narrowHourHeight = 132,
  pickableDaysOnly = false,
  daySummary,
  emptyColumn,
  emptyDay,
  toolbar,
  color = 'var(--primary)',
  now: givenNow,
  onSlotPick,
  onMove,
  snap = 15,
  marks = [],
  zoomDays = false,
}: ScheduleProps) {
  const [now] = useState(() => givenNow ?? new Date());
  const root = useRef<HTMLElement>(null);
  const wide = useWide(root, WEEK_WIDTH);
  const days: ScheduleDay[] = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(week, index);
    const list = items
      .filter((item) => sameDay(item.start, date))
      .sort((a, b) => a.start.getTime() - b.start.getTime());
    return { date, items: list, open: list.filter((item) => !item.disabled).length };
  });
  const nothingOpen = !loading && !days.some((day) => day.open > 0);
  const props: ViewProps = {
    days,
    value,
    onChange,
    details,
    dayRow,
    loading,
    now,
    hours,
    empty: nothingOpen ? empty : undefined,
    daySummary,
    onSlotPick,
    snap,
    marks,
    onDrop: onMove
      ? (item: ScheduleItem, column: number, minutes: number) => {
          const day = days[column]?.date;
          if (!day) return;
          const start = timeOn(day, Math.round(minutes / snap) * snap, snap);
          if (start.getTime() !== item.start.getTime()) onMove(item.id, start);
        }
      : undefined,
  };
  return (
    <section
      ref={root}
      aria-label={label}
      aria-busy={loading || undefined}
      style={{ '--event': color } as CSSProperties}
    >
      {toolbar?.(wide)}
      {wide ? (
        <Week
          key={dayKey(week)}
          {...props}
          hour={hourHeight}
          emptyColumn={emptyColumn}
          zoomDays={zoomDays}
        />
      ) : (
        <Day
          key={dayKey(week)}
          {...props}
          hour={narrowHourHeight}
          pickableDaysOnly={pickableDaysOnly}
          emptyDay={emptyDay}
        />
      )}
    </section>
  );
}

interface ViewProps {
  days: ScheduleDay[];
  value: string | null;
  onChange: (id: string | null) => void;
  details: ReactNode;
  dayRow: DayRow | undefined;
  loading: boolean;
  now: Date;
  hours: 'workday' | 'fit';
  empty: ReactNode;
  daySummary: (day: ScheduleDay) => string;
  onSlotPick: ((start: Date) => void) | undefined;
  snap: number;
  marks: readonly ScheduleMark[];
  /** A movable block let go over a column (its index in `days`) at that many minutes into the day. */
  onDrop: ((item: ScheduleItem, column: number, minutes: number) => void) | undefined;
}

/** How tall the hover preview of a new item is, in minutes (a Google Calendar–style ghost). */
const GHOST_MINUTES = 30;

/**
 * The empty part of a day under its blocks: a click or tap there picks that time. With a mouse, a
 * faint block follows the pointer and shows the time a click would add at.
 */
function SlotPicker({
  day,
  from,
  hour,
  snap,
  onPick,
}: {
  day: Date;
  from: number;
  hour: number;
  snap: number;
  onPick: (start: Date) => void;
}) {
  const f = useFormat();
  const [hover, setHover] = useState<number | null>(null);
  const minutesAt = (event: MouseEvent<HTMLButtonElement>) => {
    const top = event.currentTarget.getBoundingClientRect().top;
    const minutes = from * 60 + ((event.clientY - top) / hour) * 60;
    return Math.min(Math.max(Math.floor(minutes / snap) * snap, 0), DAY_MINUTES - snap);
  };
  return (
    // The keyboard way to add is the page's own button: this layer is for the pointer only.
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      data-testid="schedule-slot"
      className="absolute inset-0 cursor-copy"
      onPointerMove={(event) => {
        if (event.pointerType !== 'mouse') return;
        const minutes = minutesAt(event);
        if (minutes !== hover) setHover(minutes);
      }}
      onPointerLeave={() => setHover(null)}
      onClick={(event) => onPick(timeOn(day, minutesAt(event), snap))}
    >
      {hover !== null && (
        <span
          className="pointer-events-none absolute inset-x-1 flex items-start gap-1 overflow-hidden rounded-md bg-tint px-1.5 py-0.5 text-start text-[11px] font-semibold text-primary-text shadow-[inset_0_0_0_1.5px_var(--primary)]"
          style={{
            top: ((hover - from * 60) / 60) * hour,
            height: Math.max((GHOST_MINUTES / 60) * hour, MIN_BLOCK),
          }}
        >
          <Icon name="plus" size={12} className="mt-0.5 flex-none" />
          <span className="tabular-nums">{f.time(timeOn(day, hover, snap))}</span>
        </span>
      )}
    </button>
  );
}

/** A day's marks, under its blocks. */
function Marks({
  marks,
  day,
  from,
  to,
  hour,
}: {
  marks: readonly ScheduleMark[];
  day: Date;
  from: number;
  to: number;
  hour: number;
}) {
  return marks
    .filter(
      (mark) =>
        sameDay(mark.start, day) &&
        minutesOf(mark.start) >= from * 60 &&
        minutesOf(mark.start) < to * 60,
    )
    .map((mark) => (
      <span
        key={mark.start.getTime()}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0.5 flex items-start justify-end overflow-hidden rounded-md bg-[color-mix(in_srgb,var(--cal-7)_7%,transparent)] px-1.5 pt-0.5 text-[10px] leading-4 font-semibold text-text-3 tabular-nums"
        style={{
          top: ((minutesOf(mark.start) - from * 60) / 60) * hour + 1,
          height: Math.max((mark.minutes / 60) * hour - 2, MIN_BLOCK),
        }}
      >
        {mark.label}
      </span>
    ));
}

function Block({
  item,
  lane,
  lanes,
  from,
  hour,
  chosen,
  onChange,
  large = false,
  column,
  onDrop,
}: {
  item: ScheduleItem;
  lane: number;
  lanes: number;
  from: number;
  hour: number;
  chosen: boolean;
  onChange: (id: string | null) => void;
  large?: boolean;
  /** Its day's index in the week, where it lands when let go outside any column. */
  column: number;
  onDrop: ViewProps['onDrop'];
}) {
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);
  const movable = Boolean(item.movable && onDrop && !item.disabled);
  const dragging = movable
    ? {
        onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
          // Touch scrolls the page: a finger moves the item from its card instead.
          if (event.button !== 0 || event.pointerType === 'touch') return;
          drag.current = { x: event.clientX, y: event.clientY, moved: false };
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // Without capture (old browsers, tests) the drag still ends where the pointer is let go.
          }
        },
        onPointerMove: (event: PointerEvent<HTMLButtonElement>) => {
          const start = drag.current;
          if (!start) return;
          const x = event.clientX - start.x;
          const y = event.clientY - start.y;
          if (!start.moved && Math.hypot(x, y) < 6) return;
          start.moved = true;
          setOffset({ x, y });
        },
        onPointerUp: (event: PointerEvent<HTMLButtonElement>) => {
          const start = drag.current;
          drag.current = null;
          setOffset(null);
          if (!start?.moved) return;
          dragged.current = true;
          const minutes = minutesOf(item.start) + ((event.clientY - start.y) / hour) * 60;
          onDrop?.(item, dayIndexAt(event.clientX, event.clientY) ?? column, minutes);
        },
        onPointerCancel: () => {
          drag.current = null;
          setOffset(null);
        },
      }
    : {};
  const top = ((minutesOf(item.start) - from * 60) / 60) * hour;
  const height = Math.max(large ? 44 : MIN_BLOCK, (item.minutes / 60) * hour - 3);
  const shape: BlockShape = { height, tall: height > 34, large, chosen };
  const style = {
    '--event': item.color,
    top: top + 1,
    height,
    insetInlineStart: `calc(${String((lane * 100) / lanes)}% + 3px)`,
    width: `calc(${String(100 / lanes)}% - 6px)`,
    ...(offset && { transform: `translate(${String(offset.x)}px, ${String(offset.y)}px)` }),
  } as CSSProperties;
  return (
    <button
      type="button"
      aria-label={item.aria}
      aria-pressed={chosen}
      disabled={item.disabled}
      onClick={() => {
        // The click that ends a drag doesn't choose the block.
        if (dragged.current) dragged.current = false;
        else onChange(chosen ? null : item.id);
      }}
      {...dragging}
      style={style}
      className={`absolute overflow-hidden text-start focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus ${
        movable ? 'cursor-grab' : ''
      } ${offset ? 'z-50 cursor-grabbing opacity-90' : ''} ${item.look(shape)}`}
    >
      {item.content(shape)}
    </button>
  );
}

function NowLine({ now, from, hour }: { now: Date; from: number; hour: number }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 z-30 h-0.5 bg-danger"
      style={{ top: ((minutesOf(now) - from * 60) / 60) * hour }}
    >
      <span className="absolute -start-1.5 -top-[5px] size-3 rounded-full bg-danger" />
    </span>
  );
}

const hourLines = (hour: number) => ({
  backgroundImage: `repeating-linear-gradient(to bottom, var(--hair) 0 1px, transparent 1px ${String(hour)}px)`,
});

function Week({
  days,
  value,
  onChange,
  details,
  dayRow,
  loading,
  now,
  hours,
  empty,
  emptyColumn,
  onSlotPick,
  snap,
  marks,
  onDrop,
  hour: baseHour,
  zoomDays,
}: ViewProps & {
  hour: number;
  emptyColumn: (date: Date, today: Date) => string;
  zoomDays: boolean;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const cal = useCalendar();
  /** The day made bigger (its key); the week remounts on a new week, so it starts unzoomed. */
  const [zoomed, setZoomed] = useState<string | null>(null);
  const isZoomed = (day: ScheduleDay) => zoomed === dayKey(day.date);
  const hour = zoomed ? Math.round(baseHour * ZOOM_HOURS) : baseHour;
  const { from, to } = hoursOf(
    days.flatMap((day) => day.items),
    hours,
  );
  const height = (to - from) * hour;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && value) onChange(null);
  };
  const isEmpty = (day: ScheduleDay) =>
    day.items.length === 0 && !dayRow?.keepsWide?.(day.date) && !isZoomed(day);
  // An empty day shrinks to give the busy ones room; a week with nothing on it keeps every day
  // full width rather than huddling at one side (a panel with no timed tasks).
  const allEmpty = days.every(isEmpty);
  const narrowOf = (day: ScheduleDay) => !loading && !allEmpty && isEmpty(day);
  const widthOf = (day: ScheduleDay) =>
    isZoomed(day)
      ? 'min-w-0 flex-[4]'
      : narrowOf(day)
        ? 'w-16 flex-none bg-canvas/60'
        : 'min-w-0 flex-1';

  return (
    <div className="overflow-hidden rounded-2xl shadow-[inset_0_0_0_1px_var(--hair)]">
      <div className="flex border-b border-hair">
        <span className="w-14 flex-none" />
        {days.map((day) => {
          const narrow = narrowOf(day);
          const isToday = sameDay(day.date, today);
          const holiday = cal.kind === 'persian' && day.date.getDay() === 5;
          const big = isZoomed(day);
          const heading = (
            <>
              <span
                className={`text-xs font-semibold ${isToday ? 'text-primary-text' : holiday ? 'text-danger' : narrow ? 'text-text-3' : 'text-text-2'}`}
              >
                {cal.weekdayLong.format(day.date)}
              </span>
              <span
                className={`flex items-center justify-center rounded-full tabular-nums ${narrow ? 'size-7 text-sm' : 'size-9 text-lg'} ${
                  isToday
                    ? 'bg-primary font-bold text-on-primary'
                    : day.date < today
                      ? 'text-text-3'
                      : 'font-bold text-text'
                }`}
              >
                {cal.number.format(toCalendar(day.date, cal.kind).day)}
              </span>
              {cal.kind === 'persian' && (
                <span dir="ltr" className="text-[11px] leading-4 text-text-3">
                  {cal.gregorianDay.format(day.date)}
                </span>
              )}
            </>
          );
          const cell = `flex flex-col items-center justify-center gap-0.5 border-s border-hair py-2 ${widthOf(day)}`;
          return zoomDays ? (
            <button
              key={dayKey(day.date)}
              type="button"
              aria-label={t(big ? 'eventCalendar.unzoom' : 'eventCalendar.zoom', {
                day: f.weekday(day.date),
              })}
              onClick={() => setZoomed(big ? null : dayKey(day.date))}
              className={`${cell} cursor-zoom-in hover:bg-tint/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${
                big ? 'cursor-zoom-out bg-tint/60' : ''
              }`}
            >
              {heading}
            </button>
          ) : (
            <div key={dayKey(day.date)} className={cell}>
              {heading}
            </div>
          );
        })}
      </div>
      {dayRow && (
        <div role="group" aria-label={dayRow.label} className="flex border-b border-hair">
          <span className="flex w-14 flex-none items-center justify-end pe-2 text-[11px] font-semibold text-text-3">
            {dayRow.label}
          </span>
          {days.map((day) => {
            const narrow = narrowOf(day);
            return (
              <div
                key={dayKey(day.date)}
                className={`flex min-h-12 flex-col justify-center border-s border-hair p-1 ${widthOf(day)}`}
              >
                {!loading && (
                  <DayRowCell
                    row={dayRow}
                    day={day.date}
                    compact={narrow}
                    canAdd={day.date >= today}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="relative flex" style={{ height }} onKeyDown={onKey}>
        <div aria-hidden="true" className="relative w-14 flex-none">
          {Array.from({ length: to - from - 1 }, (_, index) => from + index + 1).map((h) => (
            <span
              key={h}
              className="absolute end-2 text-[11px] text-text-3 tabular-nums"
              style={{ top: (h - from) * hour - 8 }}
            >
              {f.time(new Date(2000, 0, 1, h))}
            </span>
          ))}
        </div>
        {days.map((day, column) => {
          const narrow = narrowOf(day);
          const isToday = sameDay(day.date, today);
          const chosen = day.items.find((item) => item.id === value && !item.disabled);
          return (
            <div
              key={dayKey(day.date)}
              role="group"
              aria-label={f.weekday(day.date)}
              data-schedule-day={column}
              className={`relative border-s border-hair ${widthOf(day)} ${
                !narrow && day.date < today ? 'bg-canvas/60' : ''
              }`}
              style={hourLines(hour)}
            >
              {!loading && onSlotPick && (
                <SlotPicker
                  day={day.date}
                  from={from}
                  hour={hour}
                  snap={snap}
                  onPick={onSlotPick}
                />
              )}
              {!loading && <Marks marks={marks} day={day.date} from={from} to={to} hour={hour} />}
              {narrow && (
                <span className="pointer-events-none absolute inset-x-1 top-3 text-center text-[11px] leading-5 font-semibold text-text-3">
                  {emptyColumn(day.date, today)}
                </span>
              )}
              {loading && day.date >= today && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-1 animate-pulse rounded-lg bg-track"
                  style={{ top: hour, height: hour * 2 }}
                />
              )}
              {!loading &&
                layOut(day.items).map(({ item, lane, lanes }) => (
                  <Block
                    key={item.id}
                    item={item}
                    lane={lane}
                    lanes={lanes}
                    from={from}
                    hour={hour}
                    chosen={item.id === value && !item.disabled}
                    onChange={onChange}
                    large={isZoomed(day)}
                    column={column}
                    onDrop={onDrop}
                  />
                ))}
              {isToday && minutesOf(now) > from * 60 && minutesOf(now) < to * 60 && (
                <NowLine now={now} from={from} hour={hour} />
              )}
              {details && chosen && (
                <div
                  className={`absolute z-40 w-80 ${column >= 4 ? 'end-full me-2' : 'start-full ms-2'}`}
                  style={{
                    top: Math.max(
                      8,
                      Math.min(
                        ((minutesOf(chosen.start) - from * 60) / 60) * hour - 40,
                        height - 360,
                      ),
                    ),
                  }}
                >
                  {details}
                </div>
              )}
            </div>
          );
        })}
        {empty && (
          <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center">
            <div className="pointer-events-auto">{empty}</div>
          </div>
        )}
      </div>
    </div>
  );
}

function Day({
  days,
  value,
  onChange,
  details,
  dayRow,
  loading,
  now,
  hours,
  empty,
  daySummary,
  hour,
  pickableDaysOnly,
  emptyDay,
  onSlotPick,
  snap,
  marks,
  onDrop,
}: ViewProps & {
  hour: number;
  pickableDaysOnly: boolean;
  emptyDay: ((date: Date) => ReactNode) | undefined;
}) {
  const { t } = useTranslation();
  const f = useFormat();
  const cal = useCalendar();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const chosenDay = value
    ? days.find((day) => day.items.some((item) => item.id === value))?.date
    : undefined;
  const [picked, setPicked] = useState<Date | null>(chosenDay ?? null);
  const canPick = (day: ScheduleDay) => !pickableDaysOnly || (!loading && day.open > 0);
  const pickedDay = picked && days.find((day) => sameDay(day.date, picked) && canPick(day));
  const current = pickableDaysOnly
    ? (pickedDay ?? days.find((day) => day.open > 0))
    : (pickedDay ??
      days.find((day) => sameDay(day.date, today)) ??
      days.find((day) => day.items.length) ??
      days[0]);
  const { from, to } = current?.items.length
    ? hoursOf(current.items, hours)
    : // Nothing yet: a few hours, or the working day when one may add something to it.
      { from: DEFAULT_FROM, to: onSlotPick ? DEFAULT_TO : DEFAULT_FROM + 3 };
  const chosen = current?.items.find((item) => item.id === value && !item.disabled);

  return (
    <div className="flex flex-col gap-3">
      <div
        role="radiogroup"
        aria-label={t('schedule.days')}
        className="flex border-b border-hair pb-2"
      >
        {days.map((day) => {
          const any = pickableDaysOnly ? !loading && day.open > 0 : day.items.length > 0;
          const isCurrent = current !== undefined && sameDay(day.date, current.date);
          const isToday = sameDay(day.date, today);
          return (
            <button
              key={dayKey(day.date)}
              type="button"
              role="radio"
              aria-checked={isCurrent}
              aria-label={`${f.weekday(day.date)}، ${daySummary(day)}`}
              disabled={!canPick(day)}
              onClick={() => setPicked(day.date)}
              className={`flex min-w-0 flex-col items-center gap-1 py-1 ${any || isToday ? 'flex-[2]' : 'flex-1'}`}
            >
              <span
                className={`text-[11px] font-semibold ${isToday ? 'text-primary-text' : any ? 'text-text-2' : 'text-text-3'}`}
              >
                {cal.weekday.format(day.date)}
              </span>
              <span
                className={`flex items-center justify-center rounded-full tabular-nums ${
                  any || isToday ? 'size-10 text-base' : 'size-7 text-xs'
                } ${
                  isCurrent
                    ? 'bg-[var(--event)] font-bold text-on-primary'
                    : isToday
                      ? 'font-bold text-primary-text shadow-[inset_0_0_0_1.5px_var(--primary)]'
                      : any
                        ? 'font-bold text-text'
                        : 'text-text-3'
                }`}
              >
                {cal.number.format(toCalendar(day.date, cal.kind).day)}
              </span>
              {pickableDaysOnly && cal.kind === 'persian' && (any || isToday) && (
                <span dir="ltr" className="text-[10px] leading-3 whitespace-nowrap text-text-2">
                  {cal.gregorianDay.format(day.date)}
                </span>
              )}
              <span aria-hidden="true" className="flex h-1.5 gap-0.5">
                {!isCurrent &&
                  day.items
                    .filter((item) => !item.disabled)
                    .slice(0, pickableDaysOnly ? 1 : 3)
                    .map((item) => (
                      <span
                        key={item.id}
                        style={{ '--event': item.color } as CSSProperties}
                        className={`size-1.5 rounded-full ${item.dot ?? 'bg-[var(--event)]'}`}
                      />
                    ))}
              </span>
            </button>
          );
        })}
      </div>

      {dayRow && !loading && current && (
        <DayRowCell
          row={dayRow}
          day={current.date}
          compact={false}
          canAdd={current.date >= today}
        />
      )}

      {loading ? (
        <div aria-hidden="true" className="flex flex-col gap-2">
          {Array.from({ length: 4 }, (_, index) => (
            <span key={index} className="block h-12 animate-pulse rounded-xl bg-track" />
          ))}
        </div>
      ) : !current ? (
        empty
      ) : current.items.length === 0 && !onSlotPick ? (
        emptyDay?.(current.date)
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-base font-bold">{f.weekday(current.date)}</span>
            <span className="text-xs text-text-2">{daySummary(current)}</span>
          </div>
          <div
            role="group"
            aria-label={f.weekday(current.date)}
            data-schedule-day={days.indexOf(current)}
            className="relative ms-12"
            style={{ height: (to - from) * hour + 8, ...hourLines(hour) }}
          >
            {Array.from({ length: to - from }, (_, index) => from + index).map((h) => (
              <span
                key={h}
                aria-hidden="true"
                className="absolute -start-12 text-[11px] text-text-3 tabular-nums"
                style={{ top: (h - from) * hour - 2 }}
              >
                {f.time(new Date(2000, 0, 1, h))}
              </span>
            ))}
            {onSlotPick && (
              <SlotPicker
                day={current.date}
                from={from}
                hour={hour}
                snap={snap}
                onPick={onSlotPick}
              />
            )}
            <Marks marks={marks} day={current.date} from={from} to={to} hour={hour} />
            {layOut(current.items).map(({ item, lane, lanes }) => (
              <Block
                key={item.id}
                item={item}
                lane={lane}
                lanes={lanes}
                from={from}
                hour={hour}
                chosen={item.id === value && !item.disabled}
                onChange={onChange}
                large
                column={days.indexOf(current)}
                onDrop={onDrop}
              />
            ))}
            {sameDay(current.date, today) &&
              minutesOf(now) > from * 60 &&
              minutesOf(now) < to * 60 && <NowLine now={now} from={from} hour={hour} />}
          </div>
          {details && chosen && (
            <div className="[position:var(--schedule-details-position,sticky)] bottom-[calc(var(--panel-bottom,0px)+0.75rem)] z-40">
              {details}
            </div>
          )}
        </>
      )}
    </div>
  );
}
