import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { APPLICANT_KEY } from './approval';

/**
 * Things the applicant must or may do, whoever asks: the supervisor ("send your passport scan"),
 * the seller after a session, a survey, what a purchase leaves (a form), a due instalment. One list,
 * shown in the box on every page (components/applicant/activities). Shapes: docs/backend-changes.md
 * AC1–AC7.
 */

/** How it is done: the first four in the box itself, `form` and `pay` on their own page. */
export type ActivityKind = 'survey' | 'rating' | 'question' | 'upload' | 'form' | 'pay';
export type ActivitySource = 'supervisor' | 'seller' | 'consultant' | 'writer' | 'system';
/** `urgent` opens the box by itself (once a day); `quiet` ones wait in the list. */
export type ActivityLevel = 'blocking' | 'urgent' | 'normal' | 'quiet';

export interface Activity {
  id: number;
  kind: ActivityKind;
  source: ActivitySource;
  /** The person who asked; null for the system's own (a due instalment). */
  from: string | null;
  level: ActivityLevel;
  /** Can be put off ("later") but not dismissed. */
  required: boolean;
  /** Localized by the server (Accept-Language). */
  title: string;
  text: string;
  due_at: string | null;
  /** 0–100 for a form already started. */
  progress: number | null;
  /**
   * `survey`: the choices; `rating`: the top score; `upload`: accepted types; `form`, `pay`: the
   * panel path (`href`), or a page of the old site (`url`) for what the panel can't do yet, such
   * as a campaign's form after payment.
   */
  payload: {
    choices?: { value: string; label: string }[];
    max?: number;
    accept?: string[];
    href?: string;
    url?: string;
  };
}

export const BASE = '/applicant/v1/activities';

export const activitiesQuery = queryOptions({
  queryKey: [...APPLICANT_KEY, 'activities'],
  queryFn: async ({ signal }) => {
    const requestedAt = Date.now();
    const { results } = await api<{ results: Activity[] }>(`${BASE}/`, { signal });
    return { results, requestedAt };
  },
  select: ({ results }) => results,
  staleTime: 60_000,
});

/** Required first, then urgent, then by due date (none last). */
export function sortActivities(list: readonly Activity[]) {
  const due = (item: Activity) => (item.due_at ? Date.parse(item.due_at) : Infinity);
  return [...list].sort(
    (a, b) =>
      Number(b.required) - Number(a.required) ||
      Number(b.level === 'urgent') - Number(a.level === 'urgent') ||
      due(a) - due(b),
  );
}

export type ActivityResponse = { choice: string } | { score: number } | { text: string };
