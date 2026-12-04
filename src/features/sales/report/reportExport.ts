import { useEffect, useRef, useState } from 'react';
import { ApiError, NetworkError, REQUEST_ID_HEADER } from '@/lib/api/client';
import i18n from '@/lib/i18n';
import { BUILD_WAIT_MS, isRefused, reportExportHref, type ReportFilter } from './api';

/*
 * The report as an Excel file (lang `manager/report/export/`, BACKEND.md). lang builds its parts
 * on the worker, never in the request, so the download is polled like the page: 202 with a
 * `since` (lang's clock), asked again with it until the file comes. Two downloads, and the page,
 * wait on the same build.
 */

export type ExportState = 'idle' | 'working' | 'failed' | 'busy' | 'refused';

/** Polls 1, 2, 3, 4, then every 5 s, like the page. */
const delayOf = (attempt: number) => Math.min(attempt + 1, 5) * 1000;

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason instanceof Error ? signal.reason : new Error('aborted'));
      },
      { once: true },
    );
  });

/** The file's name as lang gives it (`Content-Disposition`), else one from the days. */
function fileNameOf(response: Response) {
  const named = /filename="?([^";]+)"?/.exec(response.headers.get('Content-Disposition') ?? '');
  return named?.[1] ?? 'sales-report.xlsx';
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Asks for the file, polls while lang builds it, then saves it. Resolves to how it ended (`idle`:
 * saved); throws when cancelled (`signal`) or offline.
 */
export async function downloadReport(
  filter: ReportFilter,
  signal: AbortSignal,
): Promise<Exclude<ExportState, 'working'>> {
  const deadline = Date.now() + BUILD_WAIT_MS;
  let since = '';
  for (let attempt = 0; ; attempt += 1) {
    const url = reportExportHref(filter) + (since ? `&since=${encodeURIComponent(since)}` : '');
    let response: Response;
    try {
      response = await fetch(url, {
        credentials: 'same-origin',
        headers: { 'Accept-Language': i18n.language },
        signal,
      });
    } catch (error) {
      if (signal.aborted) throw error;
      throw new NetworkError(error);
    }
    if (response.status === 202) {
      const body = (await response.json().catch(() => null)) as { since?: unknown } | null;
      if (typeof body?.since === 'string') since = body.since;
      if (Date.now() + delayOf(attempt) > deadline) return 'busy';
      await wait(delayOf(attempt), signal);
      continue;
    }
    if (response.ok) {
      save(await response.blob(), fileNameOf(response));
      return 'idle';
    }
    const error = new ApiError(
      response.status,
      await response.json().catch(() => null),
      response.headers.get(REQUEST_ID_HEADER),
    );
    return isRefused(error) ? 'refused' : 'failed';
  }
}

/**
 * The export button's state: one download at a time, cancelled when the page goes away.
 * `onRefused`: lang refused the reader (the page drops what it shows).
 */
export function useReportExport(filter: ReportFilter, onRefused: () => void) {
  const [state, setState] = useState<ExportState>('idle');
  const running = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      running.current?.abort();
    },
    [],
  );
  const start = async () => {
    if (running.current) return;
    const controller = new AbortController();
    running.current = controller;
    setState('working');
    try {
      const ended = await downloadReport(filter, controller.signal);
      setState(ended);
      if (ended === 'refused') onRefused();
    } catch {
      if (!controller.signal.aborted) setState('failed');
    } finally {
      running.current = null;
    }
  };
  return { state, start, dismiss: () => setState('idle') };
}
