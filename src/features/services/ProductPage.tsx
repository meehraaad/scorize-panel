import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, useEffect, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { BackLink } from '@/components/ui/BackLink';
import { Icon } from '@/components/ui/Icon';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { useModal } from '@/components/ui/useModal';
import { TextAreaField } from '@/components/ui/TextField';
import { ApiError } from '@/lib/api/client';
import { useSearchParams } from '@/lib/router/searchParams';
import { useFormat } from '@/lib/i18n/useFormat';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { useNow } from '@/lib/useNow';
import { toast } from '@/lib/toast';
import { safeHref } from '@/lib/url';
import {
  productCommentsQuery,
  productQuery,
  type ProductComment,
  type ProductPage as Product,
  type RichBlock,
} from './api';
import { openedSheet, useProductLink } from './academy/paths';
import { ProductAction } from './academy/ProductAction';
import { useKind } from './academy/useKind';
import { CARD, Rail, ShelfCard, Price } from './academy/parts';
import { NotFound } from './components/NotFound';
import { useBuyProduct, useCommentOnProduct } from './mutations';

/**
 * One product of the academy (design: artifact «Scorize product detail»): everything the main
 * site's product page shows (picture and cover, price and discount countdown, description,
 * audiences, lessons, teachers, the money-back guarantee, FAQ, comments and similar courses) with
 * the person's own state: on sale, an open payment, owned, or no longer sold. Lang docs/academy.md.
 */
export default function ProductPage() {
  const id = Number(useParams().id);
  if (!Number.isInteger(id) || id <= 0) return <NotFound />;
  return <ProductView id={id} key={id} />;
}

/**
 * Phones and tablets: a product opens over the academy (`?product=<id>`) as a sheet that rises from
 * the bottom to the full screen, closed by its × (or Esc, or back). Its own scroll: the tabs and the
 * buy bar stick to the sheet (`--panel-top` is its header, `--panel-bottom` none).
 */
export function ProductSheet({ id }: { id: number }) {
  const { t } = useTranslation('services');
  const navigate = useNavigate();
  const state: unknown = useLocation().state;
  const [, setSearch] = useSearchParams();
  const close = () => {
    // Opened from a link here: going back keeps history clean (back won't open it again).
    if (openedSheet(state)) void navigate(-1);
    else
      setSearch(
        (current) => {
          current.delete('product');
          return current;
        },
        { replace: true, preventScrollReset: true },
      );
  };
  const modal = useModal({ open: true, onClose: close, focusSelf: true });
  return (
    <dialog
      aria-label={t('product.sheet')}
      tabIndex={-1}
      {...modal.props}
      className="m-0 h-dvh max-h-none w-full max-w-none animate-sheet-up overflow-y-auto overscroll-contain bg-canvas p-0 text-text outline-none [--panel-bottom:env(safe-area-inset-bottom)] [--panel-top:3.5rem]"
    >
      <div className="sticky top-0 z-30 flex h-14 items-center justify-end bg-canvas/95 px-2 backdrop-blur-[10px]">
        <button
          type="button"
          onClick={modal.close}
          aria-label={t('product.close')}
          className="inline-flex size-11 items-center justify-center rounded-full bg-surface text-text shadow-[0_1px_2px_rgb(36_22_31/0.08)]"
        >
          <Icon name="close" />
        </button>
      </div>
      <div className="px-4 pb-6">
        <Suspense fallback={<PageSkeleton kind="detail" />}>
          <ProductView id={id} key={id} inSheet />
        </Suspense>
      </div>
    </dialog>
  );
}

/** The page's sections in order; each is left out (with its tab) when the product has none. */
const SECTIONS = [
  'about',
  'audiences',
  'lessons',
  'teachers',
  'guarantee',
  'faq',
  'comments',
] as const;
/** A lesson row under the one before it. */
const DIVIDER = 'border-t border-hair';
type Section = (typeof SECTIONS)[number];

const sectionId = (section: Section) => `product-${section}`;

/** The ink button of the design: near-black on light, light on dark. */
const INK =
  'inline-flex min-h-tap items-center justify-center gap-2.5 rounded-2xl bg-text px-5 font-semibold text-canvas hover:opacity-90 disabled:opacity-60';
