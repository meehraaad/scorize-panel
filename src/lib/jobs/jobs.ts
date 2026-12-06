import { useSyncExternalStore } from 'react';
import type { useFormat } from '@/lib/i18n/useFormat';

/*
 * Background jobs that outlive their page (lang docs/sales-report/ROUND-3.md, phase 3): a report
 * lang is still building, an Excel file it is still writing. A feature starts one with a `step`
 * (one request, answering what to do next); this store polls it until it ends, whatever page or
 * panel the person moves to, and the tray (components/ui/JobTray) shows it. It never imports a
 * feature: what a job asks, how it reads, and what its result does all come with the job.
 *
 * Polling: 1, 2, 3, 4, then every 5 s, never sooner than the server's `Retry-After`; paused while
 * the tab is hidden or offline and checked again on return, always within the job's first deadline
 * (a passed deadline ends as `timed_out`, with a retry, never a new endless wait). Nothing is
 * kept across a closed tab: jobs live in memory only.
 */

export type JobState = 'preparing' | 'ready' | 'failed' | 'timed_out' | 'refused';

/** What one request answered. */
export type JobStep<T> =
  /** Still being made: ask again after `retryAfter` seconds, sending `since` back. */
  | { next: 'wait'; retryAfter?: number | null; since?: string | null }
  | { next: 'done'; value: T }
  /** It won't be made: `error` is kept for the page (its support code, its kind). */
  | { next: 'failed'; error: unknown }
  /** The person may not have it (401/403, a refused filter): asking again won't help. */
  | { next: 'refused'; error: unknown };

export interface JobText {
  /** A few words: «گزارش آماده شد». */
  title: string;
  /** The tooltip's first line and the start of the accessible name: «گزارش فروش». */
  name?: string | undefined;
  /** Its range, comparison or support code. */
  detail?: string | undefined;
  /** The ready job's action («مشاهده گزارش», «دانلود»); none without `open`. */
  open?: string | undefined;
}

type Format = ReturnType<typeof useFormat>;

export interface JobSpec<T> {
  /** The same key is the same job: a second start while it runs joins it. */
  key: string;
  /** The feature's own name for this kind of job ('report', 'export'). */
  type: string;
  /** Whose job it is: another account never sees it (`resetJobs`). */
  owner: number | null;
  /** The address that shows its result: there, the tray leaves it out (the page says it). */
  at?: string;
  /** How long it may take from its start, including any time hidden or offline. */
  deadlineMs: number;
  step: (asked: {
    signal: AbortSignal;
    since: string | null;
    attempt: number;
  }) => Promise<JobStep<T>>;
  /** Its words for the tray, in the current language, for its current state. */
  describe: (job: Job<T>, format: Format) => JobText;
  /** It finished; `watched`: its own page has it on screen (then the tray never shows it). */
  onDone?: (value: T, watched: boolean) => void;
  /** It ended without a value; `watched` as for `onDone` (then the page says it, not the tray). */
  onEnd?: (job: Job<T>, watched: boolean) => void;
  /** The tray's action on a ready job. */
  open?: (value: T, navigate: (to: string) => void) => void;
}

export interface Job<T = unknown> {
  key: string;
  type: string;
  owner: number | null;
  state: JobState;
  startedAt: number;
  /** The server said «still making it» at least once: a fast answer never shows as a wait. */
  waited: boolean;
  /** Set when ready. */
  value?: T;
  /** Set when failed or refused. */
  error?: unknown;
  spec: JobSpec<T>;
}

const POLL_MAX_S = 5;
/** A thrown request (offline, a timeout, an unexpected server error) is tried twice more. */
const THROWN_RETRIES = 2;

interface Entry {
  job: Job;
  controller: AbortController;
  promise: Promise<unknown>;
}

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
let snapshot: readonly Job[] = [];
let owner: number | null = null;

function emit() {
  // Newest first: the tray's card lists them in this order.
  snapshot = [...entries.values()]
    .map((entry) => entry.job)
    .sort((a, b) => b.startedAt - a.startedAt);
  for (const listener of listeners) listener();
}

