import type { Answers, CountryAnswers, FinderPathway } from '@/lib/applicant/pathways';
import { answeredPathways, asksLeft, countryProgress, nextAsk, type Goal } from './plan';

/** One answered question: what it sets for every route, and for each country's own routes. */
export interface Part {
  id: string;
  set: Answers;
  byCountry?: CountryAnswers | undefined;
  /** Questions this answer made pointless: counted as answered. */
  skips?: readonly string[] | undefined;
}

const KEY = 'scorize.finder';
const CHANGE = 'scorize:finder-draft';
const MAX_AGE = 14 * 86_400_000;

interface Draft {
  goal: Goal | null;
  parts: Part[];
  memory: Record<string, string>;
  at: number;
}

export function readDraft() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function loadDraft(raw = readDraft()): Draft | null {
  if (!raw) return null;
  try {
    const { goal, parts, memory, at } = JSON.parse(raw) as Partial<Draft>;
    if (
      (goal !== null && goal !== 'work' && goal !== 'study' && goal !== 'any') ||
      !Array.isArray(parts) ||
      typeof at !== 'number' ||
      Date.now() - at > MAX_AGE
    )
      return null;
    return { goal, parts, memory: memory ?? {}, at };
  } catch {
    return null;
  }
}

export function writeDraft(draft: Omit<Draft, 'at'> | null) {
  try {
    if (draft) localStorage.setItem(KEY, JSON.stringify({ ...draft, at: Date.now() }));
    else localStorage.removeItem(KEY);
  } catch {
    // The quiz still works when storage is disabled.
    return;
  }
  window.dispatchEvent(new Event(CHANGE));
}

// The banner and story details are rendered separately, so both need to see saved answers.
export function subscribeToDraft(onChange: () => void) {
  const onStorage = ({ key }: StorageEvent) => {
    if (key === KEY || key === null) onChange();
  };
  window.addEventListener(CHANGE, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

/** The questions answered, or skipped by an answer; `never`: questions this server can't take. */
export const answeredOf = (parts: readonly Part[], never: readonly string[] = []) =>
  new Set([...never, ...parts.flatMap((part) => [part.id, ...(part.skips ?? [])])]);

/** How far the answers kept on this device got: null when none are kept or nothing is left to ask. */
export function savedProgress(
  draft: string | null,
  pathways: readonly FinderPathway[],
  never: readonly string[] = [],
) {
  const kept = loadDraft(draft);
  if (!kept) return null;
  if (!kept.goal) {
    return { percent: 0, ready: [], countries: countryProgress(pathways, 'any', new Set()) };
  }
  const answered = answeredOf(kept.parts, never);
  if (!nextAsk(pathways, kept.goal, answered)) return null;
  const total = 1 + kept.parts.length + asksLeft(pathways, kept.goal, answered);
  return {
    percent: Math.round(((kept.parts.length + 1) / total) * 100),
    ready: answeredPathways(pathways, kept.goal, answered),
    countries: countryProgress(pathways, kept.goal, answered),
  };
}
