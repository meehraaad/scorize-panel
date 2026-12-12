import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A fresh app instance, as after a reload of the tab (sessionStorage survives it). */
async function reload() {
  vi.resetModules();
  const persist = await import('./persist');
  const { queryClient } = await import('./queryClient');
  persist.startCachePersistence();
  return { ...persist, queryClient };
}

describe('query cache kept across a reload of the tab', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('restores the answers for the same user, never the session itself', async () => {
    const first = await reload();
    first.restoreCacheFor(7);
    first.queryClient.setQueryData(['applicant', 'overview'], { stage: 'applying' });
    first.queryClient.setQueryData(['session'], { id: 7 });
    vi.advanceTimersByTime(1500);
    expect(sessionStorage.getItem('scorize.cache')).not.toContain('"session"');

    const second = await reload();
    second.restoreCacheFor(7);
    expect(second.queryClient.getQueryData(['applicant', 'overview'])).toEqual({
      stage: 'applying',
    });
    expect(second.queryClient.getQueryData(['session'])).toBeUndefined();
  });

  it('never saves, nor puts back, a setup popup’s bank messages', async () => {
    const marker = 'SYNTHETIC-BANK-SMS';
    const key = ['finance', 'devices', 'setup', 2];
    const first = await reload();
    first.restoreCacheFor(7);
    first.queryClient.setQueryData(['applicant', 'overview'], { stage: 'applying' });
    first.queryClient.setQueryData(key, { samples: { in: marker } });
    vi.advanceTimersByTime(1500);
    expect(sessionStorage.getItem('scorize.cache')).not.toContain(marker);

    // A copy saved before this rule: the sample is not restored.
    const old = JSON.parse(sessionStorage.getItem('scorize.cache') ?? '{}') as {
      state: { queries: unknown[] };
    };
    old.state.queries.push({
      queryKey: key,
      queryHash: JSON.stringify(key),
      state: { data: { samples: { in: marker } }, status: 'success', dataUpdatedAt: Date.now() },
    });
    sessionStorage.setItem('scorize.cache', JSON.stringify(old));
    const second = await reload();
    second.restoreCacheFor(7);
    expect(second.queryClient.getQueryData(key)).toBeUndefined();
    expect(second.queryClient.getQueryData(['applicant', 'overview'])).toEqual({
      stage: 'applying',
    });
  });

  it('never saves or restores paused mutations with private variables', async () => {
    const marker = 'SYNTHETIC-PAYROLL-PASSWORD';
    const first = await reload();
    first.restoreCacheFor(7);
    const mutation = first.queryClient.getMutationCache().build(
      first.queryClient,
      { mutationKey: ['me', 'unlock'] },
      {
        status: 'pending',
        isPaused: true,
        variables: { password: marker },
        submittedAt: Date.now(),
        error: null,
        failureCount: 0,
        failureReason: null,
        data: undefined,
        context: undefined,
      },
    );
    first.queryClient.setQueryData(['applicant', 'overview'], { stage: 'applying' });
    vi.advanceTimersByTime(1500);
    const raw = sessionStorage.getItem('scorize.cache') ?? '';
    expect(raw).toContain('applying');
    expect(raw).not.toContain(marker);

    const legacy = JSON.parse(raw) as { state: { mutations: unknown[] } };
    legacy.state.mutations.push({
      mutationKey: mutation.options.mutationKey,
      state: mutation.state,
    });
    sessionStorage.setItem('scorize.cache', JSON.stringify(legacy));

    const second = await reload();
    second.restoreCacheFor(7);
    expect(second.queryClient.getMutationCache().getAll()).toEqual([]);
    expect(sessionStorage.getItem('scorize.cache')).not.toContain(marker);
    expect(second.queryClient.getQueryData(['applicant', 'overview'])).toEqual({
      stage: 'applying',
    });
  });

  it('never saves HR files, pay or «من» answers', async () => {
    const marker = 'IR820540102680020817909002';
    const first = await reload();
    first.restoreCacheFor(7);
    first.queryClient.setQueryData(['applicant', 'overview'], { stage: 'applying' });
    first.queryClient.setQueryData(['hr', 'file', 5], { personal: { iban: marker } });
    first.queryClient.setQueryData(['hr', 'pay', 'payroll', 1405, 8], { total: marker });
    first.queryClient.setQueryData(['me', 'onboarding'], { answers: { iban: marker } });
    vi.advanceTimersByTime(1500);
    const saved = sessionStorage.getItem('scorize.cache') ?? '';
    expect(saved).toContain('applying');
    expect(saved).not.toContain(marker);
  });

  it('never shows one account’s answers to another', async () => {
    const first = await reload();
    first.restoreCacheFor(7);
    first.queryClient.setQueryData(['applicant', 'overview'], { stage: 'applying' });
    vi.advanceTimersByTime(1500);

    const second = await reload();
    second.queryClient.setQueryData(['session'], { id: 8 });
    expect(sessionStorage.getItem('scorize.cache')).toBeNull();
    expect(second.queryClient.getQueryData(['applicant', 'overview'])).toBeUndefined();
  });

  it('keeps the snapshot through a network error and removes it on confirmed sign-out', async () => {
    const first = await reload();
    first.restoreCacheFor(7);
    first.queryClient.setQueryData(['account', 'details'], { name: 'previous owner' });
    vi.advanceTimersByTime(1500);

    const second = await reload();
    await expect(
      second.queryClient.query({
        queryKey: ['session'],
        queryFn: () => Promise.reject(new Error('offline')),
        retry: false,
      }),
    ).rejects.toThrow('offline');
    expect(sessionStorage.getItem('scorize.cache')).toContain('previous owner');
    second.queryClient.setQueryData(['session'], null);
    expect(sessionStorage.getItem('scorize.cache')).toBeNull();
    second.restoreCacheFor(7);
    expect(second.queryClient.getQueryData(['account', 'details'])).toBeUndefined();
  });

  it('drops live data before changing the cache owner', async () => {
    const tab = await reload();
    tab.restoreCacheFor(7);
    tab.queryClient.setQueryData(['account', 'details'], { name: 'previous owner' });
    tab.restoreCacheFor(8);
    tab.queryClient.setQueryData(['account', 'unread'], 3);
    vi.advanceTimersByTime(1500);
    expect(tab.queryClient.getQueryData(['account', 'details'])).toBeUndefined();
    expect(sessionStorage.getItem('scorize.cache')).not.toContain('previous owner');
  });

  it('clears private reads and resets the UI on a background session switch', async () => {
    vi.resetModules();
    const cache = await import('./persist');
    const { queryClient } = await import('./queryClient');
    const reset = vi.fn();
    cache.startCachePersistence(reset);
    cache.restoreCacheFor(7);
    const signal = vi.fn();
    const read = queryClient
      .query({
        queryKey: ['account', 'details'],
        queryFn: ({ signal: abort }) => new Promise(() => abort.addEventListener('abort', signal)),
      })
      .catch(() => undefined);
    queryClient.setQueryData(['session'], { id: 8 });
    await read;
    expect(signal).toHaveBeenCalledOnce();
    expect(reset).toHaveBeenCalledOnce();
    expect(queryClient.getQueryData(['session'])).toEqual({ id: 8 });
    expect(sessionStorage.getItem('scorize.cache')).toBeNull();
  });

  it('logout wipes it', async () => {
    const first = await reload();
    first.restoreCacheFor(7);
    first.queryClient.setQueryData(['applicant', 'overview'], { stage: 'applying' });
    vi.advanceTimersByTime(1500);
    first.clearPersistedCache();
    expect(sessionStorage.getItem('scorize.cache')).toBeNull();

    const second = await reload();
    second.restoreCacheFor(7);
    expect(second.queryClient.getQueryData(['applicant', 'overview'])).toBeUndefined();
  });
});