function update(key: string, change: Partial<Job>) {
  const entry = entries.get(key);
  if (!entry) return;
  entry.job = { ...entry.job, ...change };
  emit();
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason as Error);
      return;
    }
    const timer = setTimeout(done, ms);
    function done() {
      signal.removeEventListener('abort', abort);
      resolve();
    }
    function abort() {
      clearTimeout(timer);
      reject(signal.reason as Error);
    }
    signal.addEventListener('abort', abort, { once: true });
  });

const active = () =>
  (typeof document === 'undefined' || document.visibilityState !== 'hidden') &&
  (typeof navigator === 'undefined' || navigator.onLine);

/** Resolves once the tab is visible and online (at once when it already is). */
function whenActive(signal: AbortSignal) {
  if (active()) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const check = () => {
      if (!active()) return;
      stop();
      resolve();
    };
    const abort = () => {
      stop();
      reject(signal.reason as Error);
    };
    function stop() {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
      signal.removeEventListener('abort', abort);
    }
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    signal.addEventListener('abort', abort, { once: true });
  });
}

/** Ended without a value: a timeout, so the page can say so. */
export class JobTimedOut extends Error {
  constructor() {
    super('job_timed_out');
  }
}

async function run<T>(key: string, spec: JobSpec<T>, signal: AbortSignal, startedAt: number) {
  const deadline = startedAt + spec.deadlineMs;
  // Read afresh each time: it changes across awaits, which narrowing can't see.
  const dropped = () => signal.aborted;
  let since: string | null = null;
  let thrown = 0;
  const end = (change: Partial<Job<T>>) => {
    if (signal.aborted) return;
    update(key, change as Partial<Job>);
    const entry = entries.get(key);
    if (!entry) return;
    const watched = isWatched(key);
    spec.onEnd?.(entry.job as Job<T>, watched);
    if (watched) remove(key);
  };
  for (let attempt = 0; ; attempt += 1) {
    await whenActive(signal);
    // Dropped meanwhile (logout, a refusal, the tray's ×): ask nothing more.
    if (dropped()) throw signal.reason as Error;
    if (Date.now() > deadline) {
      end({ state: 'timed_out' });
      throw new JobTimedOut();
    }
    let answer: JobStep<T>;
    // The step (its request and its body) ends at the deadline too: a stalled one can't keep the job
    // "preparing" for ever.
    const stepEnd = new AbortController();
    const forward = () => stepEnd.abort(signal.reason);
    signal.addEventListener('abort', forward, { once: true });
    const flags = { overdue: false };
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Raced, so a step that ignores its signal can't hold the job past the deadline either.
    const expired = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => {
          flags.overdue = true;
          stepEnd.abort(new JobTimedOut());
          reject(new JobTimedOut());
        },
        Math.max(deadline - Date.now(), 0),
      );
    });
    expired.catch(() => undefined);
    try {
      answer = await Promise.race([spec.step({ signal: stepEnd.signal, since, attempt }), expired]);
      thrown = 0;
    } catch (error) {
      if (dropped()) throw error;
      if (flags.overdue || Date.now() > deadline) {
        end({ state: 'timed_out' });
        throw new JobTimedOut();
      }
      thrown += 1;
      if (thrown > THROWN_RETRIES) {
        end({ state: 'failed', error });
        throw error;
      }
      await sleep(Math.min(300 * 2 ** (thrown - 1), 1500), signal);
      continue;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', forward);
    }
    if (answer.next === 'done') {
      if (dropped()) throw new Error('aborted');
      // Came after the deadline: the page has been told it timed out, so nothing is kept or saved.
      if (flags.overdue || Date.now() > deadline) {
        end({ state: 'timed_out' });
        throw new JobTimedOut();
      }
      const watched = isWatched(key);
      spec.onDone?.(answer.value, watched);
      // On screen already: its page shows it, so the tray has nothing to say.
      if (watched) remove(key);
      else update(key, { state: 'ready', value: answer.value });
      return answer.value;
    }
    if (answer.next === 'failed' || answer.next === 'refused') {
      end({ state: answer.next, error: answer.error });
      throw answer.error;
    }
    if (answer.since) since = answer.since;
    if (!entries.get(key)?.job.waited) update(key, { waited: true });
    // Our own backoff is capped; the server's wait (a cooldown can be 30 s) is not.
    const asked = Number(answer.retryAfter);
    const wanted = Number.isFinite(asked) && asked > 0 ? asked : 0;
    const delay = Math.max(Math.min(attempt + 1, POLL_MAX_S), wanted) * 1000;
    if (Date.now() + delay > deadline) {
      await sleep(Math.max(deadline - Date.now(), 0), signal);
      end({ state: 'timed_out' });
      throw new JobTimedOut();
    }
    await sleep(delay, signal);
  }
}

