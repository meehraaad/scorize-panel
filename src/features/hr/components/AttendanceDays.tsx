import { useTranslation } from 'react-i18next';
import { addDays, toCalendar } from '@/lib/calendar';
import { useFormat } from '@/lib/i18n/useFormat';
import { dayOf } from '../format';
import type { AttendanceDay } from '../profileApi';

type DayStatus = AttendanceDay['status'] | 'off' | 'future';

/** A day's square (canvas «این هفته», «حضور آذر»): plum on time, gold late, red absent, grey off. */
const DAY_TONE: Record<DayStatus, string> = {
  present: 'bg-primary',
  late: 'bg-warn',
  absent: 'bg-danger',
  pending: 'border-2 border-dashed border-text-3 bg-transparent',
  off: 'bg-hair',
  future: 'border border-hair bg-transparent',
};

const LEGEND: readonly DayStatus[] = ['present', 'late', 'absent', 'off'];

const iso = (day: Date) =>
  `${String(day.getFullYear())}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;

/**
 * Each day of the range: a square in its colour over its weekday (a week) or, for a month, a
 * Saturday-first calendar with the days still to come left empty. A past day Django doesn't list
 * is a day off.
 */
export function AttendanceDays({
  first,
  last,
  days,
  calendar = false,
}: {
  first: string;
  last: string;
  days: AttendanceDay[];
  /** A month as a calendar (weekday heads, the first day under its weekday, a legend). */
  calendar?: boolean;
}) {
  const { t, i18n } = useTranslation('hr');
  const f = useFormat();
  const byDate = new Map(days.map((day) => [day.date, day]));
  const today = iso(new Date());
  const all: Date[] = [];
  for (let day = dayOf(first); day <= dayOf(last) && all.length < 62; day = addDays(day, 1))
    all.push(day);
  const week = !calendar && all.length <= 7;
  const locale = i18n.language === 'fa' ? 'fa-IR' : 'en-GB';
  const narrow = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
  // Saturday first: JS counts Sunday as 0
  const lead = calendar && all[0] ? (all[0].getDay() + 1) % 7 : 0;
  const heads = calendar
    ? Array.from({ length: 7 }, (_, index) => narrow.format(addDays(dayOf('2026-12-05'), index)))
    : [];
  return (
    <div className="flex flex-col gap-2">
      {calendar && (
        <div
          aria-hidden="true"
          className="grid grid-cols-7 gap-1.5 text-center text-caption text-text-2"
        >
          {heads.map((head, index) => (
            <span key={index}>{head}</span>
          ))}
        </div>
      )}
      <ol aria-label={t('overview.days')} className="m-0 grid list-none grid-cols-7 gap-2 p-0">
        {Array.from({ length: lead }, (_, index) => (
          <li key={`lead-${String(index)}`} aria-hidden="true" />
        ))}
        {all.map((day) => {
          const key = iso(day);
          const found = byDate.get(key);
          const status: DayStatus = found?.status ?? (key > today ? 'future' : 'off');
          return (
            <li
              key={key}
              className="flex flex-col items-center gap-1"
              aria-label={`${f.date(day)}: ${t(`overview.day.${status}`)}${
                found && found.hours > 0
                  ? ` · ${t('profile.hours', { n: f.number(found.hours) })}`
                  : ''
              }`}
            >
              {calendar ? (
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-full items-center justify-center rounded-lg text-caption font-semibold tabular-nums ${DAY_TONE[status]} ${
                    status === 'present' || status === 'late' || status === 'absent'
                      ? 'text-on-primary'
                      : 'text-text-2'
                  }`}
                >
                  {f.number(toCalendar(day, 'persian').day)}
                </span>
              ) : (
                <>
                  <span
                    aria-hidden="true"
                    className={`h-12 w-full rounded-xl lg:h-14 ${DAY_TONE[status]}`}
                  />
                  <span aria-hidden="true" className="text-caption text-text-2">
                    {week ? narrow.format(day) : f.number(toCalendar(day, 'persian').day)}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ol>
      {calendar ? (
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-caption text-text-2">
          {LEGEND.map((status) => (
            <li key={status} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={`size-3 rounded ${DAY_TONE[status]}`} />
              {t(`overview.day.${status}`)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-caption text-text-2">{t('overview.legend')}</p>
      )}
    </div>
  );
}
