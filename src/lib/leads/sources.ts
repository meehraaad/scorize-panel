import { queryOptions, useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { salesSourcesQuery, type LeadSourceRow } from './api';

/**
 * Keeping lead sources (Django `api/marketing/v1/sources.py`), for the marketing team
 * (`/marketing/v1/sources`) and the sales manager (`/sales/v1/manager/sources`, the same views):
 * add, rename, archive and delete the team's own, and rename the system's (a blank name brings
 * the default back; which leads a system source covers never changes). Deleting one that leads
 * use archives it instead, so those leads keep its name.
 */
export interface SourcesEndpoint {
  /** The list's address without the trailing slash, e.g. `/sales/v1/manager/sources`. */
  base: string;
  key: QueryKey;
}

export const SALES_MANAGER_SOURCES: SourcesEndpoint = {
  base: '/sales/v1/manager/sources',
  key: ['sales', 'manager', 'sources'],
};

export const sourcesListQuery = ({ base, key }: SourcesEndpoint) =>
  queryOptions({
    queryKey: key,
    queryFn: ({ signal }) => api<LeadSourceRow[]>(`${base}/`, { signal }),
  });

/** The sales manager's settings page («منبع‌های لید»). */
export const managerSourcesQuery = sourcesListQuery(SALES_MANAGER_SOURCES);

/** A change renames leads everywhere: the list, the sales panel's names and its lead rows. */
function useRefresh({ key }: SourcesEndpoint) {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: key }),
      client.invalidateQueries({ queryKey: salesSourcesQuery.queryKey }),
      client.invalidateQueries({ queryKey: ['sales'] }),
    ]);
}

export function useAddSource(endpoint: SourcesEndpoint) {
  const refresh = useRefresh(endpoint);
  return useMutation({
    mutationFn: (name: string) =>
      api<LeadSourceRow>(`${endpoint.base}/`, { method: 'POST', body: { name } }),
    onSuccess: refresh,
  });
}

export function useEditSource(endpoint: SourcesEndpoint) {
  const refresh = useRefresh(endpoint);
  return useMutation({
    mutationFn: ({ id, ...body }: { id: number; name?: string; active?: boolean }) =>
      api<LeadSourceRow>(`${endpoint.base}/${String(id)}/`, { method: 'PATCH', body }),
    onSuccess: refresh,
  });
}

/** Resolves to the archived row when leads use the source, or null when it was deleted. */
export function useDeleteSource(endpoint: SourcesEndpoint) {
  const refresh = useRefresh(endpoint);
  return useMutation({
    mutationFn: (id: number) =>
      api<LeadSourceRow | null>(`${endpoint.base}/${String(id)}/`, { method: 'DELETE' }),
    onSuccess: refresh,
  });
}

/** Renames a system source by its code; `''` brings its default name back. */
export function useRenameSystemSource(endpoint: SourcesEndpoint) {
  const refresh = useRefresh(endpoint);
  return useMutation({
    mutationFn: ({ code, name }: { code: string; name: string }) =>
      api<LeadSourceRow>(`${endpoint.base}/system/${code}/`, { method: 'PATCH', body: { name } }),
    onSuccess: refresh,
  });
}
