import { useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import campusPicture from '@/assets/home/stories/selfapply.webp';
import roomPicture from '@/assets/home/stories/consult.webp';
import capPicture from '@/assets/academy/story-cards/self-apply-cutout.webp?no-inline';
import penPicture from '@/assets/academy/story-cards/writing-cutout.webp?no-inline';
import playPicture from '@/assets/academy/story-cards/courses-cutout.webp?no-inline';
import { BackLink } from '@/components/ui/BackLink';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { buttonClass, iconButtonClass } from '@/components/ui/buttonStyles';
import { useFormat } from '@/lib/i18n/useFormat';
import { safeHref } from '@/lib/url';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { selfApplyQuery, type SelfApplyKind, type SelfApplyPage as Page } from './api';
import { AskDialog, BuyDialog } from './SelfApplyDialogs';

/**
 * «اپلای و منتورشیپ دکترا» (design: the PhD mentorship canvas, third version): a photo hero with
 * both actions, what the six months hold, the mentor, a sample email, the four steps, who does
 * what, the video course, real PhD admissions, and the questions before starting. Desktop: the buy
 * card stays beside the page. Phones: a bar with the price and both actions once the hero's
 * buttons have scrolled away. The page lies on the login page's ground in both themes.
 */
export default function SelfApplyPage() {
  const { t } = useTranslation('services');
  const { data } = useSuspenseQuery(selfApplyQuery);
  useDocumentTitle(t('selfApply.title'));
  const [dialog, setDialog] = useState<'buy' | 'ask' | null>(null);
  const actions: Actions = {
    kind: data.kind,
    buy: () => {
      setDialog('buy');
    },
    ask: () => {
      setDialog('ask');
    },
  };
  // The phone bar comes in once the hero's own buttons have scrolled out of view.
  const heroActions = useRef<HTMLDivElement>(null);
  const [heroGone, setHeroGone] = useState(false);
  useEffect(() => {
    const target = heroActions.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setHeroGone(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <div data-page-ground="auth" className="flex flex-col gap-6 pt-2 lg:gap-8 lg:pt-4">
      <div className="hidden lg:block">
        <BackLink to="/services">{t('selfApply.back')}</BackLink>
      </div>
      <Hero actions={actions} actionsRef={heroActions} />

      <div className="flex flex-wrap items-start gap-16">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-18 pt-6 lg:gap-28 lg:pt-8">
          <Pack />
          <Mentor ask={actions.ask} />
          <Mail />
          <Path />
          <Roles />
          <Course data={data} />
          <Proof data={data} />
          {/* Phones: the buy card comes before the questions. */}
          <div className="flex flex-col gap-14">
            <div className="lg:hidden">
              <BuyCard actions={actions} />
            </div>
            <Faq ask={actions.ask} />
          </div>
        </div>
        <aside
          aria-label={t('selfApply.card.label')}
          className="sticky top-6 hidden max-w-[360px] min-w-0 flex-[1_1_320px] pt-8 lg:block"
        >
          <BuyCard actions={actions} />
        </aside>
      </div>

      <PhoneBar actions={actions} shown={heroGone} />

      {data.kind && (
        <BuyDialog
          kind={data.kind}
          open={dialog === 'buy'}
          onClose={() => {
            setDialog(null);
          }}
        />
      )}
      <AskDialog
        open={dialog === 'ask'}
        onClose={() => {
          setDialog(null);
        }}
      />
    </div>
  );
}

interface Actions {
  /** Null while it isn't sold online: only the question is offered. */
  kind: SelfApplyKind | null;
  buy: () => void;
  ask: () => void;
}

/** «۳۰٬۰۰۰٬۰۰۰» and «تومان» apart, for the bigger number. */
function usePrice(kind: SelfApplyKind) {
  const { t } = useTranslation('services');
  const f = useFormat();
  return f.amountParts(kind.price, kind.currency, t('selfApply.toman'));
}

const H2 = 'm-0 font-display font-extrabold leading-[1.25] tracking-[-0.01em]';

// region Hero

function Hero({
  actions,
  actionsRef,
}: {
  actions: Actions;
  actionsRef: RefObject<HTMLDivElement | null>;
}) {
  const { t } = useTranslation('services');
  return (
    <section className="relative -mx-4 h-[600px] overflow-hidden text-white lg:mx-0 lg:rounded-[28px]">
      <img
        src={campusPicture}
        alt={t('selfApply.hero.photo')}
        className="absolute inset-0 size-full object-cover object-[28%_center] lg:object-center"
      />
      <div aria-hidden="true" className="absolute inset-0 bg-photo-bottom lg:bg-photo-start" />
      <div className="relative flex h-full flex-col justify-end gap-5 px-[22px] pb-7 lg:max-w-[600px] lg:justify-center lg:px-16 lg:pb-0">
        <p className="m-0 text-small font-semibold text-luxe-gold-light lg:text-[15px]">
          {t('selfApply.hero.eyebrow')}
        </p>
        <h1 className="m-0 font-display text-[36px] leading-[1.2] font-extrabold tracking-[-0.02em] lg:text-[58px]">
          {t('selfApply.title')}
        </h1>
        <p className="m-0 max-w-[46ch] text-body leading-8 text-white/86 lg:text-[19px] lg:leading-9">
          {t('selfApply.hero.lead')}
        </p>
        <div ref={actionsRef} className="flex flex-wrap items-center gap-3 pt-2">
          {actions.kind && (
            <button
              type="button"
              onClick={actions.buy}
              className={buttonClass('cta', 'h-[54px] px-7', 'lg', 'soft')}
            >
              {t('selfApply.start')}
            </button>
          )}
          <button
            type="button"
            onClick={actions.ask}
            className={buttonClass(
              actions.kind ? 'onDark' : 'cta',
              `h-[54px] px-6 ${actions.kind ? 'bg-white/8 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.4)]' : ''}`,
              'lg',
              'soft',
            )}
          >
            {t('selfApply.ask')}
          </button>
        </div>
        {actions.kind && <HeroPrice kind={actions.kind} />}
      </div>
    </section>
  );
}

function HeroPrice({ kind }: { kind: SelfApplyKind }) {
  const { t } = useTranslation('services');
  const price = usePrice(kind);
  return (
    <p className="m-0 text-small text-white/72 tabular-nums">
      {t('selfApply.hero.priceLine', { price: `${price.amount} ${price.unit}` })}
    </p>
  );
}

// endregion

// region The six months

const PACK = [
  'mentor',
  'professors',
  'emails',
  'documents',
  'interview',
  'group',
  'video',
] as const;

function Pack() {
  const { t } = useTranslation('services');
  return (
    <section aria-label={t('selfApply.pack.label')} className="flex flex-col gap-10">
      <h2 className={`${H2} text-[34px] lg:text-[52px]`}>
        {t('selfApply.pack.line1')}
        <br />
        <span className="font-semibold text-text-2">{t('selfApply.pack.line2')}</span>
        <br />
        {t('selfApply.pack.line3')}
      </h2>
      <dl className="m-0 flex flex-col border-t border-hair">
        {PACK.map((row) => (
          <div
            key={row}
            className="grid grid-cols-[76px_1fr] items-baseline gap-4 border-b border-hair py-4 lg:grid-cols-[110px_1fr]"
          >
            <dt className="text-small text-text-2 lg:text-[15px]">
              {t(`selfApply.pack.${row}Term`)}
            </dt>
            <dd className="m-0 text-body lg:text-[17px]">{t(`selfApply.pack.${row}`)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// endregion

// region Mentor

function Mentor({ ask }: { ask: () => void }) {
  const { t } = useTranslation('services');
  return (
    <section className="relative -mx-4 flex flex-col overflow-hidden bg-photo-room text-white lg:mx-0 lg:h-[440px] lg:justify-center lg:rounded-[24px] lg:bg-transparent">
      <img
        src={roomPicture}
        alt={t('selfApply.mentor.photo')}
        loading="lazy"
        className="h-[260px] w-full object-cover object-[18%_center] lg:absolute lg:inset-0 lg:h-full lg:object-[30%_center]"
      />
      <div aria-hidden="true" className="absolute inset-0 hidden lg:block lg:bg-room-start" />
      <div className="relative flex flex-col gap-4 px-[22px] pt-[26px] pb-[30px] lg:max-w-[400px] lg:px-11 lg:py-0">
        <h2 className={`${H2} text-[26px] lg:text-[34px]`}>{t('selfApply.mentor.title')}</h2>
        <p className="m-0 text-body leading-8 text-white/80">{t('selfApply.mentor.text')}</p>
        <button
          type="button"
          onClick={ask}
          className={buttonClass(
            'onDark',
            'mt-2 h-12 self-start bg-white/8 px-6 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.4)]',
            'md',
            'soft',
          )}
        >
          {t('selfApply.ask')}
        </button>
      </div>
    </section>
  );
}

// endregion

// region Sample email

function Mail() {
  const { t } = useTranslation('services');
  return (
    <section className="flex flex-col gap-8">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-3">
          <h2 className={`${H2} text-[28px] lg:text-[38px]`}>{t('selfApply.mail.title')}</h2>
          <p className="m-0 max-w-[52ch] text-body leading-8 text-text-2">
            {t('selfApply.mail.text')}
          </p>
        </div>
        <img src={penPicture} alt="" loading="lazy" className="w-[76px] flex-none lg:w-[150px]" />
      </div>
      <figure className="m-0 flex flex-col gap-3">
        <div
          dir="ltr"
          aria-label={t('selfApply.mail.label')}
          role="group"
          className="overflow-hidden rounded-[18px] border border-hair bg-surface text-start text-small leading-7 lg:text-[15px]"
        >
          <div className="flex gap-3 border-b border-hair px-5 py-3">
            <span className="w-16 flex-none text-text-2">{t('selfApply.mail.to')}</span>
            <span>{t('selfApply.mail.toValue')}</span>
          </div>
          <div className="flex gap-3 border-b border-hair px-5 py-3">
            <span className="w-16 flex-none text-text-2">{t('selfApply.mail.subject')}</span>
            <span className="font-semibold">{t('selfApply.mail.subjectValue')}</span>
          </div>
          <div className="flex flex-col gap-3 px-5 py-5">
            <p className="m-0">{t('selfApply.mail.greeting')}</p>
            <p className="m-0">
              <mark className="rounded-[4px] bg-tint text-text shadow-[0_0_0_3px_var(--tint)]">
                {t('selfApply.mail.personal')}
              </mark>
            </p>
            <p className="m-0">{t('selfApply.mail.body')}</p>
            <p className="m-0 text-text-2">
              {t('selfApply.mail.closing')}
              <br />
              {t('selfApply.mail.signature')}
            </p>
          </div>
        </div>
        <figcaption className="flex items-center gap-2 text-label text-text-2">
          <span aria-hidden="true" className="size-3.5 flex-none rounded-[4px] bg-tint" />
          {t('selfApply.mail.caption')}
        </figcaption>
      </figure>
    </section>
  );
}

// endregion

// region Four steps and roles

const STEPS = ['discover', 'first', 'prepare', 'follow'] as const;

function Path() {
  const { t } = useTranslation('services');
  return (
    <section className="flex flex-col gap-8">
      <h2 className={`${H2} text-[28px] lg:text-[38px]`}>{t('selfApply.path.title')}</h2>
      <ol className="m-0 grid list-none gap-x-10 gap-y-8 p-0 lg:grid-cols-2">
        {STEPS.map((step) => (
          <li key={step} className="flex flex-col gap-2 border-t border-cta-gold-line pt-4">
            <span className="text-small font-semibold text-primary-text">
              {t(`selfApply.path.steps.${step}.when`)}
            </span>
            <h3 className="m-0 font-display text-[20px] font-bold lg:text-[21px]">
              {t(`selfApply.path.steps.${step}.title`)}
            </h3>
            <p className="m-0 text-[15px] leading-7 text-text-2">
              {t(`selfApply.path.steps.${step}.text`)}
            </p>
          </li>
        ))}
      </ol>
      <p className="m-0 text-small leading-7 text-text-2">{t('selfApply.path.note')}</p>
    </section>
  );
}

function Roles() {
  const { t } = useTranslation('services');
  return (
    <p className={`${H2} text-[28px] lg:text-[38px]`}>
      {t('selfApply.roles.ours')}
      <br />
      <span className="font-semibold text-text-2">{t('selfApply.roles.yours')}</span>
    </p>
  );
}

// endregion

// region Course

/** A plus that turns into × while its row is open (a <details> in the group). */
function OpenMark() {
  return (
    <Icon
      name="plus"
      size={20}
      className="flex-none text-text-2 transition-transform duration-200 group-open:rotate-45"
    />
  );
}

function Course({ data }: { data: Page }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const two = (value: number) => f.digits(String(value).padStart(2, '0'));
  // Lessons number on across chapters: each chapter starts after the ones before it.
  const chapters = data.chapters.map((chapter, index) => ({
    ...chapter,
    start:
      1 + data.chapters.slice(0, index).reduce((sum, before) => sum + before.lessons.length, 0),
  }));
  if (chapters.length === 0) return null;
  return (
    <section className="flex flex-col gap-8">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-3">
          <h2 className={`${H2} text-[28px] lg:text-[38px]`}>{t('selfApply.course.title')}</h2>
          <p className="m-0 max-w-[52ch] text-body leading-8 text-text-2">
            {t('selfApply.course.text')}
          </p>
        </div>
        <img src={playPicture} alt="" loading="lazy" className="w-[76px] flex-none lg:w-[150px]" />
      </div>
      <div className="flex flex-col border-t border-hair">
        {chapters.map((chapter, index) => (
          <details key={chapter.title} className="group border-b border-hair">
            <summary className="flex min-h-[62px] cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
              <span className="w-7 flex-none text-small text-text-2 tabular-nums">
                {two(index + 1)}
              </span>
              <span className="min-w-0 flex-1 text-body font-semibold lg:text-[17px]">
                {chapter.title}
              </span>
              <span className="flex-none text-label text-text-2">
                {t('selfApply.course.count', { n: f.number(chapter.lessons.length) })}
              </span>
              <OpenMark />
            </summary>
            <ol
              start={chapter.start}
              className="m-0 flex flex-col gap-2 ps-11 pb-5 text-[15px] leading-7 text-text-2 marker:text-text-2"
            >
              {chapter.lessons.map((lesson) => (
                <li key={lesson}>{lesson}</li>
              ))}
            </ol>
          </details>
        ))}
      </div>
    </section>
  );
}

// endregion

// region Proof

function Proof({ data }: { data: Page }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const [playing, setPlaying] = useState(false);
  const { story, letters } = data;
  const video = story ? safeHref(story.video) : null;
  if (data.admissions === 0 && letters.length === 0 && !video) return null;
  const caption = (field: string | null, year: number | null) =>
    field && year
      ? t('selfApply.proof.letter', { field, year: f.digits(year) })
      : field
        ? t('selfApply.proof.letterNoYear', { field })
        : year
          ? t('selfApply.proof.letterPhd', { year: f.digits(year) })
          : null;
  return (
    <section className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h2 className={`${H2} text-[28px] lg:text-[38px]`}>
          {data.admissions > 0
            ? t('selfApply.proof.title', { n: f.number(data.admissions) })
            : t('selfApply.proof.titleNone')}
        </h2>
        <p className="m-0 text-body leading-8 text-text-2">{t('selfApply.proof.text')}</p>
      </div>
      {(letters.length > 0 || video) && (
        <ul className="m-0 -mx-4 flex snap-x snap-mandatory list-none gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0 lg:pb-0">
          {story && video && (
            <li className="flex w-[220px] flex-none snap-start flex-col gap-2 lg:w-auto">
              <button
                type="button"
                onClick={() => {
                  setPlaying(true);
                }}
                aria-label={t('selfApply.proof.play')}
                className="relative aspect-[3/4] overflow-hidden rounded-[14px] bg-photo-room"
              >
                {story.poster && safeHref(story.poster) && (
                  <img
                    src={safeHref(story.poster) ?? ''}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 size-full object-cover"
                  />
                )}
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="inline-flex size-12 items-center justify-center rounded-full bg-white text-photo-room shadow-float">
                    <Icon name="play" size={20} filled />
                  </span>
                </span>
              </button>
              <Caption title={story.name} meta={t('selfApply.proof.story')} />
            </li>
          )}
          {letters.map((letter) => (
            <li
              key={letter.id}
              className="flex w-[220px] flex-none snap-start flex-col gap-2 lg:w-auto"
            >
              <span className="relative block aspect-[3/4] overflow-hidden rounded-[14px] border border-hair bg-surface">
                {safeHref(letter.picture) && (
                  <img
                    src={safeHref(letter.picture) ?? ''}
                    alt={t('selfApply.proof.letterAlt', { university: letter.university })}
                    loading="lazy"
                    className="absolute inset-0 size-full object-cover object-top"
                  />
                )}
              </span>
              <Caption title={letter.university} meta={caption(letter.field, letter.year)} />
            </li>
          ))}
        </ul>
      )}
      {story && video && (
        <Dialog
          open={playing}
          onClose={() => {
            setPlaying(false);
          }}
          size="center"
          title={story.name}
          closeLabel={t('selfApply.proof.close')}
        >
          <video
            src={video}
            poster={story.poster ? (safeHref(story.poster) ?? undefined) : undefined}
            controls
            autoPlay
            playsInline
            className="max-h-[70dvh] w-full rounded-[14px] bg-photo-room"
          />
        </Dialog>
      )}
    </section>
  );
}

function Caption({ title, meta }: { title: string; meta: ReactNode }) {
  return (
    <span className="flex flex-col">
      <span className="text-small font-semibold">{title}</span>
      {meta && <span className="text-label text-text-2">{meta}</span>}
    </span>
  );
}

// endregion

// region Questions

const FAQ = ['countries', 'emails', 'course', 'start'] as const;

function Faq({ ask }: { ask: () => void }) {
  const { t } = useTranslation('services');
  return (
    <section className="flex flex-col gap-6">
      <h2 className={`${H2} text-[24px] lg:text-[28px]`}>{t('selfApply.faq.title')}</h2>
      <div className="flex flex-col border-t border-hair">
        {FAQ.map((row) => (
          <details key={row} className="group border-b border-hair">
            <summary className="flex min-h-[58px] cursor-pointer list-none items-center justify-between gap-3 py-3 text-body font-semibold [&::-webkit-details-marker]:hidden">
              {t(`selfApply.faq.${row}Q`)}
              <OpenMark />
            </summary>
            <p className="m-0 pb-5 text-[15px] leading-7 text-text-2">
              {t(`selfApply.faq.${row}A`)}
            </p>
          </details>
        ))}
      </div>
      <button
        type="button"
        onClick={ask}
        className="inline-flex min-h-tap items-center gap-2 self-start text-body font-semibold text-primary-text"
      >
        <Icon name="chat" size={20} />
        {t('selfApply.faq.more')}
      </button>
    </section>
  );
}

// endregion

// region Buying

function BuyCard({ actions }: { actions: Actions }) {
  const { t } = useTranslation('services');
  return (
    <div className="flex flex-col gap-5 rounded-[24px] border border-hair bg-surface/86 p-[26px] shadow-panel backdrop-blur-[16px]">
      <div className="flex items-center gap-4">
        <img src={capPicture} alt="" className="size-[72px] flex-none object-contain" />
        <div className="flex flex-col gap-1">
          <span className="text-[17px] leading-7 font-extrabold">{t('selfApply.title')}</span>
          <span className="text-small text-text-2">{t('selfApply.card.meta')}</span>
        </div>
      </div>
      <hr className="m-0 border-0 border-t border-hair" />
      {actions.kind ? (
        <>
          <CardPrice kind={actions.kind} />
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={actions.buy}
              className={buttonClass('cta', 'h-[54px] w-full', 'lg', 'soft')}
            >
              {t('selfApply.start')}
            </button>
            <button
              type="button"
              onClick={actions.ask}
              className={buttonClass('outline', 'h-[50px] w-full', 'md', 'soft')}
            >
              <Icon name="chat" size={18} />
              {t('selfApply.ask')}
            </button>
          </div>
          <p className="m-0 text-center text-label leading-6 text-text-2">
            {t('selfApply.card.note')}
          </p>
        </>
      ) : (
        <>
          <p className="m-0 text-small leading-7 text-text-2">{t('selfApply.card.soon')}</p>
          <button
            type="button"
            onClick={actions.ask}
            className={buttonClass('cta', 'h-[54px] w-full', 'lg', 'soft')}
          >
            <Icon name="chat" size={18} />
            {t('selfApply.ask')}
          </button>
        </>
      )}
    </div>
  );
}

function CardPrice({ kind }: { kind: SelfApplyKind }) {
  const { t } = useTranslation('services');
  const price = usePrice(kind);
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[30px] leading-[1.3] font-extrabold tabular-nums">
        {price.amount} <span className="text-body font-semibold">{price.unit}</span>
      </span>
      <span className="text-label leading-6 text-text-2">{t('selfApply.card.includes')}</span>
    </div>
  );
}

/**
 * Phones: the price and both actions above the bottom tabs, once the hero's buttons are gone. A
 * sticky line of no height at the page's end, so the bar never takes room in the page itself.
 */
function PhoneBar({ actions, shown }: { actions: Actions; shown: boolean }) {
  const { t } = useTranslation('services');
  return (
    <div className="sticky bottom-[calc(var(--panel-bottom,0px)+0.75rem)] z-20 -mt-6 h-0 lg:hidden">
      <div
        data-shown={shown || undefined}
        aria-hidden={!shown}
        inert={!shown}
        className="pointer-events-none absolute inset-x-0 bottom-0 flex translate-y-4 items-center gap-3 rounded-full border border-hair bg-surface/90 p-2 opacity-0 shadow-float backdrop-blur-[16px] transition-[opacity,translate] duration-300 data-shown:pointer-events-auto data-shown:translate-y-0 data-shown:opacity-100"
      >
        <button
          type="button"
          onClick={actions.ask}
          aria-label={t('selfApply.ask')}
          className={iconButtonClass('outline')}
        >
          <Icon name="chat" />
        </button>
        {actions.kind ? (
          <>
            <BarPrice kind={actions.kind} />
            <button
              type="button"
              onClick={actions.buy}
              className={buttonClass('cta', 'h-12 flex-none px-5')}
            >
              {t('selfApply.start')}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={actions.ask}
            className={buttonClass('cta', 'h-12 flex-1 px-5')}
          >
            {t('selfApply.ask')}
          </button>
        )}
      </div>
    </div>
  );
}

function BarPrice({ kind }: { kind: SelfApplyKind }) {
  const { t } = useTranslation('services');
  const price = usePrice(kind);
  return (
    <span className="flex min-w-0 flex-1 flex-col leading-[1.45]">
      <span className="truncate text-small font-bold tabular-nums">
        {price.amount} <span className="text-caption font-normal">{price.unit}</span>
      </span>
      <span className="truncate text-caption text-text-2">{t('selfApply.bar.meta')}</span>
    </span>
  );
}

// endregion
