import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import selfPicture from '@/assets/home/stories/selfapply.webp';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { useFormat } from '@/lib/i18n/useFormat';
import { useSearchParams } from '@/lib/router/searchParams';
import { toast } from '@/lib/toast';
import { safeHref } from '@/lib/url';
import type { AcademyEvent, AcademyProduct } from '../api';
import { GpaCard } from '../components/GpaCard';
import { useNotify } from '../mutations';
import { SHELVES, shelfOf, type ShelfId } from './model';
import { CARD, Price, Rail, SECTION_TITLE, SectionHead, ShelfCard, SOFT_ACTION } from './parts';
import { useBuy, useSignUp, useStore } from './useStore';

const shelfLink = (id: ShelfId) => `/services?shelf=${id}`;
const WRITING_WORD = { sop: 'sop', cv: 'cv', recommendation: 'lor' } as const;
const LANGUAGE_ITEMS = ['toefl', 'ielts', 'tutor'] as const;
/** «How much help» as three rising bars (8, 14 and 20px). */
const PATH_BARS = ['h-2', 'h-3.5', 'h-5'] as const;

/**
 * «ویترین» (canvas «آکادمی v2»: AcademyStore on phones, AcademyV2Desktop wide). Wide: chips that
 * show one shelf (`?shelf=`), the self-apply hero with consultation and writing beside it, where to
 * start, the shelves as grids, events with free videos and the GPA, and language soon. Phones: the
 * night top with its stories is drawn by the page (StoreNight); under it «الان کجای مسیرید؟», the
 * shelves swiped sideways, events, the GPA tool and language soon.
 */
export function StoreTab({ wide }: { wide: boolean }) {
  const { t } = useTranslation('services');
  const [search, setSearch] = useSearchParams();
  const shelf = shelfOf(search.get('shelf'));
  const show = (...ids: ShelfId[]) => shelf === 'all' || ids.includes(shelf);

  const pick = (next: ShelfId) =>
    setSearch(
      (current) => {
        const params = new URLSearchParams(current);
        if (next === 'all') params.delete('shelf');
        else params.set('shelf', next);
        return params;
      },
      { replace: true, preventScrollReset: true },
    );

  const chips = (
    <FilterTabs
      label={t('store.shelves')}
      look="pills"
      value={shelf}
      onChange={pick}
      options={SHELVES.filter((id) => id !== 'consult' || ON_SERVER.bookingCalendar).map((id) => ({
        value: id,
        label: t(`store.shelf.${id}`),
        ...(id === 'language' && { badge: t('store.soon') }),
      }))}
    />
  );

  const body = (
    <>
      {wide && show('self') && <Bento />}
      {(wide ? show('self') : shelf === 'self') && <Paths />}
      {!wide && shelf === 'all' && <StageMatch />}
      {ON_SERVER.bookingCalendar && show('consult') && <ConsultShelf all={shelf === 'all'} />}
      {show('writing') && <WritingShelf all={shelf === 'all'} />}
      {show('courses') && <CoursesShelf wide={wide} all={shelf === 'all'} />}
      {show('events') && <EventsSection wide={wide} />}
      {show('language') && <LanguageBand />}
    </>
  );

  // Phones, all shelves: a sheet over the night top's bottom edge.
  if (!wide && shelf === 'all')
    return (
      <div className="relative -mx-4 -mt-[26px] flex flex-col gap-9 rounded-t-[26px] bg-canvas px-4 pt-[22px] pb-6">
        {body}
      </div>
    );
  return (
    <div className="flex flex-col gap-9 lg:gap-12">
      {chips}
      {body}
    </div>
  );
}

