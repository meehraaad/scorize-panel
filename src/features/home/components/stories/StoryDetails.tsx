import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookingDialog } from '@/components/applicant/booking/BookingDialog';
import { preloadBooking } from '@/components/applicant/booking/preload';
import { QuizIcon, type QuizIconName } from '@/components/applicant/pathways/art';
import {
  CONSULTATION_MODES,
  firstCalendarQuery,
  useBookSlot,
  type BookableType,
  type ConsultationMode,
} from '@/lib/applicant/booking';
import { reviewDocumentsQuery } from '@/lib/applicant/journey';
import { addDays, sameDay, weekStart } from '@/lib/calendar';
import { useCalendar } from '@/lib/i18n/useCalendar';
import { useFormat } from '@/lib/i18n/useFormat';

/** How many days the consultation story shows, from today. */
const DAYS = 7;
/** Free times shown for one day (two rows). */
const TIMES = 8;

// On the story's own gradient, under its banner: light words, no card (as the finder's).
const PANEL = 'flex flex-col gap-(--story-gap) text-on-primary lg:mx-11 lg:mb-(--story-banner-pad)';
/** A thin outline on the gradient: no fill, no card. */
const OUTLINE = 'ring-1 ring-on-primary/16 ring-inset';
/** The small grey label over a story's half. */
const LABEL = 'text-caption font-semibold tracking-wide text-on-primary/60';

/** A large thin number with its unit beside it (6 ماه). */
function Figure({ value, unit, small = false }: { value: string; unit: string; small?: boolean }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <b
        className={`leading-none font-extralight tracking-tight ${small ? 'text-[1.75rem] font-light' : 'text-[3.5rem]'}`}
      >
        {value}
      </b>
      <span className="text-small text-on-primary/70">{unit}</span>
    </span>
  );
}

/** The type to show for a mode: the popular one, else the first. */
const typeOf = (types: BookableType[], mode: ConsultationMode) => {
  const list = types.filter((type) => type.mode === mode);
  return list.find((type) => type.popular) ?? list[0];
};

/**
 * The consultation story's other half: the coming week's free times, a day then a time, and one
 * button to book it (on to its payment, as the booking calendar). The whole calendar is one tap away.
 */
