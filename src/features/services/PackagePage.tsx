import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { Icon } from '@/components/ui/Icon';
import { TextAreaField } from '@/components/ui/TextField';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { useFormat } from '@/lib/i18n/useFormat';
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { toast } from '@/lib/toast';
import { safeHref } from '@/lib/url';
import { academyQuery, packageQuery, type PackageDetail } from './api';
import { CARD, SECTION_TITLE } from './academy/parts';
import { NotFound } from './components/NotFound';
import { useReviewPackage } from './mutations';

/**
 * A bought course or film (canvas «آکادمی v2», AcademyProduct / AcademyProductDesktop): its cover
 * with the title, where to start or go on (each lesson plays in the secure player), the lessons,
 * a review (with wallet credit while that offer runs) and what it is about.
 */
export default function PackagePage() {
  const id = Number(useParams().id);
  if (!Number.isInteger(id) || id <= 0) return <NotFound />;
  return <Package id={id} key={id} />;
}

function Package({ id }: { id: number }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const wide = useMediaQuery(DESKTOP_QUERY);
  const { data } = useSuspenseQuery(packageQuery(id));
  // The cover comes from the store's list (in the route's data).
  const store = useQuery(academyQuery);
  useDocumentTitle(data?.name ?? t('title'));
  if (!data) return <NotFound />;

  const image = store.data?.products.find((product) => product.id === id)?.image;
  const cover = safeHref(image) ?? null;
  const started = data.current_lesson !== null;
  const index = Math.max(
    0,
    data.lessons.findIndex((lesson) => lesson.id === data.current_lesson),
  );
  const current = data.lessons[index];
  const minutes = data.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0);
  const kind = t('package.kind', { tag: data.tag, n: f.number(data.lessons.length) });

  const progress = (
    <>
      <span className="flex items-baseline justify-between gap-2 lg:pt-2">
        <span className="text-sm font-bold">
          {started
            ? t('package.at', { n: f.number(index + 1), of: f.number(data.lessons.length) })
            : t('package.meta', {
                n: f.number(data.lessons.length),
                minutes: f.number(minutes),
              })}
        </span>
      </span>
      {started && (
        <span
          aria-hidden="true"
          className="flex h-1.5 overflow-hidden rounded-[3px] bg-track lg:bg-white/20"
        >
          <span
            className={`block h-full rounded-[3px] bg-academy-wine lg:bg-luxe-gold-light ${
              ['w-[10%]', 'w-1/4', 'w-1/2', 'w-3/4', 'w-[90%]'][
                Math.min(4, Math.floor((index / data.lessons.length) * 5))
              ] ?? ''
            }`}
          />
        </span>
      )}
    </>
  );
  const play = current && (
    <a
      href={safeHref(current.url)}
      target="_blank"
      rel="noopener"
      className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-primary text-[15px] font-bold text-on-primary lg:bg-white lg:px-8 lg:text-academy-wine"
    >
      <Icon name="play" size={16} filled />
      {started ? t('package.resume', { n: f.number(index + 1) }) : t('package.start')}
    </a>
  );
  const secure = (
    <span className="flex items-center justify-center gap-1.5 text-caption text-text-2 lg:text-[13px] lg:text-on-primary/78">
      <Icon name="shield" size={14} />
      {t('package.player')}
    </span>
  );

  const lessons = (
    <section
      aria-labelledby="package-lessons"
      className="flex flex-col gap-2.5 pt-2.5 lg:gap-3.5 lg:pt-0"
    >
      <h2 id="package-lessons" className={`${SECTION_TITLE} lg:text-[22px]`}>
        {t('package.lessons')}
      </h2>
      <ol className={`${CARD} m-0 list-none py-1 lg:py-1.5`}>
        {data.lessons.map((lesson, position) => {
          const now = started && position === index;
          const done = started && position < index;
          return (
            <li
              key={lesson.id}
              aria-current={now ? 'step' : undefined}
              className={`mx-1 flex rounded-2xl ${position ? 'border-t-[0.8px] border-hair' : ''} ${now ? 'bg-tint' : ''}`}
            >
              <a
                href={safeHref(lesson.url)}
                target="_blank"
                rel="noopener"
                aria-label={t('package.play', { title: lesson.title })}
                className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3 px-3.5 py-2.5 text-text"
              >
                <span
                  aria-hidden="true"
                  className={`flex size-9 flex-none items-center justify-center rounded-full text-[13px] font-bold ${
                    done
                      ? 'bg-good-tint text-good'
                      : now
                        ? 'bg-academy-wine text-on-primary'
                        : 'bg-academy-cream text-academy-wine'
                  }`}
                >
                  {done ? (
                    <Icon name="check" size={16} />
                  ) : now ? (
                    <Icon name="play" size={14} filled />
                  ) : (
                    f.number(position + 1)
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <bdi
                    className={`text-sm leading-[1.6] ${now ? 'font-bold text-academy-wine' : 'font-semibold'}`}
                  >
                    {lesson.title}
                  </bdi>
                  <span className="text-caption text-text-2">
                    {done
                      ? t('package.seen')
                      : t('package.minutes', { n: f.number(lesson.minutes) })}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </section>
  );

  const about = data.description && (
    <section
      aria-labelledby="package-about"
      className={`${CARD} flex flex-col gap-2.5 p-4 lg:p-[22px]`}
    >
      <h2 id="package-about" className="m-0 text-base leading-[1.6] font-bold">
        {t('package.about')}
      </h2>
      <p className="m-0 text-[13px] leading-[1.9] text-text-2">{data.description}</p>
    </section>
  );

  if (!wide)
    return (
      <div className="flex flex-col">
        <div
          data-mobile-chrome="--academy-plum-top"
          className="relative -mx-4 -mt-(--panel-top) h-[calc(300px+var(--panel-top))] overflow-hidden bg-academy-plum text-on-primary"
        >
          {cover && (
            <img src={cover} alt="" className="absolute inset-0 block size-full object-cover" />
          )}
          <span aria-hidden="true" className="absolute inset-0 bg-academy-shade" />
          <Link
            to="/services?tab=mine"
            aria-label={t('package.backTo')}
            className="absolute start-4 top-[calc(var(--panel-top)+14px)] flex size-11 items-center justify-center rounded-full bg-academy-night/40 backdrop-blur-[10px]"
          >
            <Icon name="chevronStart" size={20} />
          </Link>
          <div className="absolute inset-x-5 bottom-10 flex flex-col gap-1.5">
            <span className="self-start rounded-full bg-luxe-gold-light px-2.5 py-0.5 text-caption font-bold text-academy-night">
              {kind}
            </span>
            <h1 className="m-0 font-display text-[22px] leading-[1.6] font-bold">{data.name}</h1>
          </div>
        </div>
        <div className="relative -mx-4 -mt-6 flex flex-col gap-3.5 rounded-t-3xl bg-canvas px-5 pt-5 pb-6">
          <section
            aria-label={t('package.progress')}
            className="flex flex-col gap-3 rounded-[22px] bg-surface p-4 shadow-[0_1px_2px_rgb(36_22_31/0.06),0_18px_36px_-28px_rgb(110_16_80/0.45)]"
          >
            {progress}
            {play}
            {secure}
          </section>
          {lessons}
          <Review data={data} />
          {about}
        </div>
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/services?tab=mine"
        className="flex min-h-tap items-center gap-1.5 self-start text-sm font-semibold text-text-2"
      >
        <Icon name="chevronStart" size={18} />
        {t('package.back')}
      </Link>
      <div className="flex flex-wrap items-start gap-7">
        <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-6">
          <article className="flex flex-wrap overflow-hidden rounded-[32px] text-on-primary shadow-[0_30px_50px_-36px_var(--academy-plum-top)] bg-academy-hero">
            <div className="flex flex-[1_1_380px] flex-col gap-3 p-9">
              <span className="self-start rounded-full bg-luxe-gold-light px-3 py-0.5 text-caption font-bold text-academy-plum">
                {kind}
              </span>
              <h1 className="m-0 font-display text-[30px] leading-[1.6] font-bold">{data.name}</h1>
              {progress}
              <div className="mt-auto flex flex-wrap items-center gap-4 pt-4">
                {play}
                {secure}
              </div>
            </div>
            {cover ? (
              <img
                src={cover}
                alt=""
                className="block min-h-[320px] w-full flex-[1_1_300px] bg-academy-plum object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="block min-h-[320px] flex-[1_1_300px] bg-academy-plum"
              />
            )}
          </article>
          {lessons}
        </div>
        <aside aria-label={t('package.about')} className="flex flex-[1_1_340px] flex-col gap-4">
          <Review data={data} />
          {about}
        </aside>
      </div>
    </div>
  );
}

function Review({ data }: { data: PackageDetail }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const review = useReviewPackage(data.id);
  const [text, setText] = useState('');
  const [empty, setEmpty] = useState(false);
  const credit = data.review_credit;

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!text.trim()) {
      setEmpty(true);
      return;
    }
    review.mutate(text.trim(), { onError: () => toast.error(t('package.error')) });
  };

  return (
    <section
      aria-labelledby="package-review"
      className={`${CARD} flex flex-col gap-2.5 p-4 lg:p-[22px]`}
    >
      <h2 id="package-review" className="m-0 text-base leading-[1.6] font-bold">
        {t('package.review')}
      </h2>
      {data.review ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] text-text-2">
            {t('package.yours', { date: f.date(data.review.submitted_at) })}
          </span>
          <p className="m-0 text-[15px] leading-8">{data.review.text}</p>
        </div>
      ) : review.isSuccess ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[14px] bg-good-tint px-3.5 py-3 text-good"
        >
          <Icon name="check" size={18} />
          <span className="text-[13px] leading-[1.8]">
            {credit !== null
              ? t('package.thanksCredit', { amount: f.number(credit) })
              : t('package.thanks')}
          </span>
        </div>
      ) : (
        <form noValidate onSubmit={submit} className="flex flex-col gap-2.5">
          {credit !== null && (
            <span className="self-start rounded-full bg-academy-sand px-2.5 py-[3px] text-caption font-bold text-academy-bronze">
              {t('package.credit', { amount: f.number(credit) })}
            </span>
          )}
          <TextAreaField
            label={t('package.reviewHint')}
            rows={4}
            value={text}
            error={empty ? t('package.empty') : undefined}
            onChange={(event) => {
              setText(event.target.value);
              setEmpty(false);
            }}
          />
          <button
            type="submit"
            disabled={review.isPending}
            className="h-12 rounded-full bg-tint text-sm font-bold text-academy-wine disabled:opacity-60"
          >
            {review.isPending ? t('package.sending') : t('package.submit')}
          </button>
        </form>
      )}
    </section>
  );
}
