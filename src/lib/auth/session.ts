import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { ApiError, api } from '@/lib/api/client';
import type { Role } from './roles';

interface Permission {
  codename: string;
}

/** Subset of Django's WhoAmISerializer (api/user_profile/auth/serializers/v1.py) the panel uses. */
export interface SessionUser {
  id: number;
  first_name: string;
  last_name: string;
  email: string | null;
  phone_number: string | null;
  /** SupportStaff (BDSupportStaffSerializer); null for customers and applicants. */
  staff: {
    id: number;
    full_name: string;
    team: number | null;
    is_active: boolean;
    /** Their own new-hire form, while open (OB5; absent until shipped). */
    onboarding?: 'draft' | 'returned' | 'submitted' | null;
    /** Withdrawals of the accounts they hold waiting for their answer (finance; absent until shipped). */
    explanations?: number;
    /** Cash handovers to them waiting for them to accept (finance; absent until shipped). */
    handovers?: number;
  } | null;
  is_superuser: boolean;
  /** Direct user permissions. */
  permissions: Permission[];
  /** Permissions inherited from the user's groups. */
  group_permissions: { name: string; permissions: Permission[] }[];
  /** The user's own applicant file; null without one (R1). */
  applicant: {
    contract_status: 'active' | 'ended';
    accepted_the_terms: boolean;
    has_admission_features: boolean;
    has_visa_features: boolean;
    has_writing_features: boolean;
  } | null;
  /** Supervises a country's applicants (User.is_user_country_supervisor, R2). */
  is_country_supervisor: boolean;
  /** Older Django versions do not advertise the Executive Panel API. */
  executive_panel?: boolean;
  /** Django serves the expanded Executive Customers list (EC1–EC3). */
  executive_customers?: boolean;
  /** The panel opened last (or the one pinned with `always`), and what opens after login (R6). */
  last_workspace: Role | null;
  workspace_mode: 'last' | 'always' | 'ask';
}

/** In-app path of the login page (the router adds the /panel base). */
export const LOGIN_PATH = '/login';

/** Where to land after login when no `next` was given: the router sends the user to their panel. */
export const START_PATH = '/start';

/**
 * The current user, or `null` when nobody is logged in.
 * Same URL index.html preloads, so on first load this request is usually already in flight.
 */
export const sessionQuery = queryOptions({
  queryKey: ['session'],
  queryFn: async ({ signal, client }): Promise<SessionUser | null> => {
    try {
      // `lean=1`: without the old site's purchase counts and GPA (two counts and a write per load);
      // the panel reads them elsewhere. index.html preloads this same URL.
      return await api<SessionUser>('/profile/auth/v1/whoami/?lean=1', { signal });
    } catch (error) {
      // DRF session auth answers 403 (not 401) when nobody is logged in.
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null;
      // Rate-limited: says nothing about the session. Keep the user we know instead of swapping
      // the whole panel for the error page (a busy minute of polling tabs can reach the limit).
      if (error instanceof ApiError && error.status === 429) {
        const known = client.getQueryData<SessionUser | null>(['session']);
        if (known) return known;
      }
      throw error;
    }
  },
  staleTime: 5 * 60_000,
  // The workspace frame observes identity passively for the lifetime of this app.
  gcTime: Infinity,
});

export function useSession() {
  return useSuspenseQuery(sessionQuery).data;
}

/** For pages inside the authenticated area, where the router guarantees a user. */
export function useUser(): SessionUser {
  const user = useSession();
  if (!user) throw new Error('useUser() used outside the authenticated area');
  return user;
}

/** `/login?next=<current URL>` so the user comes back here after logging in. */
export function loginHref(nextPath: string) {
  return `${LOGIN_PATH}?next=${encodeURIComponent(nextPath)}`;
}
