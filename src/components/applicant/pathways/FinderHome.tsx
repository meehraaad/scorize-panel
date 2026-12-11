import { useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { finderOptionsQuery, lastCheckQuery } from '@/lib/applicant/pathways';
import type { FinderPathway, PathwayResult } from '@/lib/applicant/pathways';
import { useFormat } from '@/lib/i18n/useFormat';
import { Flag, QuizIcon, type QuizIconName } from './art';
import { FinderBanner, type FinderBannerState } from './FinderBanner';
import { PathwayQuiz, savedProgress } from './PathwayQuiz';
import { FIELD_OCCUPATION } from './plan';

type Open = 'begin' | 'results' | null;

/** Where the person is with the finder (start, carry on, the last result), and its questions. */
function useFinder() {
  const { data: options } = useSuspenseQuery(finderOptionsQuery);
  const { data: last } = useSuspenseQuery(lastCheckQuery);
  const [open, setOpen] = useState<Open>(null);
  // Read again each time the questions close: the answers kept on this device move on.
  const never = options.field_groups?.length ? [] : [FIELD_OCCUPATION];
  const kept = open ? null : savedProgress(options.pathways, never);
  const countries = [
    ...new Map(options.pathways.map((pathway) => [pathway.country.id, pathway.country])).values(),
  ];
  const state: FinderBannerState = kept
    ? { kind: 'partial', percent: kept.percent, ready: kept.ready[0] }
    : last
      ? { kind: 'done', check: last }
      : { kind: 'start', countries };
  const quiz = open && (
    <PathwayQuiz
      host="panel"
      begin={open === 'begin'}
      shown={open === 'results' && last ? last : undefined}
      onClose={() => {
        setOpen(null);
      }}
    />
  );
  return { state, pathways: options.pathways, ready: kept?.ready ?? [], setOpen, quiz };
}

/**
 * The pathway finder's banner for where the person is (start, carry on, the last result), on the
 * home («مسیر») and on «مسیر مهاجرت»; its button opens the questions over the page, and closing
 * them comes back here.
 */
export function FinderHome({ bare = false }: { bare?: boolean }) {
  const { state, setOpen, quiz } = useFinder();
  return (
    <div className="w-full">
      <FinderBanner state={state} onOpen={setOpen} bare={bare} />
      {quiz}
    </div>
  );
}

/**
 * The finder's story on the home, its other half under the banner: before a result, the countries
 * it checks and how it goes; with one, the best routes. Every row opens the questions or the result.
 */
export function FinderDetails() {
  const { t } = useTranslation('pathways');
  const f = useFormat();
  const { state, pathways, ready, setOpen, quiz } = useFinder();

  let body;
  if (state.kind === 'done') {
    const results = state.check.results;
    const fits = results.filter((result) => result.qualifies);
    const shown = (fits.length ? fits : results).slice(0, 3);
    body = (
      <>
        <Heading
          title={t('story.done.title')}
          line={t('story.done.line', {
            count: results.length,
            fits: f.number(fits.length),
            all: f.number(results.length),
          })}
        />
        <ul className="flex flex-col divide-y divide-on-primary/12">
          {shown.map((result) => (
            <li key={result.pathway.id}>
              <RouteRow
                pathway={result.pathway}
                tag={<Fit result={result} />}
                onClick={() => {
                  setOpen('results');
                }}
              />
            </li>
          ))}
        </ul>
      </>
    );
  } else if (ready.length) {
    body = (
      <>
        <Heading title={t('story.partial.title')} line={t('story.partial.line')} />
        <ul className="flex flex-col divide-y divide-on-primary/12">
          {ready.slice(0, 3).map((pathway) => (
            <li key={pathway.id}>
              <RouteRow
                pathway={pathway}
                tag={
                  <span className="flex items-center gap-1.5 rounded-full bg-on-primary/12 px-2.5 py-1 text-caption font-bold text-on-primary">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-live" />
                    {t('story.partial.ready')}
                  </span>
                }
                onClick={() => {
                  setOpen('begin');
                }}
              />
            </li>
          ))}
        </ul>
      </>
    );
  } else {
    body = (
      <>
        <PathSteps
          routes={pathways.length}
          countries={new Set(pathways.map((pathway) => pathway.country.id)).size}
        />
        <RouteWheel pathways={pathways} />
        {/* The banner's button, here at the foot (above the bottom tabs on phones). */}
        <button
          type="button"
          onClick={() => {
            setOpen('begin');
          }}
          className="mt-auto inline-flex min-h-13 w-full flex-none items-center justify-center gap-2 rounded-full text-body font-extrabold bg-cta-gold transition-[filter] hover:brightness-105 lg:w-auto lg:self-start lg:px-10"
        >
          {t('banner.start.action')}
          <span className="rtl:-scale-x-100">
            <QuizIcon name="forward" size={18} />
          </span>
        </button>
      </>
    );
  }

  return (
    // On the story's own gradient, under its banner: light words, no card. On phones it fills what's left of the screen; the steps, then the second row of countries,
    // step aside on a short one (the slider's size container).
    <section className="flex flex-col gap-5 overflow-hidden pt-2 text-on-primary lg:mx-11 lg:mb-9 lg:gap-6">
      {body}
      {quiz}
    </section>
  );
}

function Heading({ title, line }: { title: string; line: string }) {
  return (
    <header className="flex flex-col gap-0.5">
      <h2 className="text-lead font-extrabold">{title}</h2>
      <p className="text-small text-on-primary/65">{line}</p>
    </header>
  );
}

/** One route: its flag, country and name, and a tag; the whole row opens the finder. */
function RouteRow({
  pathway,
  tag,
  onClick,
}: {
  pathway: FinderPathway;
  tag: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-15 w-full items-center gap-3 py-2 text-start transition-opacity hover:opacity-80"
    >
      <span className="block size-9 flex-none overflow-hidden rounded-full ring-1 ring-on-primary/20">
        <Flag code={pathway.country.code} name={pathway.country.name} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="truncate text-body font-bold">{pathway.country.name}</b>
        <span className="truncate text-small text-on-primary/65">{pathway.name}</span>
      </span>
      {tag}
      <span className="text-on-primary/50 rtl:-scale-x-100">
        <QuizIcon name="forward" size={16} />
      </span>
    </button>
  );
}

function Fit({ result }: { result: PathwayResult }) {
  const { t } = useTranslation('pathways');
  return result.qualifies ? (
    <span className="flex items-center gap-1.5 rounded-full bg-on-primary/12 px-2.5 py-1 text-caption font-bold text-on-primary">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-live" />
      {t('story.done.fits')}
    </span>
  ) : (
    <span className="flex items-center gap-1.5 rounded-full bg-on-primary/8 px-2.5 py-1 text-caption font-bold text-on-primary/75">
      {t('story.done.close')}
    </span>
  );
}

/** The finder's way, before it starts: a few questions, the routes checked, the best one. */
function PathSteps({ routes, countries }: { routes: number; countries: number }) {
  const { t } = useTranslation('pathways');
  const f = useFormat();
  const steps: { key: string; icon: QuizIconName; title: string; line: string }[] = [
    { key: 'ask', icon: 'chat', title: t('story.path.ask'), line: t('banner.start.time') },
    {
      key: 'check',
      icon: 'compass',
      title: t('story.path.check', { n: f.number(routes) }),
      line: t('story.path.countries', { n: f.number(countries) }),
    },
    { key: 'best', icon: 'sparkle', title: t('story.path.best'), line: t('story.path.bestLine') },
  ];
  // Each step a little brighter than the one before: faint glass, brighter glass, then solid.
  const ring = [
    'bg-on-primary/8 ring-on-primary/18 text-on-primary/85',
    'bg-on-primary/14 ring-on-primary/28',
  ];
  const line = ['from-on-primary/22 to-on-primary/45', 'from-on-primary/45 to-on-primary/80'];
  return (
    <ol className="grid flex-none grid-cols-3 [@container(max-height:20rem)]:hidden">
      {steps.map((step, at) => (
        <li key={step.key} className="relative flex flex-col items-center gap-2 text-center">
          {at < 2 && (
            <span
              aria-hidden="true"
              className={`absolute start-[calc(50%+1.6875rem)] top-[1.1875rem] h-[1.5px] w-[calc(100%-3.375rem)] rounded-full bg-linear-to-l ltr:bg-linear-to-r ${line[at]}`}
            />
          )}
          <span
            aria-hidden="true"
            className={`flex size-[2.375rem] items-center justify-center rounded-full ${
              at < 2
                ? `ring-1 backdrop-blur-md ring-inset ${ring[at]}`
                : 'bg-on-primary text-hero shadow-[0_0_0_5px_rgb(255_255_255/0.1),0_8px_20px_-6px_rgb(0_0_0/0.5)]'
            }`}
          >
            <QuizIcon name={step.icon} size={17} />
          </span>
          <span className="flex flex-col">
            <b className="text-label font-bold">{step.title}</b>
            <span className="text-caption text-on-primary/60">{step.line}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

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
function RouteWheel({ pathways }: { pathways: FinderPathway[] }) {
  const { t } = useTranslation('pathways');
  const routes = useMemo(() => mixed(pathways), [pathways]);
  const count = routes.length;
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const from = useRef<number | null>(null);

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
      onPointerLeave={() => {
        setHeld(false);
      }}
      onPointerDown={(event) => {
        from.current = event.clientY;
      }}
      onPointerUp={(event) => {
        if (from.current === null) return;
        const moved = event.clientY - from.current;
        from.current = null;
        if (Math.abs(moved) < 24) return;
        setHeld(true);
        setAt((current) => (current + (moved < 0 ? 1 : -1) + count) % count);
      }}
      className="relative h-[16.25rem] flex-none touch-none select-none [perspective:32rem] [@container(max-height:28rem)]:h-[9.75rem]"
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
              aria-hidden={far > 1 || undefined}
              style={{
                transform: `translateY(${side * 96 - side * far * 4}%) rotateX(${-side * 22}deg) scale(${1 - far * 0.07})`,
              }}
              className={`absolute inset-x-1 top-1/2 -mt-[1.625rem] flex h-[3.25rem] items-center gap-3.5 transition-[transform,opacity] duration-700 ease-out ${FADE[far]} ${far === 3 ? 'invisible' : ''}`}
            >
              <span className="block size-[1.875rem] flex-none overflow-hidden rounded-full ring-[1.5px] ring-on-primary/20">
                <Flag code={pathway.country.code} name={pathway.country.name} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <b className={`truncate text-body ${far ? 'font-semibold' : 'font-bold'}`}>
                  {pathway.name}
                </b>
                <span className="truncate text-caption text-on-primary/55">
                  {pathway.country.name}
                </span>
              </span>
              <span
                className={`flex h-7 flex-none items-center gap-1.5 rounded-full px-3 text-caption font-semibold text-on-primary/90 ring-1 ring-inset ${far ? 'ring-on-primary/20' : 'ring-on-primary/50'}`}
              >
                <QuizIcon name={GOAL_ICON[pathway.goal]} size={14} />
                {t(`edit.goals.${pathway.goal}`)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
