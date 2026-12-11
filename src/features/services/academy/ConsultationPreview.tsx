import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from '@/components/ui/Icon';
import { addDays, toValue } from '@/lib/calendar';
import { useFormat } from '@/lib/i18n/useFormat';
import { useAcademyCalendar } from './useStore';

const BOOKING_PAGE = '/consultations/book';
const PREVIEW_DAYS = 7;

export function ConsultationPreview({ className = '' }: { className?: string }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  const heading = useId();
  const calendar = useAcademyCalendar();
  const now = new Date();
  const days = Array.from({ length: PREVIEW_DAYS }, (_, offset) => addDays(now, offset));
  const types = new Map(calendar.data?.types.map((type) => [type.id, type]));
  const futureSlots = (calendar.data?.slots ?? [])
    .filter((slot) => slot.left > 0 && Date.parse(slot.at) > now.getTime() && types.has(slot.type))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const firstSlotByDay = new Map<string, (typeof futureSlots)[number]>();
  for (const slot of futureSlots) {
    const day = toValue(new Date(slot.at), false);
    if (!firstSlotByDay.has(day)) firstSlotByDay.set(day, slot);
  }
  const hasOpenings = days.some((date) => firstSlotByDay.has(toValue(date, false)));
  const status = calendar.isPending
    ? t('store.consult.loading')
    : !calendar.data
      ? t('store.consult.unavailable')
      : !hasOpenings
        ? t('store.consult.noOpenings')
        : null;

  return (
    <section
      aria-labelledby={heading}
      className={`flex min-w-0 flex-col justify-center gap-2 p-3.5 text-text lg:max-w-xl lg:gap-3 lg:p-6 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-canvas text-text-2">
            <Icon name="calendar" size={18} />
          </span>
          <div className="min-w-0">
            <h2 id={heading} className="text-lead leading-tight font-semibold">
              {t('store.consult.title')}
            </h2>
            <p className="mt-0.5 text-caption text-text-2">{t('store.consult.week')}</p>
          </div>
        </div>
        <Link
          to={BOOKING_PAGE}
          className="flex min-h-tap shrink-0 items-center gap-1 rounded-lg px-2 text-caption font-semibold text-text transition-colors hover:bg-canvas focus-visible:outline-focus"
        >
          {t('store.consult.allTimes')}
          <Icon name="chevronEnd" size={14} className="text-text-2" />
        </Link>
      </div>

      <ul className="grid grid-cols-7 gap-1 border-t border-hair pt-2">
        {days.map((date) => {
          const key = toValue(date, false);
          const slot = firstSlotByDay.get(key);
          const mode = slot && types.get(slot.type)?.mode;
          const available = Boolean(mode);
          const label = f.weekday(date);
          const dayCell = (
            <>
              <span className="text-caption leading-none text-text-2">{f.weekdayNarrow(date)}</span>
              <span
                className={`flex size-7 items-center justify-center rounded-full text-body leading-none font-semibold tabular-nums ${
                  available
                    ? 'bg-tint/70 text-academy-wine transition-colors group-hover:bg-tint'
                    : 'text-text-2'
                }`}
              >
                {f.dayMonth(date).day}
              </span>
            </>
          );

          return (
            <li key={key} className="min-w-0">
              {slot && mode ? (
                <Link
                  to={{
                    pathname: BOOKING_PAGE,
                    search: new URLSearchParams({
                      mode,
                      type: String(slot.type),
                      at: slot.at,
                    }).toString(),
                  }}
                  aria-label={t('store.consult.openDate', { date: label })}
                  className="group flex min-h-tap flex-col items-center justify-center gap-0.5 rounded-lg focus-visible:outline-focus"
                >
                  {dayCell}
                </Link>
              ) : (
                <time
                  dateTime={key}
                  aria-label={
                    calendar.data ? t('store.consult.closedDate', { date: label }) : label
                  }
                  className="flex min-h-tap flex-col items-center justify-center gap-0.5"
                >
                  {dayCell}
                </time>
              )}
            </li>
          );
        })}
      </ul>
      {status && (
        <p role="status" className="text-caption text-text-2">
          {status}
        </p>
      )}
    </section>
  );
}
