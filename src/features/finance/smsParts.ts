import type { PartShape, SmsPart, SmsToken, ValueKind } from './api';

/**
 * The bank-SMS builder's model: the manager marks each token of a sample message, and the marks
 * become a template's `parts` (lang `finance/sms_templates.py`). Runs of fixed tokens join into one
 * fixed part; Django splits its text into tokens again, so the spaces between them don't matter.
 * `rest` is «the rest of the line» (an ignored part of shape `line`): it covers the line's
 * following tokens. A line break is always fixed text.
 */
export type Role = 'fixed' | 'keyword_in' | 'keyword_out' | ValueKind | 'ignore' | 'rest';

/**
 * The word that says which way the money went, as it is in this sample: money in or money out. A
 * template marks one; the bank's word for the other way is typed beside it (`other`), so one
 * template reads both.
 */
export const DIRECTION_ROLES = ['keyword_in', 'keyword_out'] as const;
export type DirectionRole = (typeof DIRECTION_ROLES)[number];

export const isDirection = (role: Role | undefined): role is DirectionRole =>
  role === 'keyword_in' || role === 'keyword_out';

// The usual pairs, to fill the other way's word in (the manager can change it).
const PAIRS: Record<string, string> = {
  واریز: 'برداشت',
  برداشت: 'واریز',
  '+': '-',
  '-': '+',
  بستانکار: 'بدهکار',
  بدهکار: 'بستانکار',
};

/** The bank's likely word for the other way, or empty. */
export function guessOther(word: string): string {
  return PAIRS[word.trim()] ?? '';
}

/** A direction part's words (`in`, `out`); the older one-way kinds have one. */
export function wordsOf(part: SmsPart): { in: string; out: string } {
  if (part.kind === 'keyword' || part.kind === 'keyword_in')
    return { in: part.text ?? '', out: '' };
  if (part.kind === 'keyword_out') return { in: '', out: part.text ?? '' };
  return { in: part.in ?? '', out: part.out ?? '' };
}

const DIRECTION_KINDS = new Set(['direction', 'keyword', 'keyword_in', 'keyword_out']);

/** The saved word for the other way than `role` (what the builder's field opens with). */
export function otherWordOf(parts: readonly SmsPart[], role: DirectionRole): string {
  const part = parts.find((item) => DIRECTION_KINDS.has(item.kind));
  if (!part) return '';
  const words = wordsOf(part);
  return role === 'keyword_in' ? words.out : words.in;
}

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

/**
 * The template's parts from the marks. A direction word (one token, or a run of them) becomes one
 * `direction` part with `other`, the bank's word for the other way (left out when empty: the
 * template then reads one way only).
 */
export function buildParts(
  tokens: readonly SmsToken[],
  roles: readonly Role[],
  other = '',
): SmsPart[] {
  const parts: SmsPart[] = [];
  const covered = coveredBy(tokens, roles);
  let fixed: string[] = [];
  let word: { role: DirectionRole; texts: string[] } | null = null;
  const flushWord = () => {
    if (!word) return;
    const own = word.texts.join(' ');
    const otherWord = other.trim();
    const [wordIn, wordOut] = word.role === 'keyword_in' ? [own, otherWord] : [otherWord, own];
    parts.push({
      kind: 'direction',
      ...(wordIn ? { in: wordIn } : {}),
      ...(wordOut ? { out: wordOut } : {}),
    });
    word = null;
  };
  const flush = () => {
    const text = fixed.join(' ').replace(/ ?\n ?/g, '\n');
    if (text.trim() || text.includes('\n')) parts.push({ kind: 'fixed', text });
    fixed = [];
  };
  tokens.forEach((token, index) => {
    if (covered[index]) return;
    const role = token.kind === 'nl' ? 'fixed' : (roles[index] ?? 'fixed');
    if (isDirection(role) && word?.role === role) {
      word.texts.push(token.text);
      return;
    }
    flushWord();
    if (role === 'fixed') {
      fixed.push(token.text);
      return;
    }
    flush();
    if (isDirection(role)) word = { role, texts: [token.text] };
    else if (role === 'ignore') parts.push({ kind: 'ignore', shape: 'token' });
    else if (role === 'rest') parts.push({ kind: 'ignore', shape: 'line' });
    else if (role === 'date' || role === 'datetime')
      parts.push({ kind: role, shape: dateShape(token.text, role) });
    else parts.push({ kind: role });
  });
  flushWord();
  flush();
  return parts;
}

/**
 * What a template still lacks before it can read anything: Django needs an amount, a card and one
 * direction word (two is also wrong: `direction`). Next tokens of one mark are one word.
 */
export function missingRoles(roles: readonly Role[]): ('amount' | 'card' | 'direction')[] {
  const directions = roles.filter((role, index) => isDirection(role) && roles[index - 1] !== role);
  return [
    ...(['amount', 'card'] as const).filter((role) => !roles.includes(role)),
    ...(directions.length === 1 ? [] : (['direction'] as const)),
  ];
}

/**
 * Why marks that have everything still don't make a template (Django's `compile_parts` rules), so
 * the builder can say what to change; null when nothing here is wrong.
 */
export function templateProblem(
  tokens: readonly SmsToken[],
  roles: readonly Role[],
  other: string,
): 'dateTwice' | 'twice' | 'sameWords' | null {
  const count = (role: Role) => roles.filter((value) => value === role).length;
  if (
    count('date') > 1 ||
    count('time') > 1 ||
    count('datetime') > 1 ||
    (count('datetime') > 0 && count('date') + count('time') > 0)
  )
    return 'dateTwice';
  if (count('balance') > 1 || count('reference') > 1) return 'twice';
  const own = tokens.filter((_, index) => isDirection(roles[index])).map((token) => token.text);
  const theirs = tokenTexts(other.trim());
  const shorter = Math.min(own.length, theirs.length);
  const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
  if (
    theirs.length &&
    own.slice(0, shorter).every((text, index) => same(text, theirs[index] ?? ''))
  )
    return 'sameWords';
  return null;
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
    if (DIRECTION_KINDS.has(part.kind)) {
      // Whichever of its words this sample has.
      const words = wordsOf(part);
      const found = (
        [
          ['keyword_in', words.in],
          ['keyword_out', words.out],
        ] as const
      ).find(
        ([, word]) =>
          word &&
          tokenTexts(word).every((text, offset) => {
            const token = tokens[index + offset];
            return token !== undefined && same(token.text, text);
          }),
      );
      if (!found) return null;
      const end = index + tokenTexts(found[1]).length;
      for (; index < end; index += 1)
        roles[index] = tokens[index]?.kind === 'nl' ? 'fixed' : found[0];
    } else if (part.kind === 'fixed') {
      for (const text of tokenTexts(part.text ?? '')) {
        const token = tokens[index];
        if (!token || !same(token.text, text)) return null;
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

/** The sample's tokens line by line, each with its index (line breaks themselves are not shown). */
export function splitLines(tokens: SmsToken[]) {
  const lines: { token: SmsToken; index: number }[][] = [[]];
  tokens.forEach((token, index) => {
    if (token.kind === 'nl') lines.push([]);
    else lines.at(-1)?.push({ token, index });
  });
  return lines.filter((line) => line.length > 0);
}
