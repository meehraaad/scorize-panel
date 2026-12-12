import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from '@/components/ui/Icon';
import { sessionHref } from '@/lib/applicant/consultations';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { saveCalendarFile } from '@/lib/calendarFile';
import { useFormat } from '@/lib/i18n/useFormat';
import { safeHref } from '@/lib/url';
import type { Package } from '../api';
import { Bookings } from './Bookings';
import { mineCount, mineOf } from './model';
import { CARD, SECTION_TITLE, SOFT_ACTION } from './parts';
import { useStore } from './useStore';

/** The writing order's steps as the design draws them: placed, form, writing, the final text. */
const WRITING_STEPS = ['placed', 'form', 'writing', 'ready'] as const;
const STEP_AT = { form: 1, writing: 2, ready: 4 } as const;
/** A dot before, at or after the current step. */
const STEP_STATE = ['done', 'current', 'next'] as const;
/** How far the line between the dots is drawn, by the current step. */
const STEP_LINE = ['w-0', 'w-[25%]', 'w-[50%]', 'w-[76%]', 'w-[76%]'] as const;
/** A consultation's length when the list doesn't say (the calendar file's end). */
const SESSION_MINUTES = 60;

/**
 * «خریدهای من» (canvas «آکادمی v2»: AcademyMine on phones, AcademyV2Desktop wide): the next
 * session on plum, what is under way (courses, writing orders with their steps, coming events),
 * what is finished, the wallet, a next step, and a bar to go on with the last course. Nothing
 * bought: a card to the store and two ways to start.
 */
