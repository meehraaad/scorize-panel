import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { useFormat } from '@/lib/i18n/useFormat';
import {
  dismissJob,
  isWatched,
  resetJobs,
  retryJob,
  useJobs,
  type Job,
  type JobState,
} from '@/lib/jobs/jobs';
import { InTray } from './DockTray';
import { Icon } from './Icon';

/*
 * Background jobs in the corner (lang docs/sales-report/ROUND-3.md, approved board «R3Indicator»):
 * one job is one pill in the DockTray row, two or more share one card, newest first. No made-up
 * percentage: preparing is three moving bars (still under reduced motion). Only a finished job can
 * be closed; a refused one has no retry. The job on its own page is left out (the page says it).
 */

/** Same address, whatever the order of its search. */
function sameAddress(at: string, pathname: string, search: string) {
  const [path = '', query = ''] = at.split('?');
  if (path !== pathname) return false;
  const sorted = (value: string) => {
    const params = new URLSearchParams(value);
    params.sort();
    return params.toString();
  };
  return sorted(query) === sorted(search);
}

/** Mounted for every signed-in user, after the page (its own chunk); `owner` keeps only their jobs. */
export default function JobTray({ owner }: { owner: number }) {
  const f = useFormat();
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    resetJobs(owner);
  }, [owner]);
  const jobs = useJobs().filter(
    (job) =>
      job.owner === owner &&
      (job.state !== 'preparing' || job.waited) &&
      !isWatched(job.key) &&
      !(job.spec.at && sameAddress(job.spec.at, location.pathname, location.search)),
  );
  const announced = useAnnouncement(jobs, f);
  const go = (to: string) => void navigate(to);
  // Nothing at all without a job: the tray row stays empty, so it collapses.
  if (!jobs.length) return null;

  return (
    <InTray>
      {/* One polite line per finished job, said once (the pills themselves aren't live). */}
      <p role="status" aria-live="polite" className="sr-only">
        {announced}
      </p>
      {/* One pill per job, stacked, newest on top. */}
      <div className="flex flex-col items-start gap-1.5">
        {jobs.map((job) => (
          <JobPill key={job.key} job={job} f={f} go={go} />
        ))}
      </div>
    </InTray>
  );
}

const DOT: Record<JobState, string> = {
  preparing: '',
  ready: 'bg-good',
  failed: 'bg-danger',
  timed_out: 'bg-danger',
  refused: 'bg-text-3',
};

/**
 * The approved pill: 36 px (40 on phones), a dot or a spinning ring, a short title, a plain text
 * action and × once finished. Its name, range, comparison and support code are in the tooltip
 * (hover or focus, opening upwards, away from the screen's edge) and in its accessible name.
 */
function JobPill({
  job,
  f,
  go,
}: {
  job: Job;
  f: ReturnType<typeof useFormat>;
  go: (to: string) => void;
}) {
  const { t } = useTranslation();
  const text = job.spec.describe(job, f);
  const busy = job.state === 'preparing';
  const retry = job.state === 'failed' || job.state === 'timed_out';
  const details = [text.name, text.detail].filter((part): part is string => !!part);
  // The tray scrolls (it clips what sticks out), so the tooltip is drawn over the page, above the pill.
  const [tip, setTip] = useState<CSSProperties | null>(null);
  const show = (pill: HTMLElement) => {
    const box = pill.getBoundingClientRect();
    const rtl = getComputedStyle(pill).direction === 'rtl';
    setTip({
      bottom: document.documentElement.clientHeight - box.top + 8,
      ...(rtl ? { right: document.documentElement.clientWidth - box.right } : { left: box.left }),
    });
  };
  return (
    <div
      role="group"
      tabIndex={0}
      aria-label={[text.title, ...details].join(t('jobs.separator'))}
      onMouseEnter={(event) => show(event.currentTarget)}
      onMouseLeave={() => setTip(null)}
      onFocus={(event) => show(event.currentTarget)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setTip(null);
      }}
      className={`relative inline-flex h-9 max-w-full items-center gap-2 rounded-full bg-surface text-[13px] shadow-[0_0_0_1px_rgb(27_16_32/.07),0_6px_18px_rgb(27_16_32/.12)] outline-offset-2 max-lg:h-10 max-lg:text-[13.5px] dark:bg-[#232329] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/.1),0_8px_24px_rgb(0_0_0/.5)] ${
        busy ? 'px-3.5 text-primary-text' : 'ps-3.5 pe-1 text-text'
      }`}
    >
      {busy ? (
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          className="flex-none animate-spin motion-reduce:animate-none"
        >
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" />
          <path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" />
        </svg>
      ) : (
        <span aria-hidden="true" className={`size-2 flex-none rounded-full ${DOT[job.state]}`} />
      )}
      <span className="truncate font-semibold whitespace-nowrap">{text.title}</span>
      {job.state === 'ready' && text.open && job.spec.open && (
        <button
          type="button"
          onClick={() => {
            job.spec.open?.(job.value, go);
            dismissJob(job.key);
          }}
          className="h-7 flex-none px-1 text-[13px] font-bold text-primary-text max-lg:h-10"
        >
          {text.open}
        </button>
      )}
      {retry && (
        <button
          type="button"
          onClick={() => retryJob(job.key)}
          className="h-7 flex-none px-1 text-[13px] font-bold text-primary-text max-lg:h-10"
        >
          {t('jobs.retry')}
        </button>
      )}
      {!busy && (
        <button
          type="button"
          aria-label={t('jobs.close')}
          onClick={() => dismissJob(job.key)}
          className="grid size-7 flex-none place-items-center rounded-full text-text-3 hover:bg-track max-lg:size-10"
        >
          <Icon name="close" size={12} />
        </button>
      )}
      {tip &&
        details.length > 0 &&
        createPortal(
          <span
            aria-hidden="true"
            style={tip}
            className="pointer-events-none fixed z-50 flex flex-col gap-px rounded-[10px] bg-toast px-3 py-2 text-xs leading-[1.6] whitespace-nowrap text-on-hero print:hidden"
          >
            {text.name && <b className="font-semibold">{text.name}</b>}
            {text.detail && <span className="opacity-80">{text.detail}</span>}
          </span>,
          document.body,
        )}
    </div>
  );
}

/** The newest finish's words, once per job and state (a page re-render doesn't say it again). */
function useAnnouncement(jobs: readonly Job[], f: ReturnType<typeof useFormat>) {
  const said = useRef(new Set<string>());
  const [line, setLine] = useState('');
  const finished = jobs.find((job) => job.state !== 'preparing');
  const mark = finished ? `${finished.key}:${finished.state}:${String(finished.startedAt)}` : null;
  useEffect(() => {
    if (!finished || !mark || said.current.has(mark)) return;
    said.current.add(mark);
    setLine(finished.spec.describe(finished, f).title);
    // `finished` is read by its mark.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mark]);
  return line;
}
