import { useState } from 'react';

/**
 * Whether a form's values differ from what it opened with (compared as JSON). For a dialog's
 * `guard`: a stray tap outside or Esc doesn't close a form with typed changes.
 */
export function useDirty(values: unknown): boolean {
  const [first] = useState(() => JSON.stringify(values));
  return JSON.stringify(values) !== first;
}