/** Wide: the self-apply hero large with its picture, consultation and writing beside it. */
function Bento() {
  const { t } = useTranslation('services');
  const f = useFormat();
  const store = useStore();
  return (
    <section aria-label={t('store.bento')} className="flex flex-wrap gap-5">
      <article className="flex min-h-[520px] flex-[2_1_560px] flex-wrap overflow-hidden rounded-[32px] text-on-primary shadow-[0_30px_50px_-36px_var(--academy-plum-top)] bg-academy-hero">
        <div className="flex flex-[1_1_320px] flex-col gap-3 px-10 py-11">
          <span className="self-start rounded-full bg-luxe-gold-light px-3 py-0.5 text-caption font-bold text-academy-plum">
            {t('store.self.badge')}
          </span>
          <span className="pt-2 text-sm font-semibold text-luxe-gold-light">
            {t('store.shelf.self')}
          </span>
          <h2 className="m-0 font-display text-[34px] leading-[1.6] font-bold">
            {t('store.self.title')}
          </h2>
          <p className="m-0 text-[15px] leading-[1.9] font-light text-on-primary/82">
            {t('store.self.text')}
          </p>
          <div className="mt-auto flex flex-wrap items-center gap-[18px] pt-5">
            <Link
              to="/contract"
              className="flex h-[50px] items-center rounded-full bg-white px-[34px] text-[15px] font-bold text-academy-wine"
            >
              {t('store.self.start')}
            </Link>
            <Link
              to="/contract"
              className="flex min-h-tap items-center text-sm font-semibold text-luxe-gold-light"
            >
              {t('store.self.how')}
            </Link>
          </div>
        </div>
        <img
          src={selfPicture}
          alt=""
          className="block min-h-[300px] w-full flex-[1_1_300px] bg-academy-plum object-cover"
        />
      </article>
      <div className="flex flex-[1_1_320px] flex-col gap-5">
        {ON_SERVER.bookingCalendar && (
          <article className="flex min-h-[250px] flex-1 flex-col gap-2 rounded-[28px] bg-academy-plum p-7 text-on-primary">
            <span className="text-[13px] font-bold text-luxe-gold-light">
              {t('store.consult.title')}
            </span>
            <h2 className="m-0 font-display text-[22px] leading-[1.6] font-bold">
              {t('store.consult.text')}
            </h2>
            {store.minutes.length > 0 && (
              <span className="text-[13px] leading-[1.8] text-on-primary/80">
                {t('store.consult.lengths', {
                  minutes: store.minutes.map((n) => f.number(n)).join(t('store.or')),
                })}
              </span>
            )}
            <Link
              to="/consultations/book"
              className="mt-auto flex min-h-tap items-center self-start rounded-full bg-white px-6 text-sm font-bold text-academy-wine"
            >
              {t('store.consult.book')}
            </Link>
          </article>
        )}
        <article className="flex min-h-[250px] flex-1 flex-col gap-2 rounded-[28px] bg-academy-sand p-7 text-text">
          <span className="text-[13px] font-bold text-academy-bronze">
            {t('store.writing.title')}
          </span>
          <h2 className="m-0 font-display text-[22px] leading-[1.6] font-bold">
            {t('store.writing.text')}
          </h2>
          <span className="text-[13px] leading-[1.8] text-text-2">{t('store.writing.tags')}</span>
          <Link
            to="/documents/sop"
            className="mt-auto flex min-h-tap items-center self-start rounded-full bg-academy-wine px-6 text-sm font-bold text-on-primary"
          >
            {t('store.writing.order')}
          </Link>
        </article>
      </div>
    </section>
  );
}

