import { dehydrate, hydrate, type DehydratedState } from '@tanstack/react-query';
import i18n from '@/lib/i18n';
import { queryClient } from './queryClient';

/*
 * The query cache survives a reload of the tab (docs/performance.md, "Cache"): pages open at once
 * from the last answers and refresh behind them. Kept safe:
 * - sessionStorage: this tab only, gone when it closes; never shared with other tabs or visits.
 * - Restored only after the session check names the same user it was saved for, so another
 *   account in this browser never sees it. The session itself is never saved.
 * - Logout and login wipe it; an hour old, another language or another build discards it.
 */

const KEY = 'scorize.cache';
const MAX_AGE_MS = 60 * 60_000;
const MAX_BYTES = 2_000_000;
const WRITE_MS = 1000;
const BUILD = import.meta.env.VITE_APP_BUILD ?? 'dev';

interface Saved {
  build: string;
  user: number;
  language: string;
  savedAt: number;
  state: DehydratedState;
}

/**
 * Never written to the tab's storage, nor put back from it: bank SMS samples of a setup popup, and
 * everything of HR's and «من» (files with IBANs and national codes, everyone's pay, my slip, the
 * new-hire form's answers).
 */
const isSensitive = (key: readonly unknown[]) =>
  (key[0] === 'finance' && key[1] === 'devices' && key[2] === 'setup') ||
  key[0] === 'hr' ||
  (key[0] === 'me' && key[1] === 'onboarding');

const storage = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null; // Storage blocked (privacy settings): nothing is kept.
  }
};

let saved: Saved | null = null;
let user: number | null = null;
let channel: BroadcastChannel | undefined;

function discardAccount() {
  clearPersistedCache();
  // Removing the queries also cancels old reads, including ones whose response is still in flight.
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'session' });
  queryClient.getMutationCache().clear();
}

/** Login and logout change the cookie in every tab. Other tabs must also drop mounted form state. */
export function sessionChanged() {
  clearPersistedCache();
  channel?.postMessage('changed');
}

/** Read what this tab saved before the reload, and keep saving from now on. Call once at boot. */
export function startCachePersistence(reload = () => window.location.reload()) {
  if (typeof window.BroadcastChannel === 'function') {
    channel = new window.BroadcastChannel('scorize.session');
    channel.onmessage = () => {
      if (user === null) return;
      discardAccount();
      reload();
    };
  }
  try {
    const tab = storage();
    const raw = tab?.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Saved) : null;
    saved =
      parsed &&
      parsed.build === BUILD &&
      parsed.language === i18n.language &&
      Date.now() - parsed.savedAt < MAX_AGE_MS
        ? parsed
        : null;
    if (!saved) tab?.removeItem(KEY);
    else if (saved.state.mutations.length) {
      saved.state.mutations = [];
      tab?.setItem(KEY, JSON.stringify(saved));
    }
  } catch {
    saved = null;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  queryClient.getQueryCache().subscribe((event) => {
    // Only a change to what would be saved: not fetch starts, observers coming and going, or the
    // queries kept out of it (the phone poll, every 2 s), each of which serialized the whole cache.
    if (event.query.meta?.persist === false) return;
    if (event.type === 'updated' && event.action.type !== 'success') return;
    if (event.type !== 'updated' && event.type !== 'removed') return;
    const key = event.query.queryKey as readonly unknown[];
    if (key[0] === 'session') {
      if (event.type !== 'updated') return;
      const session = event.query.state.data as { id: number } | null;
      // The session resolves before panel loaders resume. Do not let a late loader change owners.
      if (user !== null && session?.id !== user) {
        discardAccount();
        if (session) reload();
      } else if (session && user === null) restoreCacheFor(session.id);
      else if (!session && saved) removeSnapshot();
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(write, WRITE_MS);
  });
  window.addEventListener('pagehide', write);
}

/**
 * The session check named this user: put back the answers saved for them (only once, and only
 * older than anything already fetched). Answers saved for anyone else are dropped.
 */
export function restoreCacheFor(id: number) {
  if (user !== null && user !== id) discardAccount();
  user = id;
  if (saved && saved.user !== id) removeSnapshot();
  const restore = saved;
  saved = null;
  // Older copies (saved before setup answers were kept out) may still hold bank samples.
  if (restore?.user === id) {
    hydrate(queryClient, {
      mutations: [],
      queries: restore.state.queries.filter((query) => !isSensitive(query.queryKey)),
    });
  }
}

/** Logout and login: nothing from this account stays in the tab. */
export function clearPersistedCache() {
  // Sellers' drafts and supervisors' chat windows: their stores aren't part of the first load
  // (each restores only its own owner's saved state).
  void import('@/lib/sales/contactDrafts').then((drafts) => drafts.clearContactDrafts());
  void import('@/lib/supervisor/caseChats').then((chats) => chats.clearCaseChats());
  // Reports being built and files kept in memory for the tray (lib/jobs, loaded with the first job).
  void import('@/lib/jobs/jobs').then((jobs) => jobs.clearJobs());
  user = null;
  removeSnapshot();
}

function removeSnapshot() {
  saved = null;
  try {
    storage()?.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}

function write() {
  if (user === null) return;
  const state = dehydrate(queryClient, {
    shouldDehydrateMutation: () => false,
    shouldDehydrateQuery: (query) =>
      query.state.status === 'success' &&
      query.queryKey[0] !== 'session' &&
      !isSensitive(query.queryKey) &&
      query.meta?.persist !== false,
  });
  const value: Saved = { build: BUILD, user, language: i18n.language, savedAt: Date.now(), state };
  try {
    const json = JSON.stringify(value);
    if (json.length > MAX_BYTES) storage()?.removeItem(KEY);
    else storage()?.setItem(KEY, json);
  } catch {
    // Full or blocked: the next visit simply loads from the network.
  }
}
