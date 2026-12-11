import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '@/lib/i18n';
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { useStoryChrome } from './useStoryChrome';
import styles from './HomeSlider.module.css';
import { Flag, QuizIcon, type QuizIconName } from '@/components/applicant/pathways/art';

export interface Slide {
  key: string;
  /** The story's name and icon in the indicator. */
  label: string;
  icon: QuizIconName;
  /** A country's flag (its code) in the indicator, in place of the icon. */
  flag?: string;
  /** The backdrop behind it on phones, in its banner's colour. */
  tone: StoryTone;
  /** A large picture on the gradient (its subject on the end side), fading into it. */
  picture?: string;
  node: ReactNode;
  /** The story's other half, under the stories: more of what the banner offers (a calendar, a list). */
  more?: ReactNode;
}

export type StoryTone = 'finder' | 'consult' | 'selfapply' | 'turkey';

// Whole class names, so Tailwind sees them (tokens.css: --story-*).
const BACKDROP: Record<StoryTone, string> = {
  finder: '[--story:var(--academy-night-gradient)]',
  consult: '[--story:var(--story-consult)]',
  selfapply: '[--story:var(--story-selfapply)]',
  turkey: '[--story:var(--story-turkey)]',
};

/**
 * The first banners of the home, as stories: an indicator names each one and fills while it
 * plays, the banner below. Phones: a bar for each story over the banners, which swipe side by
 * side. Wide screens: the indicator is a column at the start side (name and icon), the banner
 * beside it. They turn by themselves every 6 s (animate-story-*; hover pauses) until the person
 * touches or picks one.
 * Each banner has no colour of its own: its story's gradient is behind it. Phones: it fills the screen from its very top (the status bar takes
 * its top colour) down behind the stories; wide screens: it is the banner's card. On phones and the bar over it stays clear (PanelLayout reads
 * `data-stories-over`) until the stories scroll away.
 */
