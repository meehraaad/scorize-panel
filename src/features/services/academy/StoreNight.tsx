import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import coursesPicture from '@/assets/academy/story-cards/courses-cutout.webp?no-inline';
import selfApplyPicture from '@/assets/academy/story-cards/self-apply-cutout.webp?no-inline';
import writingPicture from '@/assets/academy/story-cards/writing-cutout.webp?no-inline';
import coursesThumbnail from '@/assets/academy/stories/courses-cutout.webp?no-inline';
import languageThumbnail from '@/assets/academy/stories/language-cutout.webp?no-inline';
import selfApplyThumbnail from '@/assets/academy/stories/self-apply-cutout.webp?no-inline';
import writingThumbnail from '@/assets/academy/stories/writing-cutout.webp?no-inline';
import { useFormat } from '@/lib/i18n/useFormat';
import { selfApplyHref } from '@/lib/applicant/selfApplyLink';
import { useBuy, useStore } from './useStore';

interface Story {
  key: string;
  label: string;
  thumbnail: string;
  /** Artwork for the larger story card. */
  picture: string;
  tag: string;
  title: string;
  proof: string;
  price: { amount: number; from?: boolean } | null;
  cta: string;
  to?: string;
  act?: () => void;
  busy?: boolean;
}

/**
 * The store's top on phones (canvas «آکادمی v2», AcademyStore): the title and tabs on the night
 * backdrop, a ring per story (the current one lit, seen ones dim, «زبان» soon), and the story's
 * card: its picture, a bar per story that fills while it plays, the offer and its price. Stories
 * turn by themselves (6 s, the home's pace) until the person picks or taps one. The header bar
 * stays clear over it (`data-stories-over`, PanelLayout).
 */
