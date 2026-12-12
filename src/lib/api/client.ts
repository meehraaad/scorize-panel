import i18n from '@/lib/i18n';
import { ensureCsrfCookie } from './csrf';
import { readCookie } from './cookies';

/**
 * Thin fetch wrapper for Django on the same origin.
 * - Auth is the Django session cookie (HttpOnly; no tokens in JS or storage).
 * - Unsafe methods send Django's CSRF token, fetching the cookie first if the browser has none.
 * - Accept-Language follows the panel language, so server messages match the UI.
 */

export const API_BASE = '/api';

/**
 * A request that hangs this long fails as a NetworkError, so a stalled mobile connection shows
 * "check your internet" instead of a button that spins forever.
 */
export const REQUEST_TIMEOUT_MS = 20_000;

/**
 * Uploads get extra time for their size, at a slow mobile upload rate (~256 kbit/s), so a 10 MB
 * file has about 5.5 minutes instead of being cut off at 20 s.
 */
const SLOW_UPLOAD_BYTES_PER_MS = 32;

function timeoutFor(body: unknown, base = REQUEST_TIMEOUT_MS) {
  if (!(body instanceof FormData)) return base;
  let bytes = 0;
  for (const value of body.values()) if (value instanceof Blob) bytes += value.size;
  return base + Math.ceil(bytes / SLOW_UPLOAD_BYTES_PER_MS);
}

/** Photos from this size up are made lighter before they are sent (`shrinkImages.ts`). */
export const SHRINK_FROM_BYTES = 300 * 1024;

const worthShrinking = (value: FormDataEntryValue): value is File =>
  value instanceof File &&
  (value.type === 'image/jpeg' || value.type === 'image/png') &&
  value.size >= SHRINK_FROM_BYTES;

/** The form with its big photos made lighter. The code that does it loads only when one is there. */
async function lighter(body: FormData): Promise<FormData> {
  if (!Array.from(body.values()).some(worthShrinking)) return body;
  const { shrinkImages } = await import('./shrinkImages');
  return shrinkImages(body, worthShrinking);
}

/** Django answered with an error status. */
/** The answer's request ID (Django `X-Request-ID`, scorize docs/request-ids.md): the support code on error screens. */
export const REQUEST_ID_HEADER = 'X-Request-ID';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
    /** Finds this request in the server's logs; null when the answer had none. */
    readonly requestId: string | null = null,
    /** Seconds to wait before asking again (`Retry-After`, sent with 429); null without one. */
    readonly retryAfter: number | null = null,
  ) {
    super(`HTTP ${status}`);
    this.name = 'ApiError';
  }
}

/** The request never reached Django, or got no answer in time (offline, DNS, timeout, blocked). */
export class NetworkError extends Error {
  constructor(cause: unknown) {
    super('Network request failed', { cause });
    this.name = 'NetworkError';
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  method?: Method;
  /** Additional success status for actions where Django may omit the body. */
  emptyStatus?: 200 | 202;
  body?: unknown;
  signal?: AbortSignal | undefined;
  /** Extra headers (an `Idempotency-Key`). */
  headers?: Record<string, string>;
  /**
   * How long to wait before a NetworkError, instead of REQUEST_TIMEOUT_MS: for the few calls the
   * server answers only after another server has (a new mailbox over SSH, scorize docs/mail-servers.md).
   */
  timeoutMs?: number;
}

export interface RawResponse {
  ok: boolean;
  status: number;
  data: unknown;
  requestId: string | null;
  retryAfter: number | null;
}

function responseData(
  status: number,
  text: string,
  emptyStatus?: RequestOptions['emptyStatus'],
): unknown {
  if (status === 204 || status === 205 || (!text && (status === 201 || status === emptyStatus)))
    return null;
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    // Preserve the status and request ID on a non-JSON error page.
    if (status < 200 || status >= 300) return null;
    throw error;
  }
}