export function HomeSlider({ slides }: { slides: Slide[] }) {
  const { t } = useTranslation('home');
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  // Reduced motion: no turning by itself. Any touch or pick stops it for good.
  const [stopped, setStopped] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const count = slides.length;
  const playing = !stopped && count > 1;
  const section = useRef<HTMLElement>(null);
  const [over, setOver] = useState(true);
  const tone = slides[index]?.tone;

  // Still under the header bar: any part of the stories below its height.
  useEffect(() => {
    const element = section.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setOver(entry?.isIntersecting ?? false);
      },
      { rootMargin: '-64px 0px 0px 0px' },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [count]);

  useStoryChrome(!desktop && over ? tone : undefined);

  const go = (to: number) => {
    const element = track.current;
    const first = element?.children[0];
    const target = element?.children[to];
    // On phones, scrolling drives the active story so its colors follow the visible banner.
    if (
      element &&
      !desktop &&
      element.scrollWidth > element.clientWidth + 1 &&
      first instanceof HTMLElement &&
      target instanceof HTMLElement
    ) {
      element.scrollTo({
        left: target.offsetLeft - first.offsetLeft,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      });
    } else {
      setIndex(to);
    }
  };
  const stop = () => {
    setStopped(true);
  };

  if (count === 0) return null;
  const more = slides[index]?.more;
  const rtl = i18n.dir() === 'rtl';

  const bar = (at: number) => (
    <span
      aria-hidden="true"
      className="relative h-[3px] w-full flex-none overflow-hidden rounded-full bg-on-primary/25 lg:bg-track"
    >
      {(at < index || (at === index && !playing)) && (
        <span className="absolute inset-0 rounded-[inherit] bg-on-primary lg:bg-primary" />
      )}
      {at === index && playing && (
        <span
          key={index}
          onAnimationEnd={() => {
            go((index + 1) % count);
          }}
          className="absolute inset-0 origin-right animate-story-x rounded-[inherit] bg-on-primary group-hover/stories:[animation-play-state:paused] lg:bg-primary ltr:origin-left"
        />
      )}
    </span>
  );

  return (
    // Phones: the stories fill the screen down to the bottom tabs (the page's own bottom room taken
    // off), the banner on top and the rest for its other half. The footer steps aside (data-stories).
    <div
      data-stories
      onFocus={stop}
      className={`relative isolate flex flex-col gap-(--story-gap) ${styles.stories}`}
    >
      {/* The active story fills the viewport behind both the header and the bottom tabs. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-lvh lg:hidden"
      >
        {slides.map((slide, at) => (
          <span
            key={slide.key}
            className={`absolute inset-0 story-backdrop [mask-image:none] transition-opacity duration-700 ${BACKDROP[slide.tone]} ${
              at === index ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {slide.picture && (
              <Picture
                src={slide.picture}
                first={at === 0}
                className="end-0 top-14 h-[22rem] w-[92%]"
              />
            )}
            <span className="absolute inset-0 bg-linear-to-b from-transparent from-35% to-hero/70" />
          </span>
        ))}
        {/* Give Safari a solid color at the top edge, above the story's image and gradient. */}
        <span className="absolute inset-x-0 top-0 h-[max(1px,env(safe-area-inset-top))] bg-(--story-chrome)" />
      </div>
      <section
        ref={section}
        data-stories-over={over || undefined}
        aria-roledescription="carousel"
        aria-label={t('guest.story.label')}
        className="group/stories relative isolate flex flex-col gap-(--story-gap)"
      >
        <div
          role="tablist"
          aria-label={t('guest.story.label')}
          onPointerDown={stop}
          className={`flex gap-1.5 lg:mx-auto lg:w-full lg:max-w-3xl lg:gap-3 ${count < 2 ? 'hidden' : ''}`}
        >
          {slides.map((slide, at) => (
            <button
              key={slide.key}
              type="button"
              role="tab"
              aria-selected={at === index}
              onClick={() => {
                go(at);
              }}
              className={`flex min-w-0 flex-1 flex-col gap-2 rounded-xl pt-1 text-start transition-colors lg:gap-2.5 ${
                at === index
                  ? 'text-on-primary lg:text-text'
                  : 'text-on-primary/60 lg:text-text-3 lg:hover:text-text-2'
              }`}
            >
              {bar(at)}
              <span className="flex min-w-0 items-center gap-1.5">
                {slide.flag ? (
                  <span
                    aria-hidden="true"
                    className="block size-4 flex-none overflow-hidden rounded-full"
                  >
                    <Flag code={slide.flag} name="" />
                  </span>
                ) : (
                  <QuizIcon name={slide.icon} size={15} />
                )}
                <span className="truncate text-label font-bold lg:text-body">{slide.label}</span>
              </span>
            </button>
          ))}
        </div>

        {/* Phones: the banners side by side, swiped; the track scrolls (so it clips), so it runs to
            the screen's edges and leaves room under the banners for their shadow. Wide screens: the
            stories in one place, the current one in the middle with its other half under it, the
            next and the one before smaller and faded on each side (clicking one opens it). */}
        <div
          ref={track}
          onPointerDown={stop}
          onScroll={(event) => {
            if (!desktop) setIndex(visibleStory(event.currentTarget));
          }}
          className="relative flex snap-x snap-mandatory [scrollbar-width:none] gap-12 overflow-x-auto overscroll-x-contain max-lg:-mx-4 max-lg:-my-1 max-lg:scroll-px-4 max-lg:px-4 max-lg:py-1 lg:-mx-8 lg:grid lg:overflow-clip lg:[mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)] lg:py-(--story-gap) [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((slide, at) => {
            const away = offset(at, index, count);
            const shown = Math.abs(away) <= 1;
            return (
              <div
                key={slide.key}
                role="tabpanel"
                aria-label={slide.label}
                // With a picture behind it, the banner's own small picture steps aside (PhoneBanners).
                data-pictured={slide.picture ? true : undefined}
                style={
                  {
                    '--x': `${(rtl ? -1 : 1) * away * 88}%`,
                    '--s': away ? 0.86 : 1,
                  } as CSSProperties
                }
                className={`relative w-full flex-none snap-start lg:w-[min(64%,52rem)] lg:[transform:translateX(var(--x))_scale(var(--s))] lg:justify-self-center lg:transition-[transform,opacity] lg:duration-500 lg:[grid-area:1/1] ${
                  away
                    ? 'lg:absolute lg:inset-x-0 lg:top-(--story-gap) lg:z-0 lg:mx-auto lg:opacity-40'
                    : 'lg:z-10'
                } ${shown ? '' : 'lg:invisible lg:opacity-0'}`}
              >
                {/* Wide screens: each story's gradient is its banner's own card. */}
                <div className="relative lg:isolate lg:overflow-hidden lg:rounded-[2rem] lg:shadow-banner-ink">
                  <span
                    aria-hidden="true"
                    className={`absolute inset-0 -z-10 hidden story-backdrop [mask-image:none] lg:block ${BACKDROP[slide.tone]}`}
                  >
                    {slide.picture && (
                      <Picture
                        src={slide.picture}
                        first={at === 0}
                        className={slide.more ? 'inset-x-0 top-0 h-[17rem]' : 'inset-0'}
                      />
                    )}
                    {slide.more && (
                      <span className="absolute inset-0 bg-linear-to-b from-transparent from-30% to-hero/70" />
                    )}
                  </span>
                  {slide.node}
                  {slide.more && (
                    <div className={away === 0 ? 'hidden lg:block' : 'hidden'}>{slide.more}</div>
                  )}
                </div>
                {away !== 0 && (
                  // A side story is one button: it comes to the middle.
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={slide.label}
                    onClick={() => {
                      stop();
                      go(at);
                    }}
                    className="absolute inset-0 z-20 hidden cursor-pointer lg:block"
                  />
                )}
              </div>
            );
          })}
        </div>
      </section>
      {/* The active details set the page's minimum height, including when they need to scroll. */}
      {more && (
        <div onPointerDown={stop} className="flex flex-1 flex-col lg:hidden">
          {slides.map((slide, at) =>
            slide.more ? (
              <div
                key={slide.key}
                inert={at !== index}
                className={at === index ? 'flex flex-1 flex-col *:flex-1' : 'hidden'}
              >
                {slide.more}
              </div>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}

/** How far a story is from the current one, the short way round (−1 the one before, 1 the next). */
function offset(at: number, index: number, count: number) {
  let away = at - index;
  if (away > count / 2) away -= count;
  if (away < -count / 2) away += count;
  return away;
}

/**
 * A story's picture: covering its place from the end side (its subject), fading out toward the words
 * and the edges (story-picture). Mirrored left to right in LTR, where the words are on the left.
 */
function Picture({ src, first, className }: { src: string; first: boolean; className: string }) {
  return (
    <span className={`absolute story-picture ltr:-scale-x-100 ${className}`}>
      <img
        src={src}
        alt=""
        decoding="async"
        fetchPriority={first ? 'high' : 'low'}
        loading={first ? 'eager' : 'lazy'}
        className="size-full object-cover object-left"
      />
    </span>
  );
}

/** The nearest snap position, using signed offsets so RTL and LTR follow the same rule. */
function visibleStory(element: HTMLElement) {
  const first = element.children[0];
  if (!(first instanceof HTMLElement)) return 0;
  let nearest = 0;
  let distance = Number.POSITIVE_INFINITY;
  Array.from(element.children).forEach((child, index) => {
    if (!(child instanceof HTMLElement)) return;
    const delta = Math.abs(child.offsetLeft - first.offsetLeft - element.scrollLeft);
    if (delta < distance) {
      nearest = index;
      distance = delta;
    }
  });
  return nearest;
}
