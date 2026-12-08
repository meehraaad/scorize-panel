import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { SUPERVISOR_API, SUPERVISOR_KEY } from './common';

/**
 * Sets how many open services one person of the team should carry (PATCH
 * manager/team/<id>/capacity/; null clears it). The report and the team page read it.
 */
export function useSetCapacity() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ person, capacity }: { person: number; capacity: number | null }) =>
      api<{ capacity: number | null }>(
        `${SUPERVISOR_API}/manager/team/${String(person)}/capacity/`,
        { method: 'PATCH', body: { capacity } },
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: [...SUPERVISOR_KEY, 'manager'] }),
  });
}
