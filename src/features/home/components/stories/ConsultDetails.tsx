import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { preloadBooking } from '@/components/applicant/booking/preload';
import { QuizIcon } from '@/components/applicant/pathways/art';
import {
  CONSULTATION_MODES,
  firstCalendarQuery,
  type BookingInitial,
  type BookableType,
  type ConsultationMode,
} from '@/lib/applicant/booking';
import { addDays, sameDay, weekStart } from '@/lib/calendar';
import { useCalendar } from '@/lib/i18n/useCalendar';
import { useFormat } from '@/lib/i18n/useFormat';
import { LABEL, OUTLINE, PANEL } from './storyStyles';

/** How many days the consultation story shows, from today. */
const DAYS = 7;
/** Free times shown for one day (two rows). */
const TIMES = 8;

/** The type to show for a mode: the popular one, else the first. */
const typeOf = (types: BookableType[], mode: ConsultationMode) => {
  const list = types.filter((type) => type.mode === mode);
  return list.find((type) => type.popular) ?? list[0];
};

/**
 * The consultation story's other half: the coming week's free times, a day then a time, and one
 * button to review that time in the full booking calendar, where the topic can also be changed.
 */
export function ConsultDetails({ onBook }: { onBook: (initial: BookingInitial) => void }) {
  const { t } = useTranslation('home');
  const { t: journey } = useTranslation('journey');
  const f = useFormat();
  const headingId = useId();
  const cal = useCalendar();
  const [now] = useState(() => new Date());
  // In the home route's data; still a plain read, so a slow calendar never holds the home up.
  const calendar = useQuery(firstCalendarQuery(weekStart(cal.kind)));
  const [mode, setMode] = useState<ConsultationMode | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const [pick, setPick] = useState<string | null>(null);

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
    <section aria-labelledby={headingId} className={PANEL}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={headingId} className={`min-w-0 truncate ${LABEL}`}>
          {type?.title ?? t('guest.details.consult.title')}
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
            onClick={() => onBook(type ? { mode: type.mode, type: type.id } : {})}
            className={`flex size-11 items-center justify-center rounded-full bg-on-primary/10 hover:bg-on-primary/16 ${OUTLINE}`}
          >
            <QuizIcon name="calendar" size={19} />
          </button>
          {chosen && type && (
            <button
              type="button"
              aria-haspopup="dialog"
              onPointerEnter={preloadBooking}
              onFocus={preloadBooking}
              aria-label={t('guest.details.consult.book', {
                day: f.weekdayName(chosen.at),
                time: f.time(chosen.at),
              })}
              onClick={() => onBook({ mode: type.mode, type: type.id, at: chosen.at })}
              className="inline-flex min-h-11 items-center rounded-full bg-on-primary px-6 text-label font-extrabold text-hero shadow-[0_10px_24px_-10px_rgb(0_0_0/0.5)]"
            >
              {t('guest.details.consult.bookShort')}
            </button>
          )}
        </span>
      </div>
    </section>
  );
}
