import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FinderPathway } from '@/lib/applicant/pathways';
import { Flag, QuizIcon, type QuizIconName } from './art';

/** Work and study routes in turn, so the wheel shows both kinds from the start. */
function mixed(pathways: FinderPathway[]) {
  const work = pathways.filter((pathway) => pathway.goal === 'work');
  const other = pathways.filter((pathway) => pathway.goal !== 'work');
  const out: FinderPathway[] = [];
  for (let at = 0; at < Math.max(work.length, other.length); at++) {
    const one = work[at];
    const two = other[at];
    if (one) out.push(one);
    if (two) out.push(two);
  }
  return out;
}

const GOAL_ICON: Record<FinderPathway['goal'], QuizIconName> = {
  work: 'briefcase',
  study: 'cap',
  any: 'sparkle',
};

/** The wheel turns one route every few seconds; a swipe up or down turns it by hand. */
const TURN_MS = 2600;
const FADE = ['opacity-100', 'opacity-50', 'opacity-[0.18]', 'opacity-0'];

/**
 * The routes the finder checks, as a drum turning upward: the one in the middle sharp, two above
 * and two below tilting away and fading, so there are clearly more. Reduced motion: still.
 */
export function RouteWheel({
  pathways,
  onOpen,
}: {
  pathways: FinderPathway[];
  onOpen: () => void;
}) {
  const { t } = useTranslation('pathways');
  const routes = useMemo(() => mixed(pathways), [pathways]);
  const count = routes.length;
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const from = useRef<number | null>(null);
  const dragged = useRef(false);

  useEffect(() => {
    if (count < 2 || held || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setAt((current) => (current + 1) % count);
    }, TURN_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [count, held]);

  if (!count) return null;
  return (
    <div
      onPointerEnter={() => {
        setHeld(true);
      }}
      onPointerLeave={(event) => {
        if (!event.currentTarget.contains(document.activeElement)) setHeld(false);
      }}
      onPointerDown={(event) => {
        from.current = event.clientY;
        dragged.current = false;
      }}
      onPointerUp={(event) => {
        if (from.current === null) return;
        const moved = event.clientY - from.current;
        from.current = null;
        if (Math.abs(moved) < 24) return;
        dragged.current = true;
        setHeld(true);
        setAt((current) => (current + (moved < 0 ? 1 : -1) + count) % count);
      }}
      onPointerCancel={() => {
        from.current = null;
      }}
      onFocus={() => {
        setHeld(true);
      }}
      className="relative h-(--story-wheel-height) flex-none touch-none select-none [perspective:32rem]"
    >
      <span
        aria-hidden="true"
        className="absolute -inset-x-2 top-1/2 h-[3.25rem] -translate-y-1/2 rounded-2xl bg-on-primary/8 ring-1 ring-on-primary/12 ring-inset"
      />
      <ul
        aria-label={t('story.wheel')}
        className="absolute inset-0 overflow-hidden [mask-image:linear-gradient(180deg,transparent,#000_30%,#000_70%,transparent)] px-1"
      >
        {routes.map((pathway, index) => {
          let away = index - at;
          if (away > count / 2) away -= count;
          if (away < -count / 2) away += count;
          const far = Math.min(Math.abs(away), 3);
          const side = Math.sign(away) * far;
          return (
            <li
              key={pathway.id}
              aria-hidden={far === 3 || undefined}
              style={{
                transform: `translateY(${side * 96 - side * far * 4}%) rotateX(${-side * 22}deg) scale(${1 - far * 0.07})`,
              }}
              className={`absolute inset-x-1 top-1/2 -mt-[1.625rem] h-[3.25rem] transition-[transform,opacity] duration-700 ease-out ${FADE[far]} ${far === 3 ? 'invisible' : ''}`}
            >
              <button
                type="button"
                disabled={far === 3}
                tabIndex={far > 1 ? -1 : undefined}
                onClick={(event) => {
                  if (!dragged.current || event.detail === 0) onOpen();
                  dragged.current = false;
                }}
                className="flex h-full w-full items-center gap-3.5 rounded-xl px-1 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-on-finder enabled:cursor-pointer enabled:hover:bg-on-primary/8"
              >
                <span className="block size-[1.875rem] flex-none overflow-hidden rounded-full ring-[1.5px] ring-on-primary/20">
                  <Flag code={pathway.country.code} name={pathway.country.name} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className={`truncate text-body ${far ? 'font-semibold' : 'font-bold'}`}>
                    {pathway.name}
                  </b>
                  <span className="truncate text-caption text-on-finder/55">
                    {pathway.country.name}
                  </span>
                </span>
                <span
                  className={`flex h-7 flex-none items-center gap-1.5 rounded-full px-3 text-caption font-semibold text-on-finder/90 ring-1 ring-inset ${far ? 'ring-on-primary/20' : 'ring-on-primary/50'}`}
                >
                  <QuizIcon name={GOAL_ICON[pathway.goal]} size={14} />
                  {t(`edit.goals.${pathway.goal}`)}
                </span>
                <span aria-hidden="true" className="shrink-0 text-on-finder/65 rtl:-scale-x-100">
                  <QuizIcon name="forward" size={16} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
