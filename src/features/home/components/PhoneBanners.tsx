import type { ReactNode } from 'react';
import { preloadBooking } from '@/components/applicant/booking/preload';
import { SITE } from '@/lib/site';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { reviewDocumentsQuery } from '@/lib/applicant/journey';
import { Link } from 'react-router';
import { Flag, QuizIcon, type QuizIconName } from '@/components/applicant/pathways/art';
import { buttonClass } from '@/components/ui/buttonStyles';
import { sessionHref, type Consultation } from '@/lib/applicant/consultations';
import { useFormat } from '@/lib/i18n/useFormat';
import { selfApplyHref } from '@/lib/applicant/selfApplyLink';

// The words on the start side (as the finder's banner), the picture on the end side.
// Glass: a soft light falling from the top, a hairline edge, a lift off the gradient.
const GLASS =
  'bg-linear-to-b from-on-primary/20 to-on-primary/[0.04] shadow-[inset_0_1px_0_rgb(255_255_255/0.35),inset_0_0_0_1px_rgb(255_255_255/0.14),0_24px_48px_-16px_rgb(0_0_0/0.45)] backdrop-blur-md';

const FRAME = {
  // A glass orb with a faint ring around it.
  round: `absolute end-0 top-1/2 flex size-32 -translate-y-1/2 flex-col items-center justify-center gap-0.5 rounded-full before:pointer-events-none before:absolute before:-inset-2.5 before:rounded-full before:border before:border-on-primary/10 before:content-[''] lg:end-11 lg:size-40 ${GLASS}`,
  tile: `absolute end-0 top-1/2 flex h-[9.75rem] w-28 -translate-y-1/2 flex-col items-center justify-center gap-1.5 rounded-[1.375rem] lg:end-11 ${GLASS}`,
  free: 'absolute end-0 top-1/2 h-40 w-36 -translate-y-1/2 lg:end-11',
} as const;

/**
 * One banner of the home's slider (canvas «بنر مسیریاب / مشاوره / ترکیه»): one message, one button.
 * No colour of its own: it sits on its story's gradient (HomeSlider).
 */
function PhoneBanner({
  icon,
  label,
  title,
  line,
  art,
  frame = 'round',
  action,
  to,
  href,
  onClick,
}: {
  icon: QuizIconName;
  label: string;
  title: string;
  line: ReactNode;
  art: ReactNode;
  /** The picture's frame: the round mark, a glass tile (a figure and its words), or none (a drawing). */
  frame?: 'round' | 'tile' | 'free';
  action: string;
  to?: string;
  href?: string;
  onClick?: () => void;
}) {
  const cls = buttonClass(
    'cta',
    'relative h-11 w-fit gap-2.5 self-start ps-5 pe-1.5 font-bold shadow-[inset_0_1px_0_rgb(255_255_255/0.9),0_1px_2px_rgb(0_0_0/0.12),0_12px_24px_-8px_rgb(0_0_0/0.4)] after:absolute after:inset-0 after:rounded-[inherit] after:content-[""]',
  );
  const inside = (
    <>
      {action}
      <span className="flex size-8 items-center justify-center rounded-full bg-hero text-on-hero">
        <QuizIcon name="forward" size={15} />
      </span>
    </>
  );
  return (
    <section
      aria-label={title}
      className="relative isolate flex min-h-(--story-banner-height) flex-col justify-between gap-(--story-gap) py-(--story-banner-pad) text-on-primary lg:px-11"
    >
      <span aria-hidden="true" className={`${FRAME[frame]} in-data-pictured:hidden`}>
        {art}
      </span>
      <div className="relative flex max-w-[58%] flex-col gap-2 self-start lg:max-w-[60%] max-lg:[@media(max-height:740px)]:max-w-[72%]">
        <Eyebrow icon={icon}>{label}</Eyebrow>
        <h2 className="m-0 font-display text-title leading-[1.3] font-extrabold tracking-tight text-balance">
          {title}
        </h2>
        <span className="flex items-center gap-3 text-label opacity-75">{line}</span>
      </div>
      {to ? (
        <Link to={to} className={cls}>
          {inside}
        </Link>
      ) : href ? (
        <a href={href} className={cls}>
          {inside}
        </a>
      ) : (
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={onClick}
          onPointerEnter={preloadBooking}
          onFocus={preloadBooking}
          className={cls}
        >
          {inside}
        </button>
      )}
    </section>
  );
}

/** The banner's small label, with its icon. */
function Eyebrow({ icon, children }: { icon: QuizIconName; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 text-label font-bold opacity-90">
      <QuizIcon name={icon} size={13} />
      {children}
    </span>
  );
}

/** A figure and the word under it, in the round frame. */
function Figure({ value, unit }: { value: string; unit: string }) {
  return (
    <>
      <b className="font-display text-[2.5rem] leading-none font-extrabold tracking-tight lg:text-[3rem]">
        {value}
      </b>
      <span className="text-caption opacity-75">{unit}</span>
    </>
  );
}

/**
 * The consultation: nothing booked (open the calendar), booked (its time and details), or
 * held (its summary).
 */