const TITLE = 'm-0 font-display text-section font-bold';
const DIVIDED =
  'flex scroll-mt-[calc(var(--panel-top)+72px)] flex-col gap-4 border-t border-hair pt-10 lg:pt-14';

function ProductView({ id, inSheet = false }: { id: number; inSheet?: boolean }) {
  const { t } = useTranslation('services');
  const { data } = useSuspenseQuery(productQuery(id));
  // Over the academy, the tab keeps the academy's title (it isn't set again when the sheet closes).
  useDocumentTitle(inSheet ? t('title') : (data?.title ?? t('title')));
  if (!data) return <NotFound />;

  const has: Record<Section, boolean> = {
    about: data.description.length > 0,
    audiences: data.audiences.length > 0,
    lessons: data.lessons.length > 0,
    teachers: data.teachers.length > 0,
    guarantee: true,
    faq: data.faq.length > 0,
    comments: true,
  };
  const sections = SECTIONS.filter((section) => has[section]);
  const cover = safeHref(data.cover);
  const buyBar = !data.owned && data.available;

  return (
    <div className="flex flex-col gap-8 lg:gap-12">
      {!inSheet && <BackLink to="/services">{t('product.back')}</BackLink>}
      {cover && (
        <img
          src={cover}
          alt=""
          className="block h-[120px] w-full rounded-[24px] bg-track object-cover lg:h-[200px] lg:rounded-[28px]"
        />
      )}
      <Hero data={data} compactAction={buyBar} />
      <Tabs data={data} sections={sections} />
      <div className="flex flex-wrap items-start gap-x-16 gap-y-10">
        <Includes data={data} />
        <div className="flex max-w-[760px] min-w-0 flex-[999_1_520px] flex-col">
          {has.about && (
            <section
              id={sectionId('about')}
              aria-labelledby="product-about-title"
              className="flex scroll-mt-[calc(var(--panel-top)+72px)] flex-col gap-3.5"
            >
              <h2 id="product-about-title" className={TITLE}>
                {t('product.tab.about')}
              </h2>
              <Blocks blocks={data.description} />
            </section>
          )}
          {has.audiences && <Audiences data={data} />}
          {has.lessons && <Lessons data={data} />}
          {has.teachers && <Teachers data={data} />}
          <Guarantee />
          {has.faq && <Faq data={data} />}
          <Comments data={data} />
        </div>
      </div>
      {data.related.length > 0 && <Related data={data} />}
      {buyBar && <BuyBar data={data} />}
    </div>
  );
}

// region Hero

