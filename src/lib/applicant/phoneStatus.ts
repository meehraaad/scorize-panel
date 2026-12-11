import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { APPLICANT_KEY } from './approval';

export interface PhoneStatus {
  open_now: boolean;
  /** When the line next closes or opens, in ISO 8601 with an offset. */
  changes_at: string | null;
}

export const phoneStatusQuery = queryOptions({
  queryKey: [...APPLICANT_KEY, 'phone-status'],
  queryFn: ({ signal }) => api<PhoneStatus>('/applicant/v1/phone-status/', { signal }),
  refetchInterval: 30_000,
  meta: { persist: false },
});