export function StoreNight({ header, onLanguage }: { header: ReactNode; onLanguage: () => void }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const { bestseller: course, writingFrom } = useStore();
  const { buy, pending } = useBuy();
  const night = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(true);
  const [at, setAt] = useState(0);
  const [seen, setSeen] = useState(() => new Set([0]));
  const [stopped, setStopped] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const stories: Story[] = [
    {
      key: 'self',
      label: t('store.shelf.self'),
      thumbnail: selfApplyThumbnail,
      picture: selfApplyPicture,
      tag: t('store.self.badge'),
      title: t('store.self.title'),
      proof: t('store.self.proof'),
      price: null,
      cta: t('store.self.cta'),
      to: selfApplyHref('/contract'),
    },
    {
      key: 'writing',
      label: t('store.writing.ring'),
      thumbnail: writingThumbnail,
      picture: writingPicture,
      tag: t('store.writing.title'),
      title: t('store.writing.text'),
      proof: t('store.writing.tags'),
      price: writingFrom === null ? null : { amount: writingFrom, from: true },
      cta: writingFrom === null ? t('store.open') : t('store.writing.order'),
      to: writingFrom === null ? '/documents' : '/documents/sop',
    },
    {
      key: 'learn',
      label: t('store.courses.ring'),
      thumbnail: coursesThumbnail,
      picture: coursesPicture,
      ...(course
        ? {
            tag: t('store.bestseller'),
            title: course.title,
            proof: [
              course.lessons > 1 && t('store.courses.lessons', { n: f.number(course.lessons) }),
              course.summary,
            ]
              .filter(Boolean)
              .join(' · '),
            price: { amount: course.price },
            cta: t('store.courses.buy'),
            act: () => buy(course),
            busy: pending === course.id,
          }
        : {
            tag: t('store.courses.ring'),
            title: t('store.courses.titleAll'),
            proof: t('store.paths.learn.text'),
            price: null,
            cta: t('store.open'),
            to: '/services?shelf=courses',
          }),
    },
  ];

  const count = stories.length;
  const story = stories[at];
  const playing = !stopped;

  const go = (next: number) => {
    const to = (next + count) % count;
    setAt(to);
    setSeen((current) => new Set(current).add(to));
  };
  const pick = (next: number) => {
    setStopped(true);
    go(next);
  };

  // The header bar stays clear while the night top is under it.
  useEffect(() => {
    const element = night.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setOver(entry?.isIntersecting ?? false);
      },
      { rootMargin: '-64px 0px 0px 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  if (!story) return null;

  const ring = (on: boolean, wasSeen: boolean) =>
    on
      ? 'bg-[conic-gradient(from_200deg,var(--luxe-gold-light),var(--academy-live),var(--primary),var(--luxe-gold-light))]'
      : wasSeen
        ? 'bg-white/28'
        : 'bg-linear-160 from-luxe-gold-light to-[var(--luxe-gold)]';

  return (
    <div
      ref={night}
      data-stories-over={over || undefined}
      data-mobile-chrome={over ? '--academy-night' : undefined}
      className="relative -mx-4 -mt-(--panel-top) flex flex-col gap-4 bg-academy-night px-5 pt-[calc(var(--panel-top)+12px)] pb-12 text-on-primary"
    >
      {header}

      {/* The stories' rings: each one opens its story. */}
      <div
        role="tablist"
        aria-label={t('store.stories')}
        className="-mx-5 flex [scrollbar-width:none] gap-3.5 overflow-x-auto px-5 py-0.5 [&::-webkit-scrollbar]:hidden"
      >
        {stories.map((item, position) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={position === at}
            onClick={() => pick(position)}
            className="flex w-[68px] flex-none flex-col items-center gap-1.5"
          >
            <span
              className={`flex size-[66px] items-center justify-center rounded-full p-[2.5px] ${ring(position === at, seen.has(position))}`}
            >
              <span className="flex size-[58px] items-center justify-center overflow-hidden rounded-full bg-academy-plum shadow-[0_0_0_2.5px_var(--academy-night)]">
                <img
                  src={item.thumbnail}
                  alt=""
                  width={58}
                  height={58}
                  className="block size-[58px] object-contain p-1"
                />
              </span>
            </span>
            <span
              className={`text-caption whitespace-nowrap ${
                position === at ? 'font-bold text-on-primary' : 'font-medium text-on-primary/78'
              }`}
            >
              {item.label}
            </span>
          </button>
        ))}
        <button
          type="button"
          onClick={onLanguage}
          className="flex w-[68px] flex-none flex-col items-center gap-1.5 opacity-80"
        >
          <span className="flex size-[66px] items-center justify-center rounded-full p-[2.5px] shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.3)]">
            <img
              src={languageThumbnail}
              alt=""
              width={58}
              height={58}
              className="block size-[58px] rounded-full bg-academy-plum object-contain p-1"
            />
          </span>
          <span className="text-caption whitespace-nowrap text-on-primary/60">
            {t('store.language.ring')}
          </span>
        </button>
      </div>

      {/* The story's card. */}
      <article
        role="tabpanel"
        aria-roledescription={t('store.slide')}
        aria-label={story.title}
        className="relative flex min-h-[380px] flex-col overflow-hidden rounded-[28px] bg-academy-plum pt-24 shadow-[0_30px_60px_-30px_rgb(0_0_0/0.9),inset_0_0_0_0.8px_rgb(255_255_255/0.12)]"
      >
        <img
          src={story.picture}
          alt=""
          width={288}
          height={288}
          decoding="async"
          className="pointer-events-none absolute -end-10 top-12 block w-[76%] max-w-72 opacity-70"
        />
        <span aria-hidden="true" className="absolute inset-0 bg-academy-shade" />
        <div aria-hidden="true" className="absolute inset-x-3.5 top-3.5 flex gap-1">
          {stories.map((item, position) => (
            <span
              key={item.key}
              className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-white/30"
            >
              {(position < at || (position === at && !playing)) && (
                <span className="absolute inset-0 bg-on-primary" />
              )}
              {position === at && playing && (
                <span
                  key={at}
                  onAnimationEnd={() => go(at + 1)}
                  className="absolute inset-0 origin-right animate-story-x bg-on-primary ltr:origin-left"
                />
              )}
            </span>
          ))}
        </div>
        <span className="absolute inset-x-3.5 top-7 flex items-center gap-2 text-[13px] font-semibold">
          <span
            aria-hidden="true"
            className="flex size-7 items-center justify-center rounded-full bg-linear-160 from-primary to-[var(--luxe-gold)] text-[11px] font-extrabold"
          >
            {t('store.brandMark')}
          </span>
          {t('store.brand')}
        </span>
        {/* Tap the start side for the story before, the end side for the next (RTL: left). */}
        <button
          type="button"
          aria-label={t('store.prev')}
          onClick={() => pick(at - 1)}
          className="absolute start-0 top-16 bottom-0 w-1/2"
        />
        <button
          type="button"
          aria-label={t('store.next')}
          onClick={() => pick(at + 1)}
          className="absolute end-0 top-16 bottom-0 w-1/2"
        />
        <div className="relative mt-auto flex flex-col gap-2 px-5 pb-5">
          <span className="self-start rounded-full bg-luxe-gold-light px-2.5 py-0.5 text-caption font-bold text-academy-night">
            {story.tag}
          </span>
          <h2 className="m-0 font-display text-[26px] leading-[1.55] font-bold">{story.title}</h2>
          <span className="flex items-center gap-1.5 text-[13px] text-on-primary/86">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-luxe-gold-light" />
            {story.proof}
          </span>
          <div className="flex items-center gap-3 pt-2.5">
            {story.to ? (
              <Link
                to={story.to}
                className="flex h-[52px] flex-1 items-center justify-center rounded-full bg-white text-[15px] font-extrabold text-academy-night"
              >
                {story.cta}
              </Link>
            ) : (
              <button
                type="button"
                onClick={story.act}
                disabled={story.busy}
                className="flex h-[52px] flex-1 items-center justify-center rounded-full bg-white text-[15px] font-extrabold text-academy-night disabled:opacity-60"
              >
                {story.cta}
              </button>
            )}
            {story.price && (
              <span className="flex min-w-[92px] flex-col items-end leading-[1.4]">
                <span className="text-base font-extrabold tabular-nums">
                  {story.price.amount === 0
                    ? t('store.free')
                    : story.price.from
                      ? t('store.from', { amount: f.number(story.price.amount) })
                      : f.number(story.price.amount)}
                </span>
                {story.price.amount > 0 && (
                  <span className="text-caption text-on-primary/70">{t('store.toman')}</span>
                )}
              </span>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
