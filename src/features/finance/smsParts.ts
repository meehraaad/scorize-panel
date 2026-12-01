import type { PartShape, SmsPart, SmsToken, ValueKind } from './api';

/**
 * The bank-SMS builder's model: the manager marks each token of a sample message, and the marks
 * become a template's `parts` (lang `finance/sms_templates.py`). Runs of fixed tokens join into one
 * fixed part; Django splits its text into tokens again, so the spaces between them don't matter.
 * `rest` is «the rest of the line» (an ignored part of shape `line`): it covers the line's
 * following tokens. A line break is always fixed text.
 */
export type Role = 'fixed' | 'keyword_in' | 'keyword_out' | ValueKind | 'ignore' | 'rest';

/** The words that say which way the money went: a template marks exactly one. */
export const DIRECTION_ROLES = ['keyword_in', 'keyword_out'] as const;

export const VALUE_ROLES: readonly ValueKind[] = [
  'amount',
  'card',
  'date',
  'time',
  'datetime',
  'balance',
  'reference',
];

/** The roles a token may take: numbers what they can be read as, words and signs the rest. */
export function rolesFor(token: SmsToken): Role[] {
  if (token.kind === 'nl') return [];
  const values = VALUE_ROLES.filter((kind) => token.fits.includes(kind));
  return token.kind === 'num'
    ? [...values, 'fixed', 'ignore', 'rest']
    : ['fixed', ...DIRECTION_ROLES, 'ignore', 'rest'];
}

/**
 * Which tokens a `rest` mark covers: the ones after it on its line. They take no role of their own.
 */
export function coveredBy(tokens: readonly SmsToken[], roles: readonly Role[]): boolean[] {
  const covered = tokens.map(() => false);
  let inRest = false;
  tokens.forEach((token, index) => {
    if (token.kind === 'nl') inRest = false;
    else if (inRest) covered[index] = true;
    else if (roles[index] === 'rest') inRest = true;
  });
  return covered;
}

// Django's date shapes (`_YMD`): with the year, with or without separators.
const YMD = [/^(?:\d{4}|\d{2})([/.-])\d{1,2}\1\d{1,2}$/, /^(?:\d{4}|\d{2})\d{2}\d{2}$/];

/** `ymd` when the date (or a datetime's date) has its year, else `md`. */
export function dateShape(text: string, kind: 'date' | 'datetime'): PartShape {
  const date =
    kind === 'datetime' ? (text.split(/[-,/_.](?=\d{1,2}:?\d{2}(?::\d{2})?$)/)[0] ?? text) : text;
  return YMD.some((pattern) => pattern.test(date)) ? 'ymd' : 'md';
}

/** The template's parts from the marks. */
export function buildParts(tokens: readonly SmsToken[], roles: readonly Role[]): SmsPart[] {
  const parts: SmsPart[] = [];
  const covered = coveredBy(tokens, roles);
  let fixed: string[] = [];
  const flush = () => {
    const text = fixed.join(' ').replace(/ ?\n ?/g, '\n');
    if (text.trim() || text.includes('\n')) parts.push({ kind: 'fixed', text });
    fixed = [];
  };
  tokens.forEach((token, index) => {
    if (covered[index]) return;
    const role = token.kind === 'nl' ? 'fixed' : (roles[index] ?? 'fixed');
    if (role === 'fixed') {
      fixed.push(token.text);
      return;
    }
    flush();
    if (role === 'keyword_in' || role === 'keyword_out')
      parts.push({ kind: role, text: token.text });
    else if (role === 'ignore') parts.push({ kind: 'ignore', shape: 'token' });
    else if (role === 'rest') parts.push({ kind: 'ignore', shape: 'line' });
    else if (role === 'date' || role === 'datetime')
      parts.push({ kind: role, shape: dateShape(token.text, role) });
    else parts.push({ kind: role });
  });
  flush();
  return parts;
}

/**
 * What a template still lacks before it can read anything: Django needs an amount, a card and one
 * direction word (two is also wrong: `direction`).
 */
export function missingRoles(roles: readonly Role[]): ('amount' | 'card' | 'direction')[] {
  const directions = roles.filter((role) => role === 'keyword_in' || role === 'keyword_out');
  return [
    ...(['amount', 'card'] as const).filter((role) => !roles.includes(role)),
    ...(directions.length === 1 ? [] : (['direction'] as const)),
  ];
}

// Django's tokeniser (`TOKEN`), to count the tokens of a saved part's text: numbers (with their
// separators and masks), words, line breaks and single signs; spaces only separate.
const TOKEN =
  /([*#xX]*[0-9]+(?:(?:[,./:-][*#xX]*|[*#xX]+)[0-9]+)*[*#xX]*)|((?:(?![0-9_])[\p{L}\p{N}])+)|(\n)|( )|(.)/gsu;

function tokenTexts(text: string): string[] {
  return [...text.matchAll(TOKEN)]
    .filter((match) => match[4] === undefined)
    .map((match) => match[0]);
}

/**
 * A saved template's marks on its own sample's tokens, so it opens in the builder as it was made.
 * Null when the parts don't walk the sample (the sample was changed by hand, say): the builder then
 * starts the marks again.
 */
export function rolesFromParts(
  tokens: readonly SmsToken[],
  parts: readonly SmsPart[],
): Role[] | null {
  const roles: Role[] = tokens.map(() => 'fixed');
  let index = 0;
  const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
  for (const part of parts) {
    const direction = part.kind === 'keyword' ? 'keyword_in' : part.kind;
    if (direction === 'fixed' || direction === 'keyword_in' || direction === 'keyword_out') {
      for (const text of tokenTexts(part.text ?? '')) {
        const token = tokens[index];
        if (!token || !same(token.text, text)) return null;
        roles[index] = direction !== 'fixed' && token.kind !== 'nl' ? direction : 'fixed';
        index += 1;
      }
    } else if (part.kind === 'ignore' && part.shape === 'line') {
      if (tokens[index]?.kind === 'nl' || index >= tokens.length) continue;
      roles[index] = 'rest';
      while (index < tokens.length && tokens[index]?.kind !== 'nl') index += 1;
    } else {
      const token = tokens[index];
      if (!token || token.kind === 'nl') return null;
      const kind = part.kind as ValueKind | 'ignore';
      if (kind !== 'ignore' && !token.fits.includes(kind)) return null;
      roles[index] = kind;
      index += 1;
    }
  }
  return index === tokens.length ? roles : null;
}