export function MineTab({ wide }: { wide: boolean }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const store = useStore();
  const mine = mineOf(store.services, store.offers);
  const pictureOf = (item: Package) => {
    const image = store.academy.products.find((product) => product.id === item.id)?.image;
    return safeHref(image) ?? null;
  };

  if (mineCount(mine) === 0) return <Empty />;

  const next = mine.next;
  const going = mine.packages.length + mine.writing.length + mine.upcoming.length;
  const last = mine.packages[0];
  const unordered = store.offers.find((offer) => !offer.order);

  const hero = next && (
    <section aria-labelledby="mine-next-title" className="flex flex-col gap-2.5 lg:gap-4">
      <h2 id="mine-next-title" className={`${SECTION_TITLE} lg:text-[22px]`}>
        {t('mine.next.kicker')}
      </h2>
      <article
        aria-label={next.title}
        className="flex flex-col gap-1.5 rounded-3xl p-5 text-on-primary shadow-[0_24px_40px_-28px_var(--academy-plum-top)] bg-academy-hero lg:flex-row lg:flex-wrap lg:items-center lg:gap-6 lg:rounded-[28px] lg:p-8"
      >
        <div className="flex flex-col gap-1.5 lg:flex-[1_1_320px]">
          <span className="text-caption font-bold text-luxe-gold-light lg:text-[13px]">
            {t('mine.next.kind')}
          </span>
          <span className="font-display text-[19px] leading-[1.6] font-bold lg:text-[26px]">
            {next.title}
          </span>
          <span className="text-[13px] leading-[1.8] text-on-primary/82 lg:text-[15px]">
            {t('mine.next.when', {
              day: f.weekdayName(next.starts_at),
              date: f.dateShort(next.starts_at),
              time: f.time(next.starts_at),
            })}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 pt-3 lg:flex lg:gap-2.5 lg:pt-0">
          <Link
            to={sessionHref(next.id)}
            className="flex min-h-tap items-center justify-center rounded-full bg-white px-7 text-sm font-bold text-academy-wine lg:h-12 lg:text-[15px]"
          >
            {t('mine.next.open')}
          </Link>
          <button
            type="button"
            onClick={() =>
              saveCalendarFile({
                title: next.title,
                start: next.starts_at,
                minutes: SESSION_MINUTES,
              })
            }
            className="flex min-h-tap items-center justify-center rounded-full px-[22px] text-[13px] font-semibold text-on-primary shadow-[inset_0_0_0_0.8px_rgb(255_255_255/0.5)] lg:h-12 lg:text-sm"
          >
            {t('mine.next.calendar')}
          </button>
        </div>
      </article>
    </section>
  );

  const goingSection = going > 0 && (
    <section aria-labelledby="mine-going" className="flex flex-col gap-2.5 pt-3.5 lg:gap-4 lg:pt-4">
      <h2 id="mine-going" className={`${SECTION_TITLE} lg:text-[22px]`}>
        {t('mine.going')}
      </h2>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(300px,1fr))] lg:gap-4">
        {mine.packages.map((item) => (
          <li key={`p${String(item.id)}`} className="flex">
            <Link
              to={`/services/packages/${String(item.id)}`}
              aria-label={t('mine.continueNamed', { title: item.name })}
              className={`${CARD} flex flex-1 items-center gap-3 p-3 text-text lg:flex-col lg:items-stretch lg:pb-[22px]`}
            >
              <Thumb
                picture={pictureOf(item)}
                word={item.tag}
                className="size-[76px] lg:h-[120px] lg:w-full"
              />
              <span className="flex min-w-0 flex-1 flex-col gap-1 lg:px-2.5">
                <span className="text-caption font-semibold text-academy-bronze lg:hidden">
                  {item.tag}
                </span>
                <span className="text-sm leading-[1.6] font-bold lg:text-[17px]">{item.name}</span>
                {item.meta && (
                  <span className="text-caption text-text-2 lg:text-[13px]">{item.meta}</span>
                )}
                <span className="text-sm font-bold text-academy-wine max-lg:hidden">
                  {t('mine.continue')}
                </span>
              </span>
            </Link>
          </li>
        ))}
        {mine.writing.map((offer) => {
          const at = offer.order ? STEP_AT[offer.order.step] : 0;
          const name = t(`store.writing.kind.${offer.kind}`);
          return (
            <li
              key={offer.kind}
              className={`${CARD} flex flex-col gap-3.5 p-4 lg:gap-4 lg:p-[22px]`}
            >
              <span className="flex flex-col gap-0.5">
                <span className="text-caption font-semibold text-academy-bronze lg:text-[13px]">
                  {t('store.writing.title')}
                </span>
                <span className="text-[15px] leading-[1.6] font-bold lg:text-[17px]">{name}</span>
              </span>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="absolute inset-x-[12%] top-[5px] border-t-[1.5px] border-track"
                />
                <span
                  aria-hidden="true"
                  className={`absolute start-[12%] top-[5px] border-t-[1.5px] border-academy-wine ${STEP_LINE[at]}`}
                />
                <ol
                  aria-label={t('mine.writingSteps', { kind: name })}
                  className="relative m-0 grid list-none grid-cols-4 p-0 text-center"
                >
                  {WRITING_STEPS.map((step, position) => {
                    const state = STEP_STATE[Math.sign(position - at) + 1];
                    return (
                      <li
                        key={step}
                        aria-current={state === 'current' ? 'step' : undefined}
                        className="flex flex-col items-center gap-2"
                      >
                        <span
                          className={`size-3 rounded-full ${
                            state === 'done'
                              ? 'bg-academy-wine'
                              : state === 'current'
                                ? 'bg-[var(--luxe-gold)] shadow-[0_0_0_5px_var(--luxe-glow-soft)]'
                                : 'bg-surface shadow-[inset_0_0_0_1.5px_var(--line-3)]'
                          }`}
                        />
                        <span
                          className={`text-caption leading-[1.5] ${
                            state === 'current' ? 'font-bold text-academy-wine' : 'text-text-2'
                          }`}
                        >
                          {t(`mine.step.${step}`)}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>
              <Link
                to={`/documents/${offer.kind}`}
                aria-label={t('store.writing.openNamed', { title: name })}
                className={`${SOFT_ACTION} mt-auto`}
              >
                {t('mine.writingOpen')}
              </Link>
            </li>
          );
        })}
        {mine.upcoming.map((event) => {
          const { day, month } = f.dayMonth(event.starts_at);
          return (
            <li key={`e${String(event.id)}`} className="flex">
              <Link
                to={`/services/events/${String(event.id)}`}
                className={`${CARD} flex flex-1 items-center gap-3 p-3 text-text lg:p-[22px]`}
              >
                <span
                  aria-hidden="true"
                  className="flex w-14 flex-none flex-col items-center rounded-[14px] bg-academy-cream py-2 leading-[1.2]"
                >
                  <span className="font-display text-2xl font-bold text-academy-wine">{day}</span>
                  <span className="text-caption text-text-2">{month}</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-caption font-semibold text-academy-bronze">
                    {t('mine.event')}
                  </span>
                  <span className="text-sm leading-[1.6] font-bold lg:text-base">
                    {event.title}
                  </span>
                  <span className="text-caption text-text-2">
                    {t('mine.eventWhen', { time: f.time(event.starts_at) })}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );

  const done = mine.written.length + mine.held.length > 0 && (
    <div className={`${CARD} px-4 lg:px-[18px] lg:py-1`}>
      {mine.written.map((offer) => (
        <DoneRow
          key={offer.kind}
          thumb={
            <span
              aria-hidden="true"
              className="flex size-11 flex-none items-center justify-center rounded-xl bg-academy-sand text-caption font-bold text-academy-wine"
            >
              {t(`store.writing.big.${offer.kind === 'recommendation' ? 'lor' : offer.kind}`)}
            </span>
          }
          title={t(`store.writing.kind.${offer.kind}`)}
          line={t('mine.writtenLine')}
          action={
            <Link
              to={`/documents/${offer.kind}`}
              className="flex min-h-tap items-center text-[13px] font-semibold text-academy-bronze"
            >
              {t('store.open')}
            </Link>
          }
        />
      ))}
      {mine.held.map((event) => (
        <DoneRow
          key={event.id}
          thumb={
            <span
              aria-hidden="true"
              className="flex size-11 flex-none items-center justify-center rounded-xl bg-academy-plum font-display text-sm font-bold text-luxe-gold-light"
            >
              {f.dayMonth(event.starts_at).day}
            </span>
          }
          title={
            <Link to={`/services/events/${String(event.id)}`} className="text-text hover:underline">
              {event.title}
            </Link>
          }
          line={
            event.video_url
              ? t('mine.heldVideo', { date: f.dateShort(event.starts_at) })
              : t('mine.heldSoon', { date: f.dateShort(event.starts_at) })
          }
          action={
            event.video_url && (
              <a
                href={safeHref(event.video_url)}
                target="_blank"
                rel="noopener"
                className="flex min-h-tap items-center text-[13px] font-semibold text-academy-bronze"
              >
                {t('store.watch')}
              </a>
            )
          }
        />
      ))}
    </div>
  );

  const wallet = (
    <section
      aria-labelledby="mine-wallet"
      className={`${CARD} flex flex-col gap-0.5 px-4 pt-3.5 pb-0.5 lg:gap-1 lg:px-[18px] lg:pt-[18px] lg:pb-1`}
    >
      <span className="flex items-baseline justify-between gap-2 lg:flex-col lg:items-start lg:gap-1">
        <h2 id="mine-wallet" className="m-0 text-caption font-normal text-text-2">
          {t('credit')}
        </h2>
        <span className="text-[17px] font-bold tabular-nums lg:text-[22px] lg:leading-[1.5]">
          {f.number(store.services.credit)}{' '}
          <span className="text-caption font-normal text-text-2 lg:text-[13px]">
            {t('store.toman')}
          </span>
        </span>
      </span>
      <span className="text-caption leading-[1.7] text-text-2 max-lg:hidden">
        {t('mine.walletNote')}
      </span>
      <Link
        to="/payments"
        className="mt-1.5 flex h-12 items-center justify-between border-t-[0.8px] border-hair text-sm font-semibold text-text lg:mt-2 lg:h-[52px]"
      >
        {t('mine.receipts')}
        <span aria-hidden="true" className="text-text-3">
          {t('store.more')}
        </span>
      </Link>
    </section>
  );

  const consultNext = ON_SERVER.bookingCalendar;
  const suggest = wide && (
    <section
      aria-labelledby="mine-suggest"
      className="flex flex-col gap-2 rounded-[22px] bg-academy-sand p-[22px]"
    >
      <span className="text-caption font-bold text-academy-bronze">{t('mine.suggest.kicker')}</span>
      <h2 id="mine-suggest" className="m-0 text-[17px] leading-[1.6] font-bold">
        {unordered
          ? t(`store.writing.kind.${unordered.kind}`)
          : consultNext
            ? t('store.consult.text')
            : t('store.courses.title')}
      </h2>
      <p className="m-0 text-[13px] leading-[1.8] text-text-2">
        {unordered
          ? t(`store.writing.about.${unordered.kind}`)
          : consultNext
            ? t('mine.suggest.consult')
            : t('mine.suggest.courses')}
      </p>
      <Link
        to={
          unordered
            ? `/documents/${unordered.kind}`
            : consultNext
              ? '/consultations/book'
              : '/services?shelf=courses'
        }
        className="mt-1 flex min-h-tap items-center self-start rounded-full bg-academy-wine px-[22px] text-sm font-bold text-on-primary"
      >
        {unordered
          ? t('store.writing.order')
          : consultNext
            ? t('store.consult.book')
            : t('mine.suggest.action')}
      </Link>
    </section>
  );

  return (
    <>
      <div className="flex flex-col gap-3.5 pb-24 lg:flex-row lg:flex-wrap lg:items-start lg:gap-7 lg:pb-28">
        <div className="flex min-w-0 flex-col gap-3.5 lg:flex-[999_1_560px] lg:gap-4">
          {hero}
          {mine.bookings > 0 && <Bookings />}
          {goingSection}
        </div>
        <aside aria-label={t('mine.aside')} className="flex flex-col gap-4 lg:flex-[1_1_320px]">
          <section
            aria-labelledby="mine-done"
            className="flex flex-col gap-2.5 pt-3.5 lg:gap-4 lg:pt-0"
          >
            <h2 id="mine-done" className={`${SECTION_TITLE} lg:text-[22px]`}>
              {t('mine.done')}
            </h2>
            {done}
            {wallet}
          </section>
          {suggest}
        </aside>
      </div>
      {last && (
        <Link
          to={`/services/packages/${String(last.id)}`}
          className="fixed inset-x-3 bottom-[calc(var(--panel-bottom)-6px)] z-20 flex h-[60px] items-center gap-2.5 rounded-[20px] bg-academy-plum/92 px-2 text-on-primary shadow-[0_12px_28px_-14px_var(--academy-plum-top)] backdrop-blur-[18px] lg:inset-x-[calc(50%-240px)] lg:bottom-7 lg:h-16 lg:gap-3 lg:rounded-[22px] lg:px-2.5"
        >
          <Thumb picture={pictureOf(last)} word={last.tag} className="size-11" />
          <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
            <span className="truncate text-[13px] font-bold lg:text-sm">
              {t('mine.continueNamed', { title: last.name })}
            </span>
            {last.meta && (
              <span className="truncate text-caption text-on-primary/70">{last.meta}</span>
            )}
          </span>
          <span
            aria-hidden="true"
            className="flex size-11 flex-none items-center justify-center rounded-full bg-white text-academy-wine"
          >
            <Icon name="play" size={16} filled />
          </span>
        </Link>
      )}
    </>
  );
}

/** A course's cover, or its tag on plum when it has none. */
function Thumb({
  picture,
  word,
  className,
}: {
  picture: string | null;
  word: string;
  className: string;
}) {
  return picture ? (
    <img
      src={picture}
      alt=""
      className={`block flex-none rounded-[14px] bg-academy-plum object-cover ${className}`}
    />
  ) : (
    <span
      aria-hidden="true"
      dir="ltr"
      className={`flex flex-none items-center justify-center rounded-[14px] bg-academy-plum font-display text-sm font-bold text-luxe-gold-light ${className}`}
    >
      {word}
    </span>
  );
}

function DoneRow({
  thumb,
  title,
  line,
  action,
}: {
  thumb: ReactNode;
  title: ReactNode;
  line: string;
  action: ReactNode;
}) {
  return (
    <div className="flex min-h-[68px] items-center gap-3 border-t-[0.8px] border-hair first:border-t-0 lg:min-h-[72px]">
      {thumb}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm leading-[1.6] font-semibold">{title}</span>
        <span className="text-caption text-text-2">{line}</span>
      </span>
      {action}
    </div>
  );
}

/** Nothing bought yet: the way to the store, and two ways to start (a free video, a consultation). */
function Empty() {
  const { t } = useTranslation('services');
  const f = useFormat();
  const store = useStore();
  const free = store.free[0];
  const consult = [...store.consults].sort((a, b) => a.price - b.price)[0];
  const showConsult = consult && ON_SERVER.bookingCalendar;
  return (
    <div className="flex flex-col gap-3.5 pt-7 lg:mx-auto lg:w-full lg:max-w-xl">
      <section
        aria-labelledby="mine-empty"
        className="flex flex-col items-center gap-2.5 rounded-3xl bg-surface px-6 py-8 text-center"
      >
        <span
          aria-hidden="true"
          className="flex size-[72px] items-center justify-center rounded-full bg-academy-cream text-academy-wine"
        >
          <Icon name="graduation" size={30} />
        </span>
        <h2 id="mine-empty" className="m-0 font-display text-[19px] leading-[1.6] font-bold">
          {t('mine.empty.title')}
        </h2>
        <p className="m-0 text-[13px] leading-[1.9] text-text-2">{t('mine.empty.text')}</p>
        <Link
          to="/services"
          className="mt-2 flex h-12 items-center rounded-full bg-primary px-8 text-sm font-bold text-on-primary"
        >
          {t('mine.empty.action')}
        </Link>
      </section>
      {(free || showConsult) && (
        <>
          <h3 className="m-0 mt-3 text-[15px] leading-[1.6] font-bold">{t('mine.empty.start')}</h3>
          {free && (
            <Link
              to="/services?shelf=courses"
              className="flex items-center gap-3 rounded-[18px] bg-surface p-3 text-text"
            >
              <Thumb
                picture={safeHref(free.image) ?? null}
                word={t('store.free')}
                className="size-14"
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm leading-[1.6] font-semibold">{free.title}</span>
                <span className="text-caption text-text-2">{t('mine.empty.freeLine')}</span>
              </span>
              <span className="text-[13px] font-bold text-academy-wine">{t('store.watch')}</span>
            </Link>
          )}
          {showConsult && (
            <Link
              to="/consultations/book"
              className="flex items-center gap-3 rounded-[18px] bg-surface p-3 text-text"
            >
              <span
                aria-hidden="true"
                className="flex size-14 flex-none items-center justify-center rounded-xl bg-academy-plum font-display text-lg font-bold text-luxe-gold-light"
              >
                {f.number(consult.minutes)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm leading-[1.6] font-semibold">{consult.title}</span>
                <span className="text-caption text-text-2">
                  {t(`store.consult.mode.${consult.mode}`)}
                </span>
              </span>
              <span className="text-[13px] font-bold text-academy-wine">
                {t('mine.empty.book')}
              </span>
            </Link>
          )}
        </>
      )}
    </div>
  );
}
