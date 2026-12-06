import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearJobs,
  dismissJob,
  jobOf,
  JobTimedOut,
  resetJobs,
  retryJob,
  startJob,
  watchJob,
  type JobSpec,
  type JobStep,
} from './jobs';

/** A job whose answers come from `answers`, one per request (the last one repeats). */
function jobOfAnswers<T>(answers: JobStep<T>[], extra: Partial<JobSpec<T>> = {}) {
  const asked: { since: string | null; at: number }[] = [];
  const spec: JobSpec<T> = {
    key: 'k',
    type: 't',
    owner: 1,
    deadlineMs: 60_000,
    step: ({ since }) => {
      asked.push({ since, at: Date.now() });
      return Promise.resolve(answers[Math.min(asked.length - 1, answers.length - 1)] as JobStep<T>);
    },
    describe: () => ({ title: 'x' }),
    ...extra,
  };
  return { spec, asked };
}

const wait = (retryAfter: number | null = null, since: string | null = null): JobStep<string> => ({
  next: 'wait',
  retryAfter,
  since,
});

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (hidden ? 'hidden' : 'visible'),
  });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('background jobs', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    clearJobs();
    setHidden(false);
    vi.useRealTimers();
  });

  it('polls 1, 2, 3, 4 then 5 s, never sooner than Retry-After, sending since back', async () => {
    const { spec, asked } = jobOfAnswers<string>([
      wait(null, 's1'),
      wait(),
      wait(3),
      wait(),
      wait(),
      wait(),
      { next: 'done', value: 'v' },
    ]);
    const done = startJob(spec);
    await vi.runAllTimersAsync();
    await expect(done).resolves.toBe('v');
    const gaps = asked.slice(1).map((one, i) => one.at - (asked[i]?.at ?? 0));
    expect(gaps).toEqual([1000, 2000, 3000, 4000, 5000, 5000]);
    expect(asked.map((one) => one.since)).toEqual([null, 's1', 's1', 's1', 's1', 's1', 's1']);
    expect(jobOf('k')?.state).toBe('ready');
    expect(jobOf('k')?.waited).toBe(true);
  });

  it('shares one job between identical starts', async () => {
    const { spec, asked } = jobOfAnswers<string>([wait(), { next: 'done', value: 'v' }]);
    const one = startJob(spec);
    const two = startJob(spec);
    expect(two).toBe(one);
    await vi.runAllTimersAsync();
    expect(asked).toHaveLength(2);
  });

  it('ends as timed out at its first deadline, then a retry starts a new one', async () => {
    const { spec, asked } = jobOfAnswers<string>([wait()]);
    const done = startJob(spec);
    const failed = expect(done).rejects.toBeInstanceOf(JobTimedOut);
    await vi.advanceTimersByTimeAsync(61_000);
    await failed;
    expect(jobOf('k')?.state).toBe('timed_out');
    const count = asked.length;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(asked).toHaveLength(count);
    retryJob('k');
    expect(jobOf('k')?.state).toBe('preparing');
  });

  it('pauses while the tab is hidden, and a deadline passed meanwhile ends it on return', async () => {
    const { spec, asked } = jobOfAnswers<string>([wait()]);
    const done = startJob(spec);
    done.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    setHidden(true);
    await vi.advanceTimersByTimeAsync(120_000);
    const hiddenAsks = asked.length;
    expect(hiddenAsks).toBeLessThanOrEqual(2);
    expect(jobOf('k')?.state).toBe('preparing');
    setHidden(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(jobOf('k')?.state).toBe('timed_out');
    expect(asked).toHaveLength(hiddenAsks);
  });

  it('stops at once when refused or failed, and gives up on thrown requests after two retries', async () => {
    const refused = jobOfAnswers<string>([{ next: 'refused', error: new Error('403') }]);
    startJob(refused.spec).catch(() => undefined);
    await vi.runAllTimersAsync();
    expect(jobOf('k')?.state).toBe('refused');
    expect(refused.asked).toHaveLength(1);

    let thrown = 0;
    startJob({
      ...refused.spec,
      key: 'thrown',
      step: () => {
        thrown += 1;
        return Promise.reject(new Error('offline'));
      },
    }).catch(() => undefined);
    await vi.runAllTimersAsync();
    expect(thrown).toBe(3);
    expect(jobOf('thrown')?.state).toBe('failed');
  });

  it('leaves the tray when it ends on its own page, and tells the feature it was watched', async () => {
    const onDone = vi.fn();
    const { spec } = jobOfAnswers<string>([wait(), { next: 'done', value: 'v' }], { onDone });
    const stop = watchJob('k');
    void startJob(spec);
    await vi.runAllTimersAsync();
    expect(onDone).toHaveBeenCalledWith('v', true);
    expect(jobOf('k')).toBeUndefined();
    stop();
  });

  it('clears a ready job once its page shows it, and only finished jobs can be dismissed', async () => {
    const { spec } = jobOfAnswers<string>([wait(), { next: 'done', value: 'v' }]);
    void startJob(spec);
    dismissJob('k');
    expect(jobOf('k')?.state).toBe('preparing');
    await vi.runAllTimersAsync();
    expect(jobOf('k')?.state).toBe('ready');
    const stop = watchJob('k');
    expect(jobOf('k')).toBeUndefined();
    stop();
  });

  it('drops another account’s jobs, and everything on logout', async () => {
    const mine = jobOfAnswers<string>([wait()]);
    startJob(mine.spec).catch(() => undefined);
    startJob({ ...mine.spec, key: 'theirs', owner: 2 }).catch(() => undefined);
    resetJobs(1);
    expect(jobOf('k')).toBeDefined();
    expect(jobOf('theirs')).toBeUndefined();
    clearJobs();
    expect(jobOf('k')).toBeUndefined();
    const before = mine.asked.length;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(mine.asked).toHaveLength(before);
  });
});
