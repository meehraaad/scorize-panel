import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

/** What a part of a chart explains: a title line, the numbers, and what they count. */
export interface Tip {
  title: string;
  lines?: readonly string[];
  note?: string;
}

type Mode = 'hover' | 'focus' | 'tap';
const GAP = 10;
const MARGIN = 8;

/**
 * A part of a chart that explains itself: on hover (beside the pointer), on keyboard focus and on a
 * tap (it stays until the next tap elsewhere). The card is portalled, so a chart's clipping or the
 * hero's stacking never cuts it, and it is kept inside the window.
 * `focusable`: false for the many small parts (a day's bar) whose numbers the chart's own sentence
 * already gives a screen reader; the funnel's parts are reachable with the keyboard.
 */
export function ChartTip({
  tip,
  focusable = true,
  onActive,
  onHero = false,
  className = '',
  style,
  children,
}: {
  tip: Tip;
  focusable?: boolean;
  /** Told when the explanation opens and closes (the funnel lifts the part being explained). */
  onActive?: (active: boolean) => void;
  /** On the funnel's dark hero: a light focus ring. */
  onHero?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  // Only a change is told, whatever the caller's callback is on each render.
  const active = mode !== null;
  const told = useRef(onActive);
  useEffect(() => {
    told.current = onActive;
  });
  useEffect(() => {
    told.current?.(active);
  }, [active]);

  // The card's point: the pointer, else the part's top centre (below it when there's no room).
  useLayoutEffect(() => {
    if (!mode) return;
    const part = ref.current?.getBoundingClientRect();
    if (!part) return;
    setAnchor(
      pointer
        ? { x: pointer.x, y: pointer.y, below: pointer.y }
        : { x: part.left + part.width / 2, y: part.top, below: part.bottom },
    );
  }, [mode, pointer]);

  // A tap opens it until a tap elsewhere; scrolling or Escape closes it in every mode.
  useEffect(() => {
    if (!mode) return;
    const close = () => {
      setMode(null);
    };
    const outside = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('scroll', close, { capture: true, passive: true });
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('scroll', close, { capture: true });
    };
  }, [mode]);

  const open = (next: Mode) => {
    setAnchor(null);
    setMode(next);
  };

  return (
    <div
      ref={ref}
      tabIndex={focusable ? 0 : undefined}
      aria-describedby={mode ? id : undefined}
      className={`focus-visible:outline-2 focus-visible:outline-offset-2 ${
        onHero ? 'focus-visible:outline-on-hero' : 'focus-visible:outline-focus'
      } ${className}`}
      style={style}
      onMouseEnter={(event) => {
        if (mode) return;
        setPointer({ x: event.clientX, y: event.clientY });
        open('hover');
      }}
      onMouseMove={(event) => {
        if (mode === 'hover') setPointer({ x: event.clientX, y: event.clientY });
      }}
      onMouseLeave={() => {
        if (mode === 'hover') setMode(null);
      }}
      onFocus={() => {
        if (mode) return;
        setPointer(null);
        open('focus');
      }}
      onBlur={() => {
        setMode(null);
      }}
      onClick={() => {
        if (mode === 'tap') {
          setMode(null);
          return;
        }
        setPointer(null);
        open('tap');
      }}
    >
      {children}
      {mode && <ChartCard id={id} tip={tip} anchor={anchor} />}
    </div>
  );
}

/** Where a card points, in window coordinates; `below`: where it goes when there's no room above. */
export interface Anchor {
  x: number;
  y: number;
  below: number;
}

/**
 * A chart's explanation card: above its point, inside the window, portalled so a chart's clipping
 * or the hero's stacking never cuts it. Hidden until it has a point and is measured.
 */
export function ChartCard({ id, tip, anchor }: { id: string; tip: Tip; anchor: Anchor | null }) {
  const card = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const box = card.current?.getBoundingClientRect();
    if (!anchor || !box) {
      setPlace(null);
      return;
    }
    const left = Math.min(
      Math.max(anchor.x - box.width / 2, MARGIN),
      window.innerWidth - box.width - MARGIN,
    );
    const above = anchor.y - box.height - GAP;
    setPlace({ left, top: above >= MARGIN ? above : anchor.below + GAP });
  }, [anchor, tip]);
  return createPortal(
    <div
      ref={card}
      id={id}
      role="tooltip"
      className="pointer-events-none fixed z-[70] flex max-w-72 flex-col gap-1 rounded-xl border border-line-2 bg-surface px-3.5 py-2.5 text-start text-caption leading-relaxed text-text shadow-toast"
      style={
        place ? { left: place.left, top: place.top } : { left: 0, top: 0, visibility: 'hidden' }
      }
    >
      <b className="text-label font-bold">{tip.title}</b>
      {tip.lines?.map((line) => (
        <span key={line}>{line}</span>
      ))}
      {tip.note && <span className="text-text-2">{tip.note}</span>}
    </div>,
    document.body,
  );
}