/** «از کجا شروع کنم؟»: all with us, yourself with a coach, or learn alone (bars: how much help). */
function Paths() {
  const { t } = useTranslation('services');
  const paths = [
    { id: 'contract', level: 3, to: '/contract' },
    { id: 'self', level: 2, to: '/contract' },
    { id: 'learn', level: 1, to: shelfLink('courses') },
  ] as const;
  return (
    <section aria-labelledby="store-paths" className="flex flex-col gap-4 pt-5">
      <SectionHead
        id="store-paths"
        title={t('store.paths.title')}
        subtitle={t('store.paths.subtitle')}
      />
      <ul className="m-0 flex list-none flex-wrap gap-4 p-0">
        {paths.map((path) => (
          <li key={path.id} className="flex flex-[1_1_280px]">
            <Link
              to={path.to}
              className={`${CARD} flex flex-1 flex-col gap-2.5 p-6 text-text hover:shadow-panel`}
            >
              <span aria-hidden="true" className="flex h-5 items-end gap-1">
                {PATH_BARS.map((height, step) => (
                  <span
                    key={height}
                    className={`w-[7px] rounded-[3px] ${height} ${
                      step < path.level ? 'bg-academy-wine' : 'bg-track'
                    }`}
                  />
                ))}
              </span>
              <span className="text-lg leading-[1.6] font-bold">
                {t(`store.paths.${path.id}.title`)}
              </span>
              <span className="text-sm leading-[1.8] text-text-2">
                {t(`store.paths.${path.id}.text`)}
              </span>
              <span className="mt-1 text-[13px] font-bold text-academy-wine">
                {t(`store.paths.${path.id}.cta`)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const STAGES = ['start', 'know', 'docs', 'admit'] as const;
type Stage = (typeof STAGES)[number];

interface Match {
  big: string;
  title: string;
  price: number | null;
  cta: string;
  to: string;
  alt: string;
  altTo: string;
}

/** Phones: «الان کجای مسیرید؟»: one tap on a stage, one offer with its price, and another way. */
function StageMatch() {
  const { t } = useTranslation('services');
  const f = useFormat();
  const store = useStore();
  const [stage, setStage] = useState<Stage>('start');
  const longest = [...store.consults].sort((a, b) => b.minutes - a.minutes)[0];
  const visa =
    store.consults.find((type) => /ویزا|visa/iu.test(type.title)) ??
    store.consults.find((type) => type.popular) ??
    longest;
  const sop = store.offers.find((offer) => offer.kind === 'sop');
  const firstFree = store.free[0];

  const offers: Record<Stage, Match> = {
    start: {
      big: longest
        ? t('store.match.minutes', { n: f.number(longest.minutes) })
        : t('store.match.consultWord'),
      title: longest?.title ?? t('store.consult.text'),
      price: longest?.price ?? null,
      cta: t('store.consult.book'),
      to: '/consultations/book',
      alt: firstFree
        ? t('store.match.altFree', { title: firstFree.title })
        : t('store.match.altCourses'),
      altTo: shelfLink('courses'),
    },
    know: {
      big: t('store.match.selfWord'),
      title: t('store.match.selfTitle'),
      price: null,
      cta: t('store.self.cta'),
      to: '/contract',
      alt: t('store.match.altContract'),
      altTo: '/contract',
    },
    docs: {
      big: t('store.writing.word'),
      title: t('store.writing.kind.sop'),
      price: sop?.price ?? null,
      cta: t('store.writing.order'),
      to: '/documents/sop',
      alt: store.bestseller
        ? t('store.match.altCourse', { title: store.bestseller.title })
        : t('store.match.altCourses'),
      altTo: shelfLink('courses'),
    },
    admit: {
      big: t('store.match.visaWord'),
      title: visa?.title ?? t('store.match.visaTitle'),
      price: visa?.price ?? null,
      cta: t('store.consult.book'),
      to: '/consultations/book',
      alt: store.event
        ? t('store.match.altEvent', { title: store.event.title })
        : t('store.match.altEvents'),
      altTo: shelfLink('events'),
    },
  };
  const match = offers[stage];

  return (
    <section aria-labelledby="store-match" className="flex flex-col gap-3">
      <header className="flex items-baseline justify-between gap-2">
        <h2 id="store-match" className={SECTION_TITLE}>
          {t('store.match.title')}
        </h2>
        <span className="text-caption text-text-2">{t('store.match.subtitle')}</span>
      </header>
      <div
        role="group"
        aria-label={t('store.match.stages')}
        className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 [&::-webkit-scrollbar]:hidden"
      >
        {STAGES.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={stage === id}
            onClick={() => setStage(id)}
            className={`h-11 flex-none rounded-full px-4 text-[13px] font-semibold whitespace-nowrap ${
              stage === id
                ? 'bg-text text-surface'
                : 'bg-surface text-text shadow-[inset_0_0_0_0.8px_var(--line-2)]'
            }`}
          >
            {t(`store.match.stage.${id}`)}
          </button>
        ))}
      </div>
      <article
        aria-label={t('store.match.for')}
        className="flex flex-col gap-3 rounded-[22px] bg-surface p-4 shadow-[0_1px_2px_rgb(36_22_31/0.06),0_18px_36px_-28px_rgb(110_16_80/0.45)]"
      >
        <div className="flex items-center gap-3.5">
          <span
            aria-hidden="true"
            dir="auto"
            className="flex size-16 flex-none items-center justify-center rounded-[18px] bg-academy-plum font-display text-lg font-bold text-luxe-gold-light"
          >
            {match.big}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-caption font-bold text-primary-text">{t('store.match.for')}</span>
            <span className="text-[15px] leading-[1.6] font-bold">{match.title}</span>
            <span className="text-caption leading-[1.7] text-text-2">
              {t(`store.match.why.${stage}`)}
            </span>
          </span>
        </div>
        <div className="flex items-center gap-3">
          {match.price !== null && (
            <span className="min-w-[84px]">
              <Price price={match.price} className="text-[15px] font-extrabold" />
            </span>
          )}
          <Link
            to={match.to}
            className="flex h-12 flex-1 items-center justify-center rounded-full bg-primary text-sm font-bold text-on-primary"
          >
            {match.cta}
          </Link>
        </div>
        <Link
          to={match.altTo}
          className="-mt-1 -mb-2 flex h-11 items-center justify-center border-t-[0.8px] border-hair text-[13px] font-semibold text-academy-bronze"
        >
          {match.alt}
        </Link>
      </article>
    </section>
  );
}

/** The consultations one can book: their length large on plum, the price, «رزرو وقت». */
function ConsultShelf({ all }: { all: boolean }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const { consults } = useStore();
  if (consults.length === 0) return null;
  return (
    <section aria-labelledby="store-consult" className="flex flex-col gap-3 lg:gap-4">
      <SectionHead
        id="store-consult"
        title={t('store.consult.title')}
        {...(all && { all: shelfLink('consult') })}
      />
      <Rail label={t('store.consult.title')}>
        {consults.map((type) => (
          <ShelfCard
            key={type.id}
            cover={{
              big: f.number(type.minutes),
              sub: t('store.consult.minuteWord'),
              tone: 'plum',
            }}
            kind={t('store.consult.title')}
            title={type.title}
            meta={type.description ?? t(`store.consult.mode.${type.mode}`)}
            price={<Price price={type.price} old={type.full_price} />}
            action={
              <Link
                to="/consultations/book"
                aria-label={t('store.consult.bookNamed', { title: type.title })}
                className={SOFT_ACTION}
              >
                {t('store.consult.book')}
              </Link>
            }
          />
        ))}
      </Rail>
    </section>
  );
}

/** SOP, CV and recommendation: the word large on sand, the price, the order where one exists. */
function WritingShelf({ all }: { all: boolean }) {
  const { t } = useTranslation('services');
  const { offers } = useStore();
  if (offers.length === 0) return null;
  return (
    <section aria-labelledby="store-writing" className="flex flex-col gap-3 lg:gap-4">
      <SectionHead
        id="store-writing"
        title={t('store.writing.title')}
        {...(all && { all: shelfLink('writing') })}
      />
      <Rail label={t('store.writing.title')}>
        {offers.map((offer) => {
          const name = t(`store.writing.kind.${offer.kind}`);
          return (
            <ShelfCard
              key={offer.kind}
              cover={{
                big: t(`store.writing.big.${WRITING_WORD[offer.kind]}`),
                sub: t(`store.writing.sub.${offer.kind}`),
                tone: 'sand',
              }}
              kind={t('store.writing.title')}
              title={name}
              meta={
                offer.order
                  ? t(`store.writing.step.${offer.order.paid ? offer.order.step : 'unpaid'}`)
                  : t(`store.writing.about.${offer.kind}`)
              }
              price={<Price price={offer.price} old={offer.old_price} />}
              action={
                <Link
                  to={`/documents/${offer.kind}`}
                  aria-label={
                    offer.order
                      ? t('store.writing.openNamed', { title: name })
                      : t('store.writing.orderNamed', { title: name })
                  }
                  className={SOFT_ACTION}
                >
                  {offer.order ? t('store.open') : t('store.writing.order')}
                </Link>
              }
            />
          );
        })}
      </Rail>
    </section>
  );
}

/** A course's or film's action: watch it when owned (or free), else see it on the site. */
function ProductAction({ product }: { product: AcademyProduct }) {
  const { t } = useTranslation('services');
  const { buy, pending } = useBuy();
  if (product.owned)
    return (
      <Link
        to={`/services/packages/${String(product.id)}`}
        aria-label={t('store.watchNamed', { title: product.title })}
        className={SOFT_ACTION}
      >
        {t('store.watch')}
      </Link>
    );
  if (product.price === 0)
    return (
      <button
        type="button"
        onClick={() => buy(product)}
        disabled={pending === product.id}
        aria-label={t('store.watchNamed', { title: product.title })}
        className={`${SOFT_ACTION} disabled:opacity-60`}
      >
        {t('store.watch')}
      </button>
    );
  return (
    <a
      href={safeHref(product.url)}
      target="_blank"
      rel="noopener"
      aria-label={t('store.viewNamed', { title: product.title })}
      className={SOFT_ACTION}
    >
      {t('store.view')}
    </a>
  );
}

/** «ویدیو», «دوره · ۴ جلسه» or «دوره». */
function useKind() {
  const { t } = useTranslation('services');
  const f = useFormat();
  return (product: AcademyProduct) =>
    product.kind === 'video'
      ? t('store.kind.video')
      : product.lessons > 1
        ? t('store.kind.lessons', { n: f.number(product.lessons) })
        : t('store.kind.course');
}

/** Courses (and on phones the free videos too), each with its cover. */
function CoursesShelf({ wide, all }: { wide: boolean; all: boolean }) {
  const { t } = useTranslation('services');
  const kindOf = useKind();
  const store = useStore();
  const products = wide ? store.paid : [...store.paid, ...store.free];
  if (products.length === 0) return null;
  const title = wide ? t('store.courses.title') : t('store.courses.titleAll');
  return (
    <section aria-labelledby="store-courses" className="flex flex-col gap-3 lg:gap-4">
      <SectionHead id="store-courses" title={title} {...(all && { all: shelfLink('courses') })} />
      <Rail label={title}>
        {products.map((product) => (
          <ShelfCard
            key={product.id}
            cover={{
              image: safeHref(product.image) ?? null,
              badge: product.owned
                ? t('store.owned')
                : product.price === 0
                  ? t('store.free')
                  : product.bestseller
                    ? t('store.bestseller')
                    : undefined,
            }}
            kind={kindOf(product)}
            title={product.title}
            meta={product.summary}
            price={<Price price={product.price} old={product.old_price} />}
            action={<ProductAction product={product} />}
          />
        ))}
      </Rail>
    </section>
  );
}

/** Coming events; wide, the free videos and the GPA beside them; phones, the GPA under its own title. */
function EventsSection({ wide }: { wide: boolean }) {
  const { t } = useTranslation('services');
  const store = useStore();
  const [gpa, setGpa] = useState(false);
  const events = store.academy.events;
  const tool = ON_SERVER.gpaSave && (
    <GpaTile
      result={store.services.gpa.result}
      onOpen={() => setGpa((open) => !open)}
      open={gpa}
      wide={wide}
    />
  );
  const calculator = gpa && <GpaCard data={store.services} />;

  if (!wide)
    return (
      <>
        {events.length > 0 && (
          <section aria-labelledby="store-events" className="flex flex-col gap-3">
            <h2 id="store-events" className={SECTION_TITLE}>
              {t('store.events.titleShort')}
            </h2>
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </section>
        )}
        {tool && (
          <section aria-labelledby="store-tools" className="flex flex-col gap-3">
            <h2 id="store-tools" className={SECTION_TITLE}>
              {t('store.gpa.kicker')}
            </h2>
            {tool}
            {calculator}
          </section>
        )}
      </>
    );

  return (
    <section aria-labelledby="store-events" className="flex flex-col gap-4 pt-5">
      <h2 id="store-events" className={SECTION_TITLE}>
        {t('store.events.title')}
      </h2>
      <div className="flex flex-wrap gap-5">
        {events.map((event) => (
          <EventCard key={event.id} event={event} />
        ))}
        {store.free.map((product) => (
          <FreeCard key={product.id} product={product} />
        ))}
        {tool}
      </div>
      {calculator}
    </section>
  );
}

function EventCard({ event }: { event: AcademyEvent }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const { signUp, pending } = useSignUp();
  const { day, month } = f.dayMonth(event.starts_at);
  return (
    <article
      aria-label={event.title}
      className={`${CARD} flex flex-[2_1_400px] flex-col gap-3.5 p-4 lg:gap-[18px] lg:p-7`}
    >
      <div className="flex items-start gap-3.5 lg:gap-5">
        <span
          aria-hidden="true"
          className="flex w-14 flex-none flex-col items-center rounded-[14px] bg-academy-cream py-2 leading-[1.2] lg:w-[76px] lg:rounded-2xl lg:py-3"
        >
          <span className="font-display text-2xl font-bold text-academy-wine lg:text-[32px]">
            {day}
          </span>
          <span className="text-caption text-text-2 lg:text-[13px]">{month}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 lg:gap-1">
          <span className="flex items-center gap-1.5 text-caption font-semibold text-danger lg:text-[13px]">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-academy-live" />
            {[
              event.online ? t('store.events.online') : event.location,
              event.seats_left !== null &&
                t('store.events.seats', { n: f.number(event.seats_left) }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <span className="text-[15px] leading-[1.6] font-bold lg:font-display lg:text-[22px]">
            {event.title}
          </span>
          <span className="text-caption leading-[1.7] text-text-2 lg:text-sm">
            {t('store.events.when', {
              day: f.weekdayName(event.starts_at),
              time: f.time(event.starts_at),
              place: event.online ? t('store.events.place') : (event.location ?? ''),
            })}
          </span>
        </span>
      </div>
      <div className="mt-auto flex items-center justify-between gap-3 border-t-[0.8px] border-hair pt-3 lg:pt-4">
        <Price price={event.price} old={event.old_price} className="text-sm lg:text-lg" />
        {event.registered ? (
          <Link
            to={`/services/events/${String(event.id)}`}
            className={`${SOFT_ACTION} lg:h-12 lg:px-8`}
          >
            {t('store.events.registered')}
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => signUp(event)}
            disabled={pending === event.id}
            className="flex min-h-tap items-center rounded-full bg-primary px-[26px] text-sm font-bold text-on-primary disabled:opacity-60 lg:h-12 lg:px-8 lg:text-[15px]"
          >
            {pending === event.id ? t('webinar.registering') : t('store.events.register')}
          </button>
        )}
      </div>
    </article>
  );
}

/** Wide: a free video beside the events, its cover marked «رایگان». */
function FreeCard({ product }: { product: AcademyProduct }) {
  const { t } = useTranslation('services');
  const kindOf = useKind();
  return (
    <article
      aria-label={product.title}
      className={`${CARD} flex flex-[1_1_240px] flex-col gap-2.5 p-2.5 pb-4`}
    >
      <span className="relative block">
        {product.image ? (
          <img
            src={safeHref(product.image)}
            alt=""
            loading="lazy"
            className="block h-[150px] w-full rounded-2xl bg-track object-cover"
          />
        ) : (
          <span aria-hidden="true" className="block h-[150px] rounded-2xl bg-academy-plum" />
        )}
        <span className="absolute start-2.5 top-2.5 rounded-full bg-surface px-2.5 text-caption font-bold text-academy-wine">
          {t('store.free')}
        </span>
      </span>
      <span className="px-1.5 text-caption font-semibold text-academy-bronze">
        {kindOf(product)}
      </span>
      <span className="px-1.5 text-base leading-[1.6] font-bold">{product.title}</span>
      <span className="mt-auto px-1.5">
        <ProductAction product={product} />
      </span>
    </article>
  );
}

/** The GPA tool: the last result large; it opens the calculator under it. */
function GpaTile({
  result,
  onOpen,
  open,
  wide,
}: {
  result: number | null;
  onOpen: () => void;
  open: boolean;
  wide: boolean;
}) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const score = (
    <>
      <span className="font-display text-[17px] font-bold text-academy-wine lg:text-[40px]">
        {result === null ? t('store.gpa.word') : f.number(result)}
      </span>
      <span className="text-[11px] text-academy-bronze lg:text-[13px]">
        {result !== null && wide ? t('store.gpa.last') : t('store.gpa.outOf')}
      </span>
    </>
  );
  if (!wide)
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-expanded={open}
        className={`${CARD} flex items-center gap-3.5 p-4 text-start text-text`}
      >
        <span className="flex size-16 flex-none flex-col items-center justify-center rounded-2xl bg-academy-cream leading-[1.25]">
          {score}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[15px] leading-[1.6] font-bold">{t('gpa.title')}</span>
          <span className="text-caption leading-[1.7] text-text-2">{t('store.gpa.keep')}</span>
        </span>
        <span className="text-[13px] font-bold whitespace-nowrap text-academy-wine">
          {t('store.gpa.open')}
        </span>
      </button>
    );
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-expanded={open}
      className={`${CARD} flex flex-[1_1_240px] flex-col gap-2.5 p-2.5 pb-4 text-start text-text`}
    >
      <span className="flex h-[150px] w-full flex-col items-center justify-center rounded-2xl bg-academy-cream leading-[1.3]">
        {score}
      </span>
      <span className="px-1.5 text-caption font-semibold text-academy-bronze">
        {t('store.gpa.kicker')}
      </span>
      <span className="px-1.5 text-base leading-[1.6] font-bold">{t('gpa.title')}</span>
      <span className="mt-auto px-1.5 text-sm font-bold text-academy-wine">
        {t('store.gpa.open')}
      </span>
    </button>
  );
}

/** Language and tests: soon; «خبرم کن» asks to hear when it opens (and can be taken back). */
function LanguageBand() {
  const { t } = useTranslation('services');
  const { academy } = useStore();
  const notify = useNotify('language');
  const on = academy.notify.includes('language');
  const toggle = () =>
    notify.mutate(!on, {
      onError: () => toast.error(t('store.language.error')),
    });
  return (
    <section
      id="store-language"
      aria-labelledby="store-language-title"
      className="flex flex-col gap-2.5 rounded-3xl bg-academy-paper px-5 pt-[22px] pb-5 shadow-[inset_0_0_0_0.8px_var(--academy-rim)] lg:flex-row lg:flex-wrap lg:items-center lg:gap-6 lg:rounded-[28px] lg:px-9 lg:py-8"
    >
      <div className="flex flex-col gap-2.5 lg:flex-[1_1_420px] lg:gap-2">
        <span className="self-start rounded-full bg-academy-sand px-2.5 py-0.5 text-caption font-bold text-academy-bronze">
          {t('store.soon')}
        </span>
        <h2
          id="store-language-title"
          className="m-0 font-display text-xl leading-[1.6] font-bold lg:text-[26px]"
        >
          {t('store.language.title')}
        </h2>
        <p className="m-0 text-[13px] leading-[1.9] text-text-2 lg:text-[15px]">
          {t('store.language.text')}
        </p>
        <span className="flex flex-wrap gap-1.5 pt-1 pb-1.5 lg:pb-0">
          {LANGUAGE_ITEMS.map((item) => (
            <span
              key={item}
              className="rounded-full bg-track px-3 py-[5px] text-caption font-semibold text-text-2 lg:px-3.5 lg:text-[13px]"
            >
              {t(`store.language.item.${item}`)}
            </span>
          ))}
        </span>
      </div>
      {ON_SERVER.academyStore && (
        <button
          type="button"
          aria-pressed={on}
          onClick={toggle}
          disabled={notify.isPending}
          className={`flex h-12 items-center justify-center gap-2 rounded-full text-sm font-bold lg:h-[50px] lg:px-8 lg:text-[15px] ${
            on
              ? 'bg-good-tint text-good'
              : 'text-academy-wine shadow-[inset_0_0_0_0.8px_var(--academy-wine)]'
          }`}
        >
          <Icon name={on ? 'check' : 'bell'} size={18} />
          {on ? t('store.language.done') : t('store.language.notify')}
        </button>
      )}
    </section>
  );
}