/**
 * Starts the job, or joins the one with its key that is still preparing. A finished one with the
 * same key is replaced (a retry, a refresh). Resolves to its value; rejects when it ends otherwise
 * (`JobTimedOut`, the failure's error) or is dropped.
 */
export function startJob<T>(spec: JobSpec<T>): Promise<T> {
  const current = entries.get(spec.key);
  if (current?.job.state === 'preparing') return current.promise as Promise<T>;
  if (current) drop(current);
  const controller = new AbortController();
  const startedAt = Date.now();
  const promise = run(spec.key, spec, controller.signal, startedAt);
  // A job nobody awaits (the tray's retry) must not report an unhandled rejection.
  promise.catch(() => undefined);
  entries.set(spec.key, {
    job: {
      key: spec.key,
      type: spec.type,
      owner: spec.owner,
      state: 'preparing',
      startedAt,
      waited: false,
      spec,
    } as Job,
    controller,
    promise,
  });
  emit();
  return promise;
}

/** Runs a job that ended without a value again, from a fresh deadline. */
export function retryJob(key: string) {
  const entry = entries.get(key);
  if (entry && entry.job.state !== 'preparing' && entry.job.state !== 'ready')
    void startJob(entry.job.spec).catch(() => undefined);
}

function drop(entry: Entry) {
  entry.controller.abort(new Error('job_dropped'));
  entries.delete(entry.job.key);
}

function remove(key: string) {
  const entry = entries.get(key);
  if (!entry) return;
  drop(entry);
  emit();
}

/** The tray's ×: only a finished job (a preparing one keeps going until it ends). */
export function dismissJob(key: string) {
  if (entries.get(key)?.job.state !== 'preparing') remove(key);
}

/** Stops and forgets the jobs `which` picks (a refused reader's other reports and files). */
export function dropJobs(which: (job: Job) => boolean) {
  let changed = false;
  for (const entry of [...entries.values()])
    if (which(entry.job)) {
      drop(entry);
      changed = true;
    }
  if (changed) emit();
}

/** Logout and login: nothing from this account stays (files kept in memory included). */
export function clearJobs() {
  dropJobs(() => true);
  owner = null;
}

/** The session names `id`: another account's jobs go. */
export function resetJobs(id: number | null) {
  if (owner !== id) dropJobs((job) => job.owner !== id);
  owner = id;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const all = () => snapshot;

/** Every job, newest first. */
export function useJobs() {
  return useSyncExternalStore(subscribe, all, all);
}

/** One job by its key, or undefined. */
export function useJob(key: string | null) {
  return useSyncExternalStore(
    subscribe,
    () => (key ? entries.get(key)?.job : undefined),
    () => undefined,
  );
}

export const jobOf = (key: string) => entries.get(key)?.job;

// Pages showing a key's result now, also before its job exists (the loader starts it a moment later).
const watching = new Map<string, number>();

/** Whether a page shows this job's result now. */
export const isWatched = (key: string) => (watching.get(key) ?? 0) > 0;

/**
 * A page has this job's result on screen while mounted: the tray leaves it out, and when it ends
 * ready there it is gone at once (its page shows it). Returns the cleanup for an effect.
 */
export function watchJob(key: string) {
  watching.set(key, (watching.get(key) ?? 0) + 1);
  // Ready while away and now on screen: the page shows it.
  if (entries.get(key)?.job.state === 'ready') remove(key);
  else emit();
  return () => {
    const left = (watching.get(key) ?? 1) - 1;
    if (left > 0) watching.set(key, left);
    else watching.delete(key);
    emit();
  };
}
