import { queryOptions } from '@tanstack/react-query';
import { ApiError, api } from '@/lib/api/client';
import { APPLICANT_KEY } from '@/lib/applicant/approval';
import { ON_SERVER } from '@/lib/applicant/onServer';

/**
 * "Other services" (canvas V6 section 9): the wallet, the next webinar, the applicant's packages,
 * consultations and events, and the GPA calculator. Open to every account, with or without a
 * contract. Shapes: docs/backend-changes.md H36–H38 (detail pages: H42–H44).
 */

export interface Webinar {
  id: number;
  title: string;
  starts_at: string;
  /** Seats left; null when unlimited. */
  seats_left: number | null;
  /** Toman; 0 for a free webinar. */
  price: number;
  /** The early price ends then (the countdown); null without one. */
  discount_ends_at: string | null;
  registered: boolean;
}

export interface Package {
  id: number;
  /** A short tag on the thumbnail ("TOEFL", "WEB"). */
  tag: string;
  name: string;
  /** Written by the server: progress or purchase date. */
  meta: string;
  /** Where to watch or use it (main site). */
  url: string;
}

export interface Offer {
  name: string;
  /** Toman. */
  price: number;
  old_price: number | null;
  /** Written by the server ("30% off until 10 Aban"). */
  label: string;
  url: string;
}

export interface Consultation {
  id: number;
  title: string;
  starts_at: string;
}

export interface ServiceEvent {
  id: number;
  title: string;
  starts_at: string;
  online: boolean;
  /** `upcoming`: join link once it opens; `held`: its video, when published. */
  status: 'upcoming' | 'held';
  join_url: string | null;
  video_url: string | null;
  /** The event's page (main site). */
  url: string;
}

export interface GpaCourse {
  name: string;
  credits: number;
  /** Out of 20. */
  grade: number;
}

export interface ServicesData {
  /** Wallet credit, toman. */
  credit: number;
  webinar: Webinar | null;
  packages: Package[];
  offer: Offer | null;
  consultations: { upcoming: Consultation[]; total: number };
  events: ServiceEvent[];
  gpa: { courses: GpaCourse[]; result: number | null };
}

export const BASE = '/applicant/v1/services';

export const servicesQuery = queryOptions({
  queryKey: [...APPLICANT_KEY, 'services'],
  queryFn: ({ signal }) => api<ServicesData>(`${BASE}/`, { signal }),
  staleTime: 60_000,
});

export interface Lesson {
  id: number;
  title: string;
  minutes: number;
  /** Opens the lesson in the secure player (SpotPlayer) with the user's licence. */
  url: string;
}

export interface PackageDetail {
  id: number;
  tag: string;
  name: string;
  description: string;
  lessons: Lesson[];
  /** Where the user left off; null before the first lesson. */
  current_lesson: number | null;
  review: { text: string; submitted_at: string } | null;
  /** Toman of wallet credit for a review; null when the offer isn't running. */
  review_credit: number | null;
}

export interface EventDetail {
  id: number;
  kind: 'webinar' | 'event';
  title: string;
  starts_at: string;
  online: boolean;
  /** For in-person events. */
  location: string | null;
  description: string;
  registered: boolean;
  /** Set once the room opens (shortly before it starts). */
  join_url: string | null;
  /** Set once the recording is published. */
  video_url: string | null;
  invoice: { amount: number; paid_at: string | null } | null;
}

const orNull = async <T>(load: () => Promise<T>): Promise<T | null> => {
  try {
    return await load();
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
};

export const packageQuery = (id: number) =>
  queryOptions({
    queryKey: [...APPLICANT_KEY, 'services', 'package', id],
    queryFn: ({ signal }) =>
      orNull(() => api<PackageDetail>(`${BASE}/packages/${String(id)}/`, { signal })),
    staleTime: 60_000,
  });

export const eventQuery = (id: number) =>
  queryOptions({
    queryKey: [...APPLICANT_KEY, 'services', 'event', id],
    queryFn: ({ signal }) =>
      orNull(() => api<EventDetail>(`${BASE}/events/${String(id)}/`, { signal })),
    staleTime: 60_000,
  });

// region The academy's store (lang docs/academy.md)

export interface AcademyProduct {
  id: number;
  title: string;
  /** `video`: one film; `course`: lessons. */
  kind: 'video' | 'course';
  summary: string | null;
  /** The cover (absolute URL), or null. */
  image: string | null;
  /** Toman now (0: free), with a running discount applied. */
  price: number;
  old_price: number | null;
  discount_ends_at: string | null;
  /** Its lessons on the site (0 for a SpotPlayer course). */
  lessons: number;
  owned: boolean;
  /** The most bought lately («پرفروش‌ترین»). */
  bestseller: boolean;
  /** Its page on the main site. */
  url: string;
}

export interface AcademyEvent {
  id: number;
  title: string;
  starts_at: string;
  online: boolean;
  location: string | null;
  /** null: no limit. */
  seats_left: number | null;
  price: number;
  old_price: number | null;
  discount_ends_at: string | null;
  registered: boolean;
}

export const NOTIFY_TOPICS = ['language'] as const;
export type NotifyTopic = (typeof NOTIFY_TOPICS)[number];

export interface AcademyData {
  /** Wallet credit, toman. */
  credit: number;
  products: AcademyProduct[];
  events: AcademyEvent[];
  /** The topics the person asked to hear about («خبرم کن»). */
  notify: NotifyTopic[];
}

export const ACADEMY_BASE = '/applicant/v1/academy';

const NO_STORE: AcademyData = { credit: 0, products: [], events: [], notify: [] };

/** The store; an empty one while Django doesn't serve it (`ON_SERVER.academyStore`). */
export const academyQuery = queryOptions({
  queryKey: [...APPLICANT_KEY, 'academy'],
  queryFn: ({ signal }) =>
    ON_SERVER.academyStore
      ? api<AcademyData>(`${ACADEMY_BASE}/`, { signal })
      : Promise.resolve(NO_STORE),
  staleTime: 60_000,
});

// endregion
