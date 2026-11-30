/**
 * The handover popup shows once a session (this tab, this login): «بعداً» or answering the last
 * one remembers it here; the bell keeps the task after that.
 */
const key = (owner: number) => `scorize.handovers.seen.${String(owner)}`;

export function handoversSeen(owner: number) {
  try {
    return sessionStorage.getItem(key(owner)) === '1';
  } catch {
    return false;
  }
}

export function rememberHandoversSeen(owner: number) {
  try {
    sessionStorage.setItem(key(owner), '1');
  } catch {
    // Private mode without storage: it may show again on the next load, nothing worse.
  }
}