function Hero({ data, compactAction }: { data: Product; compactAction: boolean }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const length = useLength();
  const picture = safeHref(data.picture);
  const minutes = data.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0);
  const kicker = [...data.topics, t(`product.kind.${data.kind}`)].join(' · ');

  return (
    <section
      aria-labelledby="product-title"
      className="flex flex-wrap items-center gap-x-14 gap-y-7"
    >
      <div className="relative aspect-video min-w-0 flex-[1_1_340px] overflow-hidden rounded-[24px] text-on-hero shadow-luxe bg-luxe lg:aspect-[4/3] lg:rounded-[28px]">
        {picture ? (
          <img src={picture} alt="" className="absolute inset-0 block size-full object-cover" />
        ) : (
          <span
            aria-hidden="true"
            className="absolute inset-0 flex flex-col justify-end gap-1 p-[9%]"
          >
            <span
              dir="auto"
              className="font-display text-[44px] leading-none font-bold lg:text-[72px]"
            >
              {data.tag}
            </span>
            <span className="text-small text-luxe-gold-light lg:text-lead">{data.title}</span>
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-4">
        <span className="flex items-center gap-2.5 text-label font-medium text-academy-bronze">
          <span aria-hidden="true" className="block h-px w-6 bg-academy-rim" />
          {kicker}
        </span>
        <h1 id="product-title" className="m-0 font-display text-title font-bold">
          {data.title}
        </h1>
        {data.summary && <p className="m-0 text-body text-text-2">{data.summary}</p>}
        <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1.5 p-0 text-small text-text-2">
          {data.lessons.length > 0 && (
            <li className="flex items-center gap-1.5">
              <Icon name="video" size={16} className="text-primary-text" />
              {t('product.lessonsMeta', {
                n: f.number(data.lessons.length),
                time: length(minutes),
              })}
            </li>
          )}
          <li>
            <a href={`#${sectionId('comments')}`} className="flex min-h-6 items-center gap-1.5">
              <Icon name="chat" size={16} className="text-primary-text" />
              {t('product.commentsCount', { n: f.number(data.comments.count) })}
            </a>
          </li>
          {data.buyers > 0 && (
            <li className="flex items-center gap-1.5">
              <Icon name="users" size={16} className="text-primary-text" />
              {t('product.buyers', { n: f.number(data.buyers) })}
            </li>
          )}
        </ul>

        <div className="flex flex-col gap-4 border-t border-hair pt-5">
          <PriceBlock data={data} />
          <div className={`flex gap-2.5 ${compactAction ? 'max-lg:hidden' : ''}`}>
            <MainAction data={data} className="h-[60px] flex-1 text-base" />
            <ShareButton title={data.title} />
          </div>
          {!data.owned && data.available && data.price > 0 && (
            <p className="m-0 flex items-center gap-2 text-caption text-text-2">
              <Icon name="shield" size={16} className="flex-none text-academy-bronze" />
              <span>
                {t('product.promise')}{' '}
                <a
                  href={`#${sectionId('guarantee')}`}
                  className="text-text underline decoration-academy-rim underline-offset-4"
                >
                  {t('product.terms')}
                </a>
              </span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function PriceBlock({ data }: { data: Product }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  if (data.owned)
    return (
      <span className="flex items-center gap-2 self-start rounded-full bg-good-tint px-3.5 py-1 text-small font-semibold text-good">
        <Icon name="check" size={16} />
        {t('product.owned')}
      </span>
    );
  if (!data.available)
    return (
      <div className="flex flex-col gap-1">
        <span className="font-display text-[26px] leading-[1.4] font-bold text-text-2">
          {t('product.off')}
        </span>
        <p className="m-0 text-small text-text-2">{t('product.offText')}</p>
      </div>
    );
  if (data.price === 0)
    return (
      <span className="font-display text-[30px] leading-[1.4] font-bold">{t('product.free')}</span>
    );
  const discounted = data.old_price !== null && data.old_price > data.price;
  return (
    <div className="flex flex-col gap-3">
      {discounted && data.old_price !== null && (
        <span className="flex items-center gap-3">
          <del aria-label={t('product.oldPrice')} className="text-body text-text-2 tabular-nums">
            {f.number(data.old_price)}
          </del>
          <span className="rounded-full bg-academy-sand px-2.5 py-0.5 text-caption font-bold text-academy-bronze">
            {t('product.discount', {
              n: f.number(Math.round(((data.old_price - data.price) / data.old_price) * 100)),
            })}
          </span>
        </span>
      )}
      <span className="flex items-baseline gap-2">
        <span className="font-display text-[30px] leading-[1.3] font-bold tabular-nums lg:text-[34px]">
          {f.number(data.price)}
        </span>
        <span className="text-small text-text-2">{t('product.toman')}</span>
      </span>
      {discounted && data.discount_ends_at && <Countdown until={data.discount_ends_at} />}
    </div>
  );
}

/** Days, hours, minutes and seconds to the discount's end; gone once it ends. */
function Countdown({ until }: { until: string }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const now = useNow(1000);
  const left = Math.floor((new Date(until).getTime() - now) / 1000);
  if (left <= 0) return null;
  const parts = [
    { value: Math.floor(left / 86_400), unit: t('product.unit.days') },
    { value: Math.floor((left % 86_400) / 3600), unit: t('product.unit.hours') },
    { value: Math.floor((left % 3600) / 60), unit: t('product.unit.minutes') },
    { value: left % 60, unit: t('product.unit.seconds') },
  ];
  return (
    <div className="flex flex-wrap items-center gap-3.5">
      <span className="text-small text-text-2">{t('product.endsIn')}</span>
      <span role="timer" className="flex gap-1.5">
        {parts.map((part) => (
          <span
            key={part.unit}
            className="flex min-w-12 flex-col items-center rounded-xl bg-surface px-1 pt-1 pb-0.5 leading-[1.4] ring-1 ring-hair"
          >
            <span className="text-[17px] font-bold tabular-nums">
              {f.digits(String(part.value).padStart(2, '0'))}
            </span>
            <span className="text-[10.5px] text-text-2">{part.unit}</span>
          </span>
        ))}
      </span>
    </div>
  );
}

/** Buy (or pay the open payment, or start a free one), open it once owned, else ask support. */
function MainAction({ data, className }: { data: Product; className: string }) {
  const { t } = useTranslation('services');
  const navigate = useNavigate();
  const client = useQueryClient();
  const buy = useBuyProduct();
  if (data.owned)
    return (
      <Link to={`/services/packages/${String(data.id)}`} className={`${INK} ${className}`}>
        <Icon name="play" size={16} filled className="text-luxe-gold-light" />
        {t('product.enter')}
      </Link>
    );
  if (!data.available)
    return (
      <Link
        to="/tickets"
        className={`inline-flex min-h-tap items-center justify-center rounded-2xl border border-line-2 px-5 font-semibold ${className}`}
      >
        {t('product.ask')}
      </Link>
    );
  if (data.payment_id !== null)
    return (
      <Link to={`/payments/${String(data.payment_id)}`} className={`${INK} ${className}`}>
        {t('product.pay')}
      </Link>
    );
  return (
    <button
      type="button"
      disabled={buy.isPending}
      onClick={() =>
        buy.mutate(data.id, {
          onError: (error) => {
            // Bought meanwhile (another tab): read the page again.
            if (error instanceof ApiError && error.status === 409)
              void client.invalidateQueries({ queryKey: productQuery(data.id).queryKey });
            else toast.error(t('store.buyError'));
          },
          onSuccess: ({ payment_id }) => {
            if (payment_id !== null) void navigate(`/payments/${String(payment_id)}`);
            else {
              toast.success(t('store.bought', { title: data.title }));
              void navigate(`/services/packages/${String(data.id)}`);
            }
          },
        })
      }
      className={`${INK} ${className}`}
    >
      {buy.isPending
        ? t('product.buying')
        : data.price === 0
          ? t('product.buyFree')
          : t('product.buy')}
      {!buy.isPending && <Icon name="chevronStart" size={18} className="text-luxe-gold-light" />}
    </button>
  );
}

function ShareButton({ title }: { title: string }) {
  const { t } = useTranslation('services');
  const share = async () => {
    const url = window.location.href;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
      } catch {
        // Closed by the person: nothing to say.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t('product.copied'));
    } catch {
      toast.error(t('product.comments.error'));
    }
  };
  return (
    <button
      type="button"
      aria-label={t('product.share')}
      onClick={() => void share()}
      className="flex size-[60px] flex-none items-center justify-center rounded-2xl border border-line-2 bg-surface text-text hover:bg-canvas"
    >
      <Icon name="share" size={20} />
    </button>
  );
}

// endregion

// region Tabs and what it includes

/** The section under the sticky tabs, as the page scrolls. */
function useActiveSection(sections: readonly Section[]) {
  const [active, setActive] = useState<Section | null>(sections[0] ?? null);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((entry) => entry.isIntersecting);
        const top = seen.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        const found = sections.find((section) => sectionId(section) === top?.target.id);
        if (found) setActive(found);
      },
      { rootMargin: '-140px 0px -55% 0px' },
    );
    for (const section of sections) {
      const element = document.getElementById(sectionId(section));
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [sections]);
  return active;
}

function Tabs({ data, sections }: { data: Product; sections: readonly Section[] }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const active = useActiveSection(sections);
  const buy = !data.owned && data.available && data.payment_id === null;
  return (
    <nav
      aria-label={t('product.sections')}
      className="sticky top-(--panel-top) z-10 -mx-4 flex items-center justify-between gap-4 border-b border-hair bg-canvas/95 px-4 backdrop-blur-[10px] lg:mx-0 lg:px-0"
    >
      <div className="flex [scrollbar-width:none] gap-1 overflow-x-auto [&::-webkit-scrollbar]:hidden">
        {sections.map((section) => (
          <a
            key={section}
            href={`#${sectionId(section)}`}
            aria-current={active === section ? 'location' : undefined}
            className={`flex min-h-[52px] flex-none items-center px-3 text-small whitespace-nowrap ${
              active === section
                ? 'font-bold text-text shadow-[inset_0_-2px_0_var(--academy-rim)]'
                : 'text-text-2 hover:text-text'
            }`}
          >
            {t(`product.tab.${section}`)}
          </a>
        ))}
      </div>
      {buy && (
        <div className="hidden flex-none items-center gap-3.5 lg:flex">
          {data.price > 0 && (
            <span className="text-small font-bold tabular-nums">
              {f.number(data.price)}{' '}
              <span className="font-normal text-text-2">{t('product.toman')}</span>
            </span>
          )}
          <MainAction data={data} className="h-10 min-h-10 rounded-xl px-4 text-small" />
        </div>
      )}
    </nav>
  );
}

function Includes({ data }: { data: Product }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const length = useLength();
  const minutes = data.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0);
  const free = data.lessons.filter((lesson) => lesson.free).length;
  const items = [
    data.lessons.length > 1
      ? t('product.includes.lessons', { n: f.number(data.lessons.length), time: length(minutes) })
      : data.kind === 'video' && t('product.includes.video'),
    !data.owned && free > 0 && t('product.includes.free', { n: f.number(free) }),
    data.downloadable && t('product.includes.download'),
    data.spot_player && t('product.includes.secure'),
    t('product.includes.panel'),
    t('product.includes.guarantee'),
  ].filter((item): item is string => Boolean(item));
  return (
    <aside
      aria-labelledby="product-includes"
      className={`${CARD} box-border min-w-0 flex-[1_1_260px] p-6 lg:sticky lg:top-[calc(var(--panel-top)+76px)] lg:order-2`}
    >
      <h2 id="product-includes" className="m-0 mb-2 text-small font-bold text-academy-bronze">
        {t('product.includes.title')}
      </h2>
      <ul className="m-0 flex list-none flex-col p-0 text-small">
        {items.map((item, index) => (
          <li
            key={item}
            className={`flex min-h-11 items-center gap-3 ${index ? 'border-t border-hair' : ''}`}
          >
            <span aria-hidden="true" className="size-1.5 flex-none rounded-full bg-academy-rim" />
            {item}
          </li>
        ))}
      </ul>
    </aside>
  );
}

// endregion

// region Sections

/** The site's rich text as plain blocks. */
function Blocks({ blocks, small = false }: { blocks: RichBlock[]; small?: boolean }) {
  const text = small ? 'text-small text-text-2' : 'text-body text-text';
  return (
    <div className="flex flex-col gap-3">
      {blocks.map((block, index) => {
        const key = `${block.kind}-${String(index)}`;
        switch (block.kind) {
          case 'heading':
            return (
              <h3 key={key} className="m-0 pt-2 text-lead font-bold">
                {block.text}
              </h3>
            );
          case 'paragraph':
            return (
              <p key={key} className={`m-0 whitespace-pre-line ${text}`}>
                {block.text}
              </p>
            );
          case 'image': {
            const src = safeHref(block.src);
            return (
              src && (
                <img
                  key={key}
                  src={src}
                  alt=""
                  loading="lazy"
                  className="block max-w-full rounded-2xl"
                />
              )
            );
          }
          default: {
            const items = (
              <>
                {block.items.map((item, position) => (
                  <li key={`${item}-${String(position)}`} className="flex gap-2.5">
                    <span aria-hidden="true" className="flex-none pt-0.5 text-primary-text">
                      {block.kind === 'numbered' ? (
                        `${String(position + 1)}.`
                      ) : (
                        <Icon name="check" size={18} />
                      )}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </>
            );
            const listClass = `m-0 flex flex-col gap-2 p-0 ${text} list-none`;
            return block.kind === 'numbered' ? (
              <ol key={key} className={listClass}>
                {items}
              </ol>
            ) : (
              <ul key={key} className={listClass}>
                {items}
              </ul>
            );
          }
        }
      })}
    </div>
  );
}

function Audiences({ data }: { data: Product }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  return (
    <section
      id={sectionId('audiences')}
      aria-labelledby="product-audiences-title"
      className={DIVIDED}
    >
      <h2 id="product-audiences-title" className={TITLE}>
        {t('product.audiences')}
      </h2>
      <ol className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3 p-0">
        {data.audiences.map((audience, index) => (
          <li key={audience.title} className={`${CARD} flex gap-3.5 p-[18px]`}>
            <span
              aria-hidden="true"
              className="font-display text-[15px] leading-[1.9] font-bold text-academy-bronze"
            >
              {f.digits(String(index + 1).padStart(2, '0'))}
            </span>
            <span className="flex flex-col leading-[1.75]">
              <span className="font-bold">{audience.title}</span>
              {audience.description && (
                <span className="text-small text-text-2">{audience.description}</span>
              )}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Lessons({ data }: { data: Product }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const free = data.lessons.filter((lesson) => lesson.free).length;
  return (
    <section id={sectionId('lessons')} aria-labelledby="product-lessons-title" className={DIVIDED}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="product-lessons-title" className={TITLE}>
          {t('product.lessons.title')}
        </h2>
        <span className="text-caption text-text-2">
          {free > 0 && !data.owned
            ? t('product.lessons.summaryFree', {
                n: f.number(data.lessons.length),
                free: f.number(free),
              })
            : t('product.lessons.summary', { n: f.number(data.lessons.length) })}
        </span>
      </header>
      <ol className={`${CARD} m-0 list-none overflow-hidden p-0`}>
        {data.lessons.map((lesson, index) => {
          const open = data.owned || (lesson.free && lesson.url !== null);
          const row = (
            <>
              <span
                aria-hidden="true"
                className={`flex size-[30px] flex-none items-center justify-center rounded-full text-caption font-semibold ${
                  open ? 'bg-academy-cream text-academy-wine' : 'bg-track text-text-2'
                }`}
              >
                {f.number(index + 1)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col leading-[1.6]">
                <bdi className="text-small font-medium">{lesson.title}</bdi>
                {lesson.minutes > 0 && (
                  <span className="text-caption text-text-2">
                    {t('package.minutes', { n: f.number(lesson.minutes) })}
                  </span>
                )}
              </span>
              {lesson.free && !data.owned && (
                <span className="rounded-full bg-academy-sand px-2.5 text-caption font-semibold text-academy-bronze">
                  {t('product.free')}
                </span>
              )}
              {open ? (
                <span
                  aria-hidden="true"
                  className="flex size-11 flex-none items-center justify-center rounded-full bg-text text-luxe-gold-light"
                >
                  <Icon name="play" size={15} filled />
                </span>
              ) : (
                <span
                  role="img"
                  aria-label={t('product.lessons.locked')}
                  className="flex size-11 flex-none items-center justify-center text-text-3"
                >
                  <Icon name="lock" size={18} />
                </span>
              )}
            </>
          );
          const rowClass = `flex min-h-16 items-center gap-3.5 px-[18px]${index ? ` ${DIVIDER}` : ''}`;
          const label = t('product.lessons.play', { title: lesson.title });
          return (
            <li key={lesson.id}>
              {data.owned ? (
                <Link
                  to={`/services/packages/${String(data.id)}`}
                  aria-label={label}
                  className={rowClass}
                >
                  {row}
                </Link>
              ) : open && lesson.url ? (
                <a
                  href={safeHref(lesson.url)}
                  target="_blank"
                  rel="noopener"
                  aria-label={label}
                  className={rowClass}
                >
                  {row}
                </a>
              ) : (
                <div className={rowClass}>{row}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Teachers({ data }: { data: Product }) {
  const { t } = useTranslation('services');
  return (
    <section
      id={sectionId('teachers')}
      aria-labelledby="product-teachers-title"
      className={DIVIDED}
    >
      <h2 id="product-teachers-title" className={TITLE}>
        {t('product.teachers')}
      </h2>
      <div className="flex flex-col gap-6">
        {data.teachers.map((teacher) => {
          const photo = safeHref(teacher.photo);
          return (
            <div key={teacher.name} className="flex items-start gap-4">
              {photo ? (
                <img src={photo} alt="" className="size-16 flex-none rounded-full object-cover" />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex size-16 flex-none items-center justify-center rounded-full font-display text-[20px] font-bold text-luxe-gold-light shadow-luxe bg-luxe"
                >
                  {teacher.name.trim().charAt(0)}
                </span>
              )}
              <div className="flex min-w-0 flex-col gap-1.5">
                <h3 className="m-0 text-lead font-bold">{teacher.name}</h3>
                <Blocks blocks={teacher.bio} small />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Guarantee() {
  const { t } = useTranslation('services');
  return (
    <section
      id={sectionId('guarantee')}
      aria-labelledby="product-guarantee-title"
      className="mt-10 flex scroll-mt-[calc(var(--panel-top)+72px)] flex-wrap items-center gap-x-7 gap-y-5 overflow-hidden rounded-[28px] p-6 text-on-hero shadow-luxe bg-luxe lg:mt-14 lg:px-9 lg:py-8"
    >
      <span
        aria-hidden="true"
        className="flex size-[76px] flex-none items-center justify-center rounded-full text-luxe-gold-light ring-1 ring-luxe-gold-light/60"
      >
        <Icon name="check" size={28} />
      </span>
      <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-2">
        <h2 id="product-guarantee-title" className="m-0 font-display text-section font-bold">
          {t('product.guarantee.title')}
        </h2>
        <p className="m-0 text-small leading-[1.95] text-on-luxe-2">
          {t('product.guarantee.text')}
        </p>
      </div>
    </section>
  );
}

function Faq({ data }: { data: Product }) {
  const { t } = useTranslation('services');
  return (
    <section
      id={sectionId('faq')}
      aria-labelledby="product-faq-title"
      className="flex scroll-mt-[calc(var(--panel-top)+72px)] flex-col pt-10 lg:pt-14"
    >
      <h2 id="product-faq-title" className={`${TITLE} mb-2`}>
        {t('product.faq')}
      </h2>
      {data.faq.map((item, index) => (
        <details key={item.question} open={index === 0} className="group border-b border-hair">
          <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-4 text-body font-semibold [&::-webkit-details-marker]:hidden">
            <span>{item.question}</span>
            <Icon
              name="chevronDown"
              size={18}
              className="flex-none text-academy-bronze transition-transform group-open:rotate-180"
            />
          </summary>
          <p className="m-0 pb-[18px] text-small whitespace-pre-line text-text-2">{item.answer}</p>
        </details>
      ))}
    </section>
  );
}

// endregion

// region Comments

function Comments({ data }: { data: Product }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const client = useQueryClient();
  const [more, setMore] = useState<ProductComment[]>([]);
  const [page, setPage] = useState(data.comments.page);
  const [hasMore, setHasMore] = useState(data.comments.has_more);
  const [loading, setLoading] = useState(false);

  const loadMore = async () => {
    setLoading(true);
    try {
      const next = await client.query(productCommentsQuery(data.id, page + 1));
      setMore((current) => [...current, ...next.results]);
      setPage(next.page);
      setHasMore(next.has_more);
    } catch {
      toast.error(t('product.comments.error'));
    } finally {
      setLoading(false);
    }
  };

  const comments = [...data.comments.results, ...more];
  return (
    <section
      id={sectionId('comments')}
      aria-labelledby="product-comments-title"
      className={DIVIDED}
    >
      <header className="flex items-baseline justify-between gap-4">
        <h2 id="product-comments-title" className={TITLE}>
          {t('product.comments.title')}
        </h2>
        <span className="text-caption text-text-2">
          {t('product.commentsCount', { n: f.number(data.comments.count) })}
        </span>
      </header>
      <CommentForm id={data.id} />
      {comments.length === 0 ? (
        <p className="m-0 text-small text-text-2">{t('product.comments.none')}</p>
      ) : (
        <ol className="m-0 flex list-none flex-col p-0">
          {comments.map((comment) => (
            <CommentItem key={comment.id} comment={comment} />
          ))}
        </ol>
      )}
      {hasMore && (
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadMore()}
          className="min-h-12 self-center rounded-2xl border border-line-2 bg-surface px-5 text-small font-medium disabled:opacity-60"
        >
          {loading ? t('product.comments.loading') : t('product.comments.more')}
        </button>
      )}
    </section>
  );
}

function CommentItem({ comment }: { comment: ProductComment }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  return (
    <li className="flex flex-col gap-2 border-t border-hair py-5">
      <header className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 flex-none items-center justify-center rounded-full bg-tint text-small font-bold text-academy-wine"
        >
          {comment.name.trim().charAt(0)}
        </span>
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="text-small font-semibold">{comment.name}</span>
          {comment.chosen && (
            <span className="rounded-full px-2 text-[11.5px] font-semibold text-academy-bronze ring-1 ring-academy-rim">
              {t('product.comments.chosen')}
            </span>
          )}
        </span>
        <time dateTime={comment.date} className="text-caption text-text-2">
          {f.date(comment.date)}
        </time>
      </header>
      <p className="m-0 text-small whitespace-pre-line">{comment.body}</p>
      {comment.replies.map((reply) => (
        <div
          key={`${reply.date}-${reply.name}`}
          className="ms-12 flex flex-col gap-0.5 rounded-2xl bg-canvas px-4 py-3 ring-1 ring-hair"
        >
          <span className="text-caption font-bold text-primary-text">
            {reply.team
              ? t('product.comments.team')
              : t('product.comments.reply', { name: reply.name })}
          </span>
          <p className="m-0 text-small whitespace-pre-line">{reply.body}</p>
        </div>
      ))}
    </li>
  );
}

function CommentForm({ id }: { id: number }) {
  const { t } = useTranslation('services');
  const send = useCommentOnProduct(id);
  const [text, setText] = useState('');
  const [empty, setEmpty] = useState(false);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!text.trim()) {
      setEmpty(true);
      return;
    }
    send.mutate(text.trim(), {
      onSuccess: () => {
        setText('');
        toast.success(t('product.comments.sent'));
      },
      onError: (error) =>
        toast.error(
          error instanceof ApiError && error.status === 409
            ? t('product.comments.tooMany')
            : t('product.comments.error'),
        ),
    });
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-2.5">
      <TextAreaField
        label={t('product.comments.label')}
        hint={t('product.comments.hint')}
        placeholder={t('product.comments.placeholder')}
        rows={3}
        value={text}
        error={empty ? t('product.comments.empty') : undefined}
        onChange={(event) => {
          setText(event.target.value);
          setEmpty(false);
        }}
      />
      <button type="submit" disabled={send.isPending} className={`${INK} h-12 self-end text-small`}>
        <Icon name="send" size={16} className="text-luxe-gold-light" />
        {t('product.comments.send')}
      </button>
    </form>
  );
}

// endregion

// region Related and the phone's buy bar

function Related({ data }: { data: Product }) {
  const { t } = useTranslation('services');
  const kindOf = useKind();
  const productLink = useProductLink();
  return (
    <section
      aria-labelledby="product-related-title"
      className="flex flex-col gap-4 border-t border-hair pt-10 lg:pt-14"
    >
      <h2 id="product-related-title" className={TITLE}>
        {t('product.related')}
      </h2>
      <Rail label={t('product.related')}>
        {data.related.map((item) => (
          <ShelfCard
            key={item.id}
            cover={{
              image: safeHref(item.image) ?? null,
              badge: item.owned ? t('store.owned') : item.price === 0 ? t('store.free') : undefined,
            }}
            kind={kindOf(item)}
            title={item.title}
            meta={item.summary}
            price={<Price price={item.price} old={item.old_price} />}
            action={<ProductAction product={item} />}
            link={productLink(item.id)}
          />
        ))}
      </Rail>
    </section>
  );
}

/** Phones: the price and the action stay at hand above the bottom tabs. */
function BuyBar({ data }: { data: Product }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const discounted = data.old_price !== null && data.old_price > data.price;
  return (
    <div className="sticky bottom-[calc(var(--panel-bottom,0px)+0.75rem)] z-20 -mt-4 flex items-center gap-4 rounded-[22px] bg-surface p-3 ps-5 shadow-float lg:hidden">
      <span className="flex flex-col leading-[1.5]">
        {discounted && data.old_price !== null && (
          <del className="text-caption text-text-2 tabular-nums">{f.number(data.old_price)}</del>
        )}
        <span className="text-body font-bold whitespace-nowrap tabular-nums">
          {data.price === 0 ? (
            t('product.free')
          ) : (
            <>
              {f.number(data.price)}{' '}
              <span className="text-caption font-normal text-text-2">{t('product.toman')}</span>
            </>
          )}
        </span>
      </span>
      <MainAction data={data} className="h-[52px] flex-1 text-body" />
    </div>
  );
}

// endregion

/** «۶ ساعت و ۲۰ دقیقه». */
function useLength() {
  const { t } = useTranslation('services');
  const f = useFormat();
  return (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return t('product.length.minutes', { m: f.number(rest) });
    if (rest === 0) return t('product.length.hoursOnly', { h: f.number(hours) });
    return t('product.length.hours', { h: f.number(hours), m: f.number(rest) });
  };
}
