import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { typeColor, type BookableType, type CalendarSlot } from '@/lib/applicant/booking';
import { useBookSlot } from '@/lib/applicant/useBookSlot';
import { useFormat } from '@/lib/i18n/useFormat';
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';

/** The chosen time's card, beside it on the calendar: what, when, how, the price, "book and pay". */
export function SlotCard({
  type,
  slot,
  onClose,
}: {
  type: BookableType;
  slot: CalendarSlot;
  onClose: () => void;
}) {
  const { t } = useTranslation('booking');
  const f = useFormat();
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const book = useBookSlot({
    booked: t('booked'),
    taken: t('taken'),
    error: t('error'),
  });
  const start = new Date(slot.at);
  const end = new Date(start.getTime() + type.minutes * 60_000);
  const toman = (amount: number) => t('toman', { amount: f.number(amount) });
  const price = (
    <>
      <span className="font-bold text-text">{toman(type.price)}</span>
      {type.full_price !== null && (
        <s className="text-caption text-text-2">{toman(type.full_price)}</s>
      )}
    </>
  );
  const when = (day: string) => t('when', { day, from: f.time(start), to: f.time(end) });
  const title = t('card', { title: type.title });
  const payment = (
    <Button
      disabled={book.pending}
      onClick={() => book.submit(type.id, slot.at)}
      className="max-lg:h-12 max-lg:w-full"
    >
      {t('pay')}
    </Button>
  );

  if (!desktop)
    return (
      <SlotDock label={title}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-label">
          <span className="font-bold">{type.title}</span>
          <span className="text-text-2">
            {type.mode === 'online' ? t('modes.online.title') : t('modes.in_person.location')}
          </span>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-label">
          <time dateTime={slot.at} className="text-text-2">
            {when(f.dateShort(start))}
          </time>
          <span className="flex flex-wrap items-baseline gap-x-2">{price}</span>
        </div>
        {payment}
      </SlotDock>
    );

  return (
    <section
      role="dialog"
      aria-label={title}
      className="flex flex-col gap-4 rounded-card-sm bg-surface p-5 shadow-[0_0_0_1px_var(--hair),0_24px_48px_rgb(27_16_32/0.22)]"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-1.5 size-4 flex-none rounded-[5px]"
          style={{ background: typeColor(type) }}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-base leading-7 font-bold">{type.title}</span>
          <span className="text-sm">{when(f.weekday(start))}</span>
          {f.gregorian(start) && (
            // The same day in the Gregorian calendar, kept left to right.
            <span className="text-xs text-text-2">{`\u2066${f.gregorian(start) ?? ''}\u2069`}</span>
          )}
        </span>
        <IconButton icon="close" aria-label={t('close')} onClick={onClose} />
      </div>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-[13px] text-text-2">
        <li className="flex items-center gap-2.5">
          <Icon name={type.mode === 'online' ? 'video' : 'building'} size={18} />
          {t(`modes.${type.mode}.detail`, { minutes: f.number(type.minutes) })}
        </li>
        <li className="flex items-center gap-2.5">
          <Icon name="card" size={18} />
          {price}
        </li>
        {slot.capacity > 1 && slot.left < slot.capacity && (
          <li className="flex items-center gap-2.5 font-bold text-warn">
            <Icon name="user" size={18} />
            {slot.left === 1
              ? t('lastSeat')
              : t('seatsLeft', { n: f.number(slot.left), of: f.number(slot.capacity) })}
          </li>
        )}
      </ul>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          {t('another')}
        </Button>
        {payment}
      </div>
    </section>
  );
}

function SlotDock({ label, children }: { label: string; children: ReactNode }) {
  const spacer = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<Element | null>(null);
  const attachSpacer = useCallback((space: HTMLDivElement | null) => {
    spacer.current = space;
    if (space) {
      // Keep the bar in the dialog's top layer, outside the padded scroller and calendar card.
      setHost(space.closest('dialog') ?? space.closest('[data-panel]') ?? document.body);
    }
  }, []);

  useLayoutEffect(() => {
    const space = spacer.current;
    const bar = dock.current;
    if (!space || !bar) return;

    // Reserve room after the calendar even when the summary wraps or the safe area changes.
    const measure = () => {
      space.style.height = `${String(bar.offsetHeight)}px`;
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [host]);

  const edge =
    host instanceof HTMLDialogElement
      ? 'bottom-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]'
      : 'bottom-[var(--panel-bottom,0px)] pb-3';

  return (
    <>
      <div ref={attachSpacer} aria-hidden="true" />
      {host &&
        createPortal(
          <div
            ref={dock}
            role="group"
            aria-label={label}
            className={`fixed inset-x-0 z-50 flex flex-col gap-2 border-t border-hair bg-surface [padding-inline:max(1rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-3 shadow-[var(--booking-dock-shadow)] ${edge}`}
          >
            {children}
          </div>,
          host,
        )}
    </>
  );
}
