/**
 * A popup shown once a session (this tab, this login): «بعداً» or answering the last item remembers
 * it here; the bell keeps the tasks after that.
 */
export function sessionFlag(name: string) {
  const key = (owner: number) => `scorize.${name}.seen.${String(owner)}`;
  return {
    seen(owner: number) {
      try {
        return sessionStorage.getItem(key(owner)) === '1';
      } catch {
        return false;
      }
    },
    remember(owner: number) {
      try {
        sessionStorage.setItem(key(owner), '1');
      } catch {
        // Private mode without storage: it may show again on the next load, nothing worse.
      }
    },
  };
}

export const explanationsFlag = sessionFlag('explanations');
export const handoversFlag = sessionFlag('handovers');
