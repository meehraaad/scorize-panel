import { queryOptions, type InfiniteData } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api/client';
import {
  messagesQuery,
  ticketsQuery,
  type MessagePage,
  type TicketsEndpoint,
  type TicketsOverview,
} from '@/lib/tickets/api';

/** Replace the overlap with Django's current rows, retaining the already loaded history.
 * A full page of unseen arrivals leaves a gap. Restart pagination there instead of hiding it. */
export function mergeLatest(
  old: InfiniteData<MessagePage> | undefined,
  latest: MessagePage,
): InfiniteData<MessagePage> {
  const [first, ...older] = old?.pages ?? [];
  const start = latest.messages[0]?.id;
  const overlap = first?.messages.findIndex((message) => message.id === start) ?? -1;
  if (!latest.has_more || !old || !first || overlap < 0)
    return { pages: [latest], pageParams: [null] };
  const messages = [...first.messages.slice(0, overlap), ...latest.messages];
  return { ...old, pages: [{ ...first, messages }, ...older] };
}

/** The staff overview includes the active thread's newest page in the same round trip. */
export function liveTicketsQuery(endpoint: TicketsEndpoint, wanted: string) {
  return queryOptions({
    queryKey: ticketsQuery(endpoint).queryKey,
    staleTime: 30_000,
    queryFn: async ({ client, signal }): Promise<TicketsOverview | null> => {
      try {
        const { messages, ...overview } = await api<TicketsOverview>(
          `${endpoint.api}/?thread=${encodeURIComponent(wanted)}`,
          { signal },
        );
        if (messages && !signal.aborted) {
          const { thread, ...latest } = messages;
          const key = messagesQuery(endpoint, thread).queryKey;
          // Don't race an older-page fetch. The next poll will pick up new arrivals.
          if (client.getQueryState(key)?.fetchStatus !== 'fetching')
            client.setQueryData(key, (old) => mergeLatest(old, latest));
        }
        return overview;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  });
}