export function ConsultBanner({
  next,
  held,
  onBook,
}: {
  next: Consultation | undefined;
  held: Consultation | undefined;
  onBook?: (() => void) | undefined;
}) {
  const { t } = useTranslation('home');
  const f = useFormat();
  const session = next ?? held;
  const state: 'booked' | 'past' | 'none' = next ? 'booked' : held ? 'past' : 'none';
  const day = session ? f.dayMonth(session.starts_at) : null;
  return (
    <PhoneBanner
      icon="clock"
      label={t('guest.banner.consult.label')}
      title={t(`guest.banner.consult.${state}.title`)}
      line={t(`guest.banner.consult.${state}.line`, {
        time: session ? f.time(session.starts_at) : '',
        date: session ? f.dateShort(session.starts_at) : '',
      })}
      art={
        day ? <Figure value={day.day} unit={day.month} /> : <QuizIcon name="calendar" size={40} />
      }
      action={t(`guest.banner.consult.${state}.action`)}
      {...(session
        ? { to: sessionHref(session.id) }
        : onBook
          ? { onClick: onBook }
          : { href: SITE.consultation })}
    />
  );
}

/**
 * The free Turkey application (canvas «بنر اپلای رایگان ترکیه»). Turkey is an ordinary contract
 * (country Turkey) whose documents come before it is signed, online: so the banner sends the person
 * to the documents tab (the free review's uploads, H59), and once files are in, says calmly that
 * the team reviews them and calls. The contract itself then comes as an offer to agree to online.
 */
export function TurkeyBanner() {
  const { t } = useTranslation('home');
  const { data: files } = useQuery(reviewDocumentsQuery);
  if (files?.length)
    return (
      <PhoneBanner
        icon="check"
        label={t('guest.banner.turkey.review.label')}
        title={t('guest.banner.turkey.review.title')}
        line={t('guest.banner.turkey.review.line')}
        frame="free"
        art={<Papers mark="check" corner={<QuizIcon name="phone" size={26} />} />}
        action={t('guest.banner.turkey.review.action')}
        to="/documents"
      />
    );
  return (
    <PhoneBanner
      icon="sparkle"
      label={t('guest.banner.turkey.label')}
      title={t('guest.banner.turkey.title')}
      line={
        <>
          <span className="flex items-center gap-1">
            <QuizIcon name="upload" size={13} />
            {t('guest.banner.turkey.upload')}
          </span>
          <span className="flex items-center gap-1">
            <QuizIcon name="sparkle" size={13} />
            {t('guest.banner.turkey.free')}
          </span>
        </>
      }
      frame="free"
      art={
        <Papers
          mark="upload"
          corner={
            <span className="block size-full overflow-hidden rounded-full">
              <Flag code="TR" name={t('guest.banner.turkey.flag')} />
            </span>
          }
        />
      }
      action={t('guest.banner.turkey.start')}
      to="/documents"
    />
  );
}

// The documents' writing lines, and where each sits (tilted).
const LINES = ['w-4/5', 'w-3/5', 'w-[70%]'];
const BACK = 'start-1 top-8 rotate-[10deg]';
const FRONT = 'start-11 top-6 -rotate-6';

/** Two documents, tilted, the front one marked (upload, or checked), and a round mark at the corner. */
function Papers({ mark, corner }: { mark: QuizIconName; corner: ReactNode }) {
  const paper = (place: string, marked: boolean) => (
    <span
      className={`absolute flex h-[6.25rem] w-[4.875rem] flex-col gap-[7px] rounded-lg bg-on-primary px-[11px] py-4 shadow-[0_1px_2px_rgb(0_0_0/0.08),0_10px_22px_-8px_rgb(0_0_0/0.32)] ${place}`}
    >
      {LINES.map((width) => (
        <span key={width} className={`h-[5px] rounded-full bg-track ${width}`} />
      ))}
      {(marked || mark === 'check') && (
        <span className="absolute start-2 bottom-2 flex size-6 items-center justify-center rounded-full bg-hero text-on-hero">
          <QuizIcon name={mark} size={13} />
        </span>
      )}
    </span>
  );
  return (
    <>
      {paper(BACK, false)}
      {paper(FRONT, true)}
      <span className="absolute start-[4.5rem] top-[6.75rem] flex size-14 items-center justify-center rounded-full bg-on-primary text-hero shadow-[0_0_0_3px_rgb(255_255_255/0.25),0_10px_22px_-8px_rgb(0_0_0/0.45)]">
        {corner}
      </span>
    </>
  );
}

/** The PhD self-apply programme with a coach (canvas «سلف‌اپلای دکتری»): not bought yet. */
export function SelfApplyBanner() {
  const { t } = useTranslation('home');
  return (
    <PhoneBanner
      icon="cap"
      label={t('guest.banner.selfApply.label')}
      title={t('guest.banner.selfApply.title')}
      line={
        <>
          <span className="flex items-center gap-1">
            <QuizIcon name="clock" size={13} />
            {t('guest.banner.selfApply.months')}
          </span>
          <span className="flex items-center gap-1">
            <QuizIcon name="user" size={13} />
            {t('guest.banner.selfApply.sessions')}
          </span>
        </>
      }
      frame="tile"
      art={
        <>
          <span className="flex size-11 items-center justify-center rounded-full bg-on-primary text-hero">
            <QuizIcon name="cap" size={24} />
          </span>
          <b className="font-display text-[2.375rem] leading-none font-extrabold tracking-tight">
            {t('guest.banner.selfApply.count')}
          </b>
          <span className="text-caption opacity-80">{t('guest.banner.selfApply.professors')}</span>
          <span className="flex">
            {['bg-hero', 'bg-primary', 'bg-info', 'bg-warn'].map((tone) => (
              <span
                key={tone}
                className={`-ms-[7px] flex size-[22px] items-center justify-center rounded-full text-on-primary shadow-[0_0_0_2px_rgb(255_255_255/0.2)] first:ms-0 ${tone}`}
              >
                <QuizIcon name="user" size={11} />
              </span>
            ))}
          </span>
        </>
      }
      action={t('guest.banner.selfApply.action')}
      to={selfApplyHref('/services')}
    />
  );
}
