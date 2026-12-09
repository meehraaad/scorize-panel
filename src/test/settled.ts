import { waitFor } from '@testing-library/react';
import { expect } from 'vitest';
import { queryClient } from '@/lib/api/queryClient';

/**
 * Waits until no query has been loading for `quietMs`, so requests that start after others (a
 * page's dependent data) have had their chance. Use it before counting requests or asserting that
 * something did NOT load: on a slow runner a page's own late requests are still starting when its
 * first text appears (docs/testing.md).
 */
export async function settled(quietMs = 300) {
  let quietSince = 0;
  await waitFor(() => {
    if (queryClient.isFetching() > 0) quietSince = 0;
    else quietSince ||= Date.now();
    expect(quietSince && Date.now() - quietSince).toBeGreaterThanOrEqual(quietMs);
  });
}