export function ConsultDetails() {
  const { t } = useTranslation('home');
  const { t: journey } = useTranslation('journey');
  const f = useFormat();
  const cal = useCalendar();
  const [now] = useState(() => new Date());
  // In the home route's data; still a plain read, so a slow calendar never holds the home up.
  const calendar = useQuery(firstCalendarQuery(weekStart(cal.kind)));
  const [mode, setMode] = useState<ConsultationMode | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const book = useBookSlot({
    booked: journey('slots.booked'),
    taken: journey('slots.taken'),
    error: journey('slots.error'),
  });

  if (calendar.isPending)
    return (
      <section aria-hidden="true" className={PANEL}>
        <span className="block h-60 animate-pulse rounded-[1.625rem] bg-on-primary/10" />
      </section>
    );

  const types = calendar.data?.types ?? [];
  const modes = CONSULTATION_MODES.filter((item) => types.some((type) => type.mode === item));
  const shownMode = modes.find((item) => item === mode) ?? modes[0];
  const type = shownMode && typeOf(types, shownMode);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: DAYS }, (_, at) => addDays(today, at));
  const free = (calendar.data?.slots ?? [])
    .filter(
      (slot) => slot.type === type?.id && slot.left > 0 && Date.parse(slot.at) > now.getTime(),
    )
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const onDay = (date: Date) => free.filter((slot) => sameDay(new Date(slot.at), date));
  const firstDay = days.findIndex((date) => onDay(date).length > 0);
  const shownDay = day !== null && onDay(days[day] ?? today).length ? day : firstDay;
  const times = shownDay >= 0 ? onDay(days[shownDay] ?? today).slice(0, TIMES) : [];
  const chosen = times.find((slot) => slot.at === pick) ?? times[0];

  const minutes = type
    ? t('guest.details.consult.line', {
        minutes: f.number(type.minutes),
        price: journey('slots.toman', { amount: f.number(type.price) }),
      })
    : '';

  return (
    <section aria-labelledby="story-consult" className={PANEL}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="story-consult" className={LABEL}>
          {t('guest.details.consult.title')}
        </h2>
        {modes.length > 1 && (
          <span role="group" className={`flex flex-none rounded-full p-0.5 ${OUTLINE}`}>
            {modes.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={item === shownMode}
                onClick={() => {
                  setMode(item);
                  setDay(null);
                  setPick(null);
                }}
                className={`min-h-8 rounded-full px-3 text-caption font-bold transition-colors ${
                  item === shownMode ? 'bg-on-primary/16 text-on-primary' : 'text-on-primary/65'
                }`}
              >
                {journey(`callTime.modes.${item}.title`)}
              </button>
            ))}
          </span>
        )}
      </div>

      {type && (
        <ul className="grid grid-cols-7">
          {days.map((date, at) => {
            const open = onDay(date).length > 0;
            const current = at === shownDay;
            return (
              <li key={date.toISOString()}>
                <button
                  type="button"
                  disabled={!open}
                  aria-pressed={current}
                  aria-label={f.dateShort(date)}
                  onClick={() => {
                    setDay(at);
                    setPick(null);
                  }}
                  className="group/day flex w-full flex-col items-center gap-1.5 py-1 disabled:opacity-30 max-lg:[@media(max-height:740px)]:gap-1 max-lg:[@media(max-height:740px)]:py-0.5"
                >
                  <span className="text-caption text-on-primary/60">{f.weekdayNarrow(date)}</span>
                  <b
                    className={`flex size-[2.375rem] items-center justify-center rounded-full text-lead leading-none tabular-nums transition-colors ${
                      current
                        ? 'bg-on-primary font-extrabold text-hero'
                        : 'font-medium group-enabled/day:group-hover/day:bg-on-primary/10'
                    }`}
                  >
                    {f.dayMonth(date).day}
                  </b>
                  <span
                    aria-hidden="true"
                    className={`size-1 rounded-full ${open && !current ? 'bg-on-primary/70' : 'bg-transparent'}`}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {times.length > 0 ? (
        <ul className="grid grid-cols-4 gap-2 lg:grid-cols-8 max-lg:[@media(max-height:740px)]:gap-1">
          {times.map((slot) => {
            const on = slot.at === chosen?.at;
            return (
              <li key={slot.at}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPick(slot.at)}
                  className={`min-h-[2.625rem] w-full rounded-full text-label tabular-nums ring-1 transition-colors ring-inset ${
                    on
                      ? 'bg-on-primary/12 font-extrabold ring-on-primary/70'
                      : 'font-medium ring-on-primary/16 hover:bg-on-primary/8'
                  }`}
                >
                  {f.time(slot.at)}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-small text-on-primary/70">
          {!type
            ? t('guest.details.consult.none')
            : calendar.isError
              ? journey('callTime.error')
              : t('guest.details.consult.empty')}
        </p>
      )}

      <div className="mt-auto flex items-center justify-between gap-3 pt-1">
        {chosen && type ? (
          <span className="flex min-w-0 flex-col gap-0.5">
            <b className="truncate text-body font-bold">
              {t('guest.details.consult.when', {
                day: f.weekdayName(chosen.at),
                time: f.time(chosen.at),
              })}
            </b>
            <span className="truncate text-caption text-on-primary/60">{minutes}</span>
          </span>
        ) : (
          <span />
        )}
        <span className="flex flex-none items-center gap-2">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={t('guest.details.consult.calendar')}
            title={t('guest.details.consult.calendar')}
            onPointerEnter={preloadBooking}
            onFocus={preloadBooking}
            onClick={() => setFull(true)}
            className={`flex size-11 items-center justify-center rounded-full bg-on-primary/10 hover:bg-on-primary/16 ${OUTLINE}`}
          >
            <QuizIcon name="calendar" size={19} />
          </button>
          {chosen && type && (
            <button
              type="button"
              disabled={book.pending}
              aria-label={t('guest.details.consult.book', {
                day: f.weekdayName(chosen.at),
                time: f.time(chosen.at),
              })}
              onClick={() => book.submit(type.id, chosen.at)}
              className="inline-flex min-h-11 items-center rounded-full bg-on-primary px-6 text-label font-extrabold text-hero shadow-[0_10px_24px_-10px_rgb(0_0_0/0.5)] disabled:opacity-60"
            >
              {t('guest.details.consult.bookShort')}
            </button>
          )}
        </span>
      </div>

      <BookingDialog
        open={full}
        onClose={() => setFull(false)}
        initial={type ? { mode: type.mode, type: type.id } : undefined}
      />
    </section>
  );
}

type StepState = 'done' | 'now' | 'next';

const SELF_APPLY: {
  key: 'topic' | 'professors' | 'papers' | 'apply';
  icon: QuizIconName;
  /** The months it takes, from and to (1 to 6). */
  months: [number, number];
}[] = [
  { key: 'topic', icon: 'target', months: [1, 1] },
  { key: 'professors', icon: 'users', months: [1, 2] },
  { key: 'papers', icon: 'chat', months: [2, 3] },
  { key: 'apply', icon: 'cap', months: [4, 6] },
];
const MONTHS = 6;
// Whole class names, so Tailwind sees them: where each step's bar starts and ends on the six months.
const COL_START = [
  '',
  'col-start-1',
  'col-start-2',
  'col-start-3',
  'col-start-4',
  'col-start-5',
  'col-start-6',
];
const COL_END = ['', 'col-end-2', 'col-end-3', 'col-end-4', 'col-end-5', 'col-end-6', 'col-end-7'];

/** The self-apply story's other half: the six months as a roadmap, each step a bar across its months. */
export function SelfApplyDetails() {
  const { t } = useTranslation('home');
  const f = useFormat();
  const grid = 'grid grid-cols-6 gap-x-1';
  return (
    <section aria-labelledby="story-selfapply" className={PANEL}>
      <h2 id="story-selfapply" className="sr-only">
        {t('guest.details.selfApply.title')}
      </h2>
      <div className="flex items-center gap-4">
        <Figure value={f.number(MONTHS)} unit={t('guest.details.selfApply.monthsUnit')} />
        <span aria-hidden="true" className="h-7 w-px bg-on-primary/18" />
        <Figure small value={f.number(10)} unit={t('guest.details.selfApply.sessionsUnit')} />
      </div>
      <div className="relative flex flex-col gap-(--story-gap)">
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-6 bottom-0 ${grid}`}
        >
          {Array.from({ length: MONTHS }, (_, at) => (
            <span key={at} className="border-s border-dashed border-on-primary/10" />
          ))}
        </div>
        <div aria-hidden="true" className={`${grid} text-center text-caption text-on-primary/50`}>
          {Array.from({ length: MONTHS }, (_, at) => (
            <span key={at}>
              {at ? f.number(at + 1) : t('guest.details.selfApply.month', { n: f.number(1) })}
            </span>
          ))}
        </div>
        <ol className="relative flex flex-col gap-(--story-gap)">
          {SELF_APPLY.map((step, at) => {
            const first = at === 0;
            const [from, to] = step.months;
            return (
              <li key={step.key} className="flex flex-col gap-1">
                <span
                  className={`flex items-center gap-2 text-label ${first ? 'font-bold' : 'font-medium text-on-primary/80'}`}
                >
                  <QuizIcon name={step.icon} size={15} />
                  {t(`guest.details.selfApply.steps.${step.key}.title`)}
                  <span className="sr-only">
                    {t(`guest.details.selfApply.steps.${step.key}.when`)}
                  </span>
                </span>
                <span aria-hidden="true" className={grid}>
                  <span
                    className={`h-1.5 rounded-full ${COL_START[from]} ${COL_END[to]} ${
                      first
                        ? 'bg-on-primary shadow-[0_0_14px_rgb(255_255_255/0.45)]'
                        : 'bg-on-primary/38'
                    }`}
                  />
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

const TURKEY: { key: 'upload' | 'review' | 'sign' | 'apply'; icon: QuizIconName }[] = [
  { key: 'upload', icon: 'upload' },
  { key: 'review', icon: 'phone' },
  { key: 'sign', icon: 'seal' },
  { key: 'apply', icon: 'cap' },
];

/**
 * The Turkey story's other half: where the person is of four (files sent or not), the step to take
 * now large, and the others small and quiet under it.
 */
export function TurkeyDetails() {
  const { t } = useTranslation('home');
  const f = useFormat();
  const { data: files } = useQuery(reviewDocumentsQuery);
  const at = files?.length ? 1 : 0;
  const now = TURKEY[at] ?? TURKEY[0];
  const stateOf = (index: number): StepState =>
    index < at ? 'done' : index === at ? 'now' : 'next';
  return (
    <section aria-labelledby="story-turkey" className={PANEL}>
      <h2 id="story-turkey" className="sr-only">
        {t('guest.details.turkey.title')}
      </h2>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <span className={LABEL}>
            {t('guest.details.turkey.of', { n: f.number(at + 1), all: f.number(TURKEY.length) })}
          </span>
          <span className="flex items-center gap-1.5 text-caption font-semibold text-on-primary/75">
            <QuizIcon name="sparkle" size={14} />
            {t('guest.details.turkey.free')}
          </span>
        </div>
        <span aria-hidden="true" className="flex gap-1.5">
          {TURKEY.map((step, index) => (
            <span
              key={step.key}
              className={`h-1 flex-1 rounded-full ${index <= at ? 'bg-on-primary' : 'bg-on-primary/20'}`}
            />
          ))}
        </span>
      </div>
      {now && (
        <div className="flex items-center gap-4 pt-2">
          <span
            aria-hidden="true"
            className="flex size-14 flex-none items-center justify-center rounded-full bg-on-primary text-hero shadow-[0_0_0_6px_rgb(255_255_255/0.1),0_12px_28px_-8px_rgb(0_0_0/0.5)]"
          >
            <QuizIcon name={now.icon} size={24} />
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <b className="text-lead font-extrabold">{t(`guest.details.turkey.steps.${now.key}`)}</b>
            <span className="text-small text-on-primary/65">
              {t(`guest.details.turkey.now.${now.key}`)}
            </span>
          </span>
        </div>
      )}
      <ol className="mt-auto flex border-t border-on-primary/12 pt-(--story-gap)">
        {TURKEY.map((step, index) => {
          const state = stateOf(index);
          if (state === 'now') return null;
          return (
            <li key={step.key} className="flex flex-1 flex-col items-center gap-2 text-center">
              <span
                aria-hidden="true"
                className={`flex size-10 items-center justify-center rounded-full ${
                  state === 'done'
                    ? 'bg-on-primary/16 text-on-primary'
                    : `${OUTLINE} text-on-primary/75`
                }`}
              >
                <QuizIcon name={state === 'done' ? 'check' : step.icon} size={18} />
              </span>
              <span className="text-caption text-on-primary/62">
                {t(`guest.details.turkey.steps.${step.key}`)}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
