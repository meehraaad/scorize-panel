import type { WritingOffer } from '@/lib/applicant/writingOffers';
import type { ServicesData } from '../api';

/** The store's chips: one shelf each (`?shelf=`), «همه» shows them all. */
export const SHELVES = [
  'all',
  'consult',
  'self',
  'writing',
  'courses',
  'events',
  'language',
] as const;
export type ShelfId = (typeof SHELVES)[number];

export const shelfOf = (value: string | null): ShelfId =>
  SHELVES.find((shelf) => shelf === value) ?? 'all';

/** What the person has under way and behind: courses, writing orders, events and sessions. */
export function mineOf(services: ServicesData, offers: WritingOffer[]) {
  const orders = offers.filter((offer) => offer.order?.paid);
  return {
    next: services.consultations.upcoming[0] ?? null,
    bookings: services.consultations.total,
    packages: services.packages,
    writing: orders.filter((offer) => offer.order?.step !== 'ready'),
    written: orders.filter((offer) => offer.order?.step === 'ready'),
    upcoming: services.events.filter((event) => event.status === 'upcoming'),
    held: services.events.filter((event) => event.status === 'held'),
  };
}

/** How many things «خریدهای من» holds (the tab's count). */
export const mineCount = (mine: ReturnType<typeof mineOf>) =>
  mine.packages.length +
  mine.writing.length +
  mine.written.length +
  mine.upcoming.length +
  mine.held.length +
  mine.bookings;
