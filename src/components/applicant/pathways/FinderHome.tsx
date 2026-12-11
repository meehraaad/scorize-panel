import { useSuspenseQuery } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { finderOptionsQuery, lastCheckQuery } from '@/lib/applicant/pathways';
import type { FinderPathway, PathwayResult } from '@/lib/applicant/pathways';
import { ProgressBar } from '@/components/ui/Progress';
import { useFormat } from '@/lib/i18n/useFormat';
import { Flag, QuizIcon, type QuizIconName } from './art';
import { FinderBanner, type FinderBannerState } from './FinderBanner';
import { PathwayQuiz } from './PathwayQuiz';
import { readDraft, savedProgress, subscribeToDraft } from './finderDraft';
import { CountryProgressFlag } from './CountryProgressFlag';
import { RouteWheel } from './RouteWheel';
import { FIELD_OCCUPATION } from './plan';

type Open = 'begin' | 'results' | null;

/** Where the person is with the finder (start, carry on, the last result), and its questions. */
function useFinder() {
  const { data: options } = useSuspenseQuery(finderOptionsQuery);
  const { data: last } = useSuspenseQuery(lastCheckQuery);
  const [open, setOpen] = useState<Open>(null);
  const draft = useSyncExternalStore(subscribeToDraft, readDraft);
  const never = options.field_groups?.length ? [] : [FIELD_OCCUPATION];
  const kept = savedProgress(draft, options.pathways, never);
  const countries = [
    ...new Map(options.pathways.map((pathway) => [pathway.country.id, pathway.country])).values(),
  ];
  const state: FinderBannerState = kept
    ? { kind: 'partial', percent: kept.percent, ready: kept.ready[0], countries: kept.countries }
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
  return { state, pathways: options.pathways, setOpen, quiz };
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
  const { state, pathways, setOpen, quiz } = useFinder();

  const begin = () => setOpen('begin');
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
  } else if (state.kind === 'partial') {
    const progress = t('banner.partial.progress', { percent: f.number(state.percent) });
    body = (
      <div className="flex flex-1 flex-col gap-(--story-gap)">
        <div className="flex flex-col gap-2 rounded-2xl bg-on-primary/8 p-4">
          <p className="text-label font-bold">{progress}</p>
          <ProgressBar value={state.percent} tone="onHero" label={progress} />
          {state.countries.length > 0 && (
            <ul aria-label={t('rail.title')} className="mt-2 flex flex-wrap gap-3">
              {state.countries.map((country) => {
                const remaining = country.left
                  ? t('rail.left', { count: country.left, n: f.number(country.left) })
                  : t('rail.done');
                return (
                  <li
                    key={country.id}
                    title={`${country.name} · ${remaining}`}
                    className="flex items-center gap-1"
                  >
                    <CountryProgressFlag country={country} onDark />
                    <span className="sr-only">
                      {country.name} · {remaining}
                    </span>
                    <span
                      aria-hidden="true"
                      dir="ltr"
                      className="text-caption text-on-finder/75 tabular-nums"
                    >
                      {f.number(country.total - country.left)}/{f.number(country.total)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <FinderAction onClick={begin}>{t('banner.partial.action')}</FinderAction>
      </div>
    );
  } else {
    body = (
      <>
        <PathSteps
          routes={pathways.length}
          countries={new Set(pathways.map((pathway) => pathway.country.id)).size}
        />
        <RouteWheel pathways={pathways} onOpen={begin} />
        <FinderAction onClick={begin}>{t('banner.start.action')}</FinderAction>
      </>
    );
  }

  return (
    <section className="flex flex-col gap-(--story-gap) text-on-finder lg:mx-11 lg:mb-(--story-banner-pad)">
      {body}
      {quiz}
    </section>
  );
}

function FinderAction({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-auto inline-flex min-h-13 w-full flex-none items-center justify-center gap-2 rounded-full text-body font-extrabold bg-cta-gold transition-[filter] hover:brightness-105 lg:w-auto lg:self-start lg:px-10"
    >
      {children}
      <span className="rtl:-scale-x-100">
        <QuizIcon name="forward" size={18} />
      </span>
    </button>
  );
}

function Heading({ title, line }: { title: string; line: string }) {
  return (
    <header className="flex flex-col gap-0.5">
      <h2 className="text-lead font-extrabold">{title}</h2>
      <p className="text-small text-on-finder/65">{line}</p>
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
        <span className="truncate text-small text-on-finder/65">{pathway.name}</span>
      </span>
      {tag}
      <span className="text-on-finder/50 rtl:-scale-x-100">
        <QuizIcon name="forward" size={16} />
      </span>
    </button>
  );
}

function Fit({ result }: { result: PathwayResult }) {
  const { t } = useTranslation('pathways');
  return result.qualifies ? (
    <span className="flex items-center gap-1.5 rounded-full bg-on-primary/12 px-2.5 py-1 text-caption font-bold text-on-finder">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-live" />
      {t('story.done.fits')}
    </span>
  ) : (
    <span className="flex items-center gap-1.5 rounded-full bg-on-primary/8 px-2.5 py-1 text-caption font-bold text-on-finder/75">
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
    'bg-on-primary/8 ring-on-primary/18 text-on-finder/85',
    'bg-on-primary/14 ring-on-primary/28',
  ];
  const line = ['from-on-primary/22 to-on-primary/45', 'from-on-primary/45 to-on-primary/80'];
  return (
    <ol className="grid flex-none grid-cols-3">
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
            <span className="text-caption text-on-finder/60">{step.line}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
