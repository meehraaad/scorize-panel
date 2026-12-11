import { queryOptions } from '@tanstack/react-query';
import { activitiesQuery } from '@/lib/applicant/activities';

export const activityBoxQuery = queryOptions({
  ...activitiesQuery,
  refetchInterval: ({ state }) => {
    if (!state.data || state.fetchStatus !== 'idle') return false;

    // Let Django recheck the payment at its deadline, including any extension since the last fetch.
    // A request sent before the deadline can still return the old list after it.
    const lastCheckedAt = Math.max(state.data.requestedAt, state.errorUpdatedAt);
    let nextDeadline = Infinity;
    for (const activity of state.data.results) {
      if (activity.kind !== 'pay' || !activity.due_at) continue;
      const deadline = Date.parse(activity.due_at);
      if (deadline >= lastCheckedAt && deadline < nextDeadline) nextDeadline = deadline;
    }

    if (!Number.isFinite(nextDeadline)) return false;
    // Date.parse rounds Django's sub-millisecond deadlines down.
    return Math.max(1, Math.min(nextDeadline - Date.now() + 1, 2_147_483_647));
  },
  refetchIntervalInBackground: true,
});