/** Sends a request and returns status + parsed JSON without throwing on HTTP errors. */
export async function request(
  url: string,
  {
    method = 'GET',
    body: sent,
    signal,
    headers: extra,
    timeoutMs,
    emptyStatus,
  }: RequestOptions = {},
): Promise<RawResponse> {
  const body = sent instanceof FormData ? await lighter(sent) : sent;
  const headers = new Headers({
    ...extra,
    Accept: 'application/json',
    'Accept-Language': i18n.language,
  });
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers.set('Content-Type', 'application/json');
  const timeout = AbortSignal.timeout(timeoutFor(body, timeoutMs));
  let response: Response;
  let text: string;
  try {
    if (method !== 'GET') {
      await ensureCsrfCookie(timeout);
      headers.set('X-CSRFToken', readCookie('csrftoken') ?? '');
    }
    response = await fetch(url, {
      method,
      headers,
      credentials: 'same-origin',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      ...(body === undefined ? {} : { body: isForm ? body : JSON.stringify(body) }),
    });
    text = await response.text();
  } catch (error) {
    // Cancelled by the caller (React Query, unmount): not a failure. A timeout is.
    if (signal?.aborted) throw error;
    throw new NetworkError(error);
  }

  const data = responseData(response.status, text, emptyStatus);
  return {
    ok: response.ok,
    status: response.status,
    data,
    requestId: response.headers.get(REQUEST_ID_HEADER),
    // Seconds; NaN for an unreadable one, which no wait check accepts.
    retryAfter: response.headers.has('Retry-After')
      ? Number(response.headers.get('Retry-After'))
      : null,
  };
}

/** REST API call under /api: returns the JSON body or throws ApiError / NetworkError. */
export async function api<T>(path: string, options?: RequestOptions) {
  const { ok, status, data, requestId, retryAfter } = await request(`${API_BASE}${path}`, options);
  if (!ok) throw new ApiError(status, data, requestId, retryAfter);
  return data as T;
}

export interface UploadOptions {
  method?: 'POST' | 'PUT' | 'PATCH';
  /** Bytes sent so far and in all, as the browser reports them. */
  onProgress?: (sent: number, total: number) => void;
  signal?: AbortSignal | undefined;
}

/**
 * Sends a FormData to /api with upload progress (fetch can't report it, so this is XMLHttpRequest).
 * Same headers, cookie and errors as `api()`. The request fails as a NetworkError when no bytes move
 * for REQUEST_TIMEOUT_MS, not after a fixed time: a big file on a slow line still gets through.
 */
export async function uploadApi<T>(
  path: string,
  form: FormData,
  { method = 'POST', onProgress, signal }: UploadOptions = {},
): Promise<T> {
  try {
    await ensureCsrfCookie(AbortSignal.timeout(REQUEST_TIMEOUT_MS));
  } catch (error) {
    throw new NetworkError(error);
  }
  const body = await lighter(form);
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let stall: ReturnType<typeof setTimeout> | undefined;
    const idle = () => {
      clearTimeout(stall);
      stall = setTimeout(() => {
        xhr.abort();
        reject(new NetworkError(new Error('Upload stalled')));
      }, REQUEST_TIMEOUT_MS);
    };
    const done = () => {
      clearTimeout(stall);
      signal?.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      done();
      xhr.abort();
      reject(
        signal?.reason instanceof Error
          ? signal.reason
          : new DOMException('Upload cancelled', 'AbortError'),
      );
    };
    if (signal?.aborted) {
      cancel();
      return;
    }
    signal?.addEventListener('abort', cancel);

    xhr.open(method, `${API_BASE}${path}`);
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('Accept-Language', i18n.language);
    xhr.setRequestHeader('X-CSRFToken', readCookie('csrftoken') ?? '');
    xhr.upload.onprogress = (event) => {
      idle();
      if (event.lengthComputable) onProgress?.(event.loaded, event.total);
    };
    xhr.onload = () => {
      done();
      let data: unknown;
      try {
        data = responseData(xhr.status, xhr.responseText);
      } catch (error) {
        reject(
          error instanceof Error ? error : new Error('Invalid upload response', { cause: error }),
        );
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as T);
      else reject(new ApiError(xhr.status, data, xhr.getResponseHeader(REQUEST_ID_HEADER)));
    };
    xhr.onerror = () => {
      done();
      reject(new NetworkError(new Error('Upload failed')));
    };
    idle();
    xhr.send(body);
  });
}
