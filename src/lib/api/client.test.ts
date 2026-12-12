import { afterEach, describe, expect, it, vi } from 'vitest';
import { NetworkError, REQUEST_TIMEOUT_MS, request, uploadApi } from './client';

/** fetch that never answers, only rejects when its signal aborts. */
function hangingFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(init.signal?.reason as Error);
        });
      }),
  );
}

describe('request', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects malformed success bodies for both transports', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(new Response('{"partial":')),
    );
    await expect(request('/api/broken/')).rejects.toBeInstanceOf(SyntaxError);
    await expect(uploadApi('/broken/', new FormData())).rejects.toBeInstanceOf(SyntaxError);
  });

  it.each([200, 202] as const)(
    'accepts empty %i only when declared by the action',
    async (status) => {
      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status }))
        .mockResolvedValueOnce(new Response(null, { status }))
        .mockResolvedValueOnce(new Response('{', { status }));
      const options = { emptyStatus: status };
      expect((await request('/action/', options)).data).toBeNull();
      await expect(request('/required/')).rejects.toBeInstanceOf(SyntaxError);
      await expect(request('/action/', options)).rejects.toBeInstanceOf(SyntaxError);
    },
  );

  it('preserves empty creation responses and non-JSON HTTP errors', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 201 }))
      .mockResolvedValueOnce(new Response('Bad gateway', { status: 502 }));
    expect((await request('/api/create/')).data).toBeNull();
    expect(await request('/api/error/')).toMatchObject({ ok: false, status: 502, data: null });
  });

  it('rejects when the response stream fails after headers arrive', async () => {
    const response = new Response();
    vi.spyOn(response, 'text').mockRejectedValue(new DOMException('timeout', 'TimeoutError'));
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response);
    await expect(request('/api/slow/')).rejects.toBeInstanceOf(NetworkError);
  });

  it('turns a request that hangs into a NetworkError', async () => {
    const timeout = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeout.signal);
    hangingFetch();
    const pending = request('/api/slow/');
    timeout.abort(new DOMException('timed out', 'TimeoutError'));
    await expect(pending).rejects.toBeInstanceOf(NetworkError);
  });

  it('gives uploads extra time for their size', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    document.cookie = 'csrftoken=test';
    const body = new FormData();
    body.append('file', new Blob([new Uint8Array(3_200_000)]), 'scan.pdf');
    body.append('note', 'x');
    await request('/api/upload/', { method: 'POST', body });
    await request('/api/plain/', { method: 'POST', body: { a: 1 } });
    expect(timeout).toHaveBeenNthCalledWith(1, REQUEST_TIMEOUT_MS + 100_000);
    expect(timeout).toHaveBeenNthCalledWith(2, REQUEST_TIMEOUT_MS);
    document.cookie = 'csrftoken=; max-age=0';
  });

  it('waits longer when a call asks for it', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    document.cookie = 'csrftoken=test';
    await request('/api/slow-server/', { method: 'POST', body: {}, timeoutMs: 60_000 });
    expect(timeout).toHaveBeenLastCalledWith(60_000);
    document.cookie = 'csrftoken=; max-age=0';
  });

  it('passes a caller cancel through unchanged', async () => {
    hangingFetch();
    const caller = new AbortController();
    const pending = request('/api/slow/', { signal: caller.signal });
    caller.abort();
    await expect(pending).rejects.not.toBeInstanceOf(NetworkError);
  });
});
