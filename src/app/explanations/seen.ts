/**
 * The withdrawal popup shows once a session (this tab, this login): «بعداً» or answering the last
 * one remembers it here; the bell keeps the asks after that.
 */
const key = (owner: number) => `scorize.explanations.seen.${String(owner)}`;

export function explanationsSeen(owner: number) {
  try {
    return sessionStorage.getItem(key(owner)) === '1';
  } catch {
    return false;
  }
}

export function rememberExplanationsSeen(owner: number) {
  try {
    sessionStorage.setItem(key(owner), '1');
  } catch {
    // Private mode without storage: it may show again on the next load, nothing worse.
  }
}
