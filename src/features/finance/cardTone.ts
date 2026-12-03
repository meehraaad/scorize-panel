import { CARD_TONES, type CardTone, type MaskedAccount } from './api';

/** Each bank's own card colour, as the design board draws them (others take the next free one). */
const BANK_TONE: Record<string, CardTone> = {
  ملت: 'wine',
  سامان: 'navy',
  پاسارگاد: 'bronze',
  ملی: 'forest',
  تجارت: 'teal',
  صادرات: 'violet',
  رسالت: 'rust',
  آینده: 'slate',
};

/** The class pair that paints a card: `bg-account` reads the tone's two colours. */
export const TONE_CLASS: Record<CardTone, string> = {
  wine: 'bg-account tone-wine',
  navy: 'bg-account tone-navy',
  bronze: 'bg-account tone-bronze',
  forest: 'bg-account tone-forest',
  teal: 'bg-account tone-teal',
  violet: 'bg-account tone-violet',
  slate: 'bg-account tone-slate',
  rust: 'bg-account tone-rust',
};

type Toned = Pick<MaskedAccount, 'id' | 'bank'> & { color?: CardTone | '' };

const fallback = (account: Toned): CardTone =>
  BANK_TONE[account.bank] ?? CARD_TONES[account.id % CARD_TONES.length] ?? 'wine';

/**
 * Each card's colour among the cards shown together: the one its holder picked, else its bank's; two
 * accounts of one bank don't share it (the later one, by id, takes the next free colour). The same
 * account gets the same colour on its own page when `shown` is the same list.
 */
export function cardTones(shown: readonly Toned[]): Map<number, CardTone> {
  const tones = new Map<number, CardTone>();
  const used = new Set<CardTone>();
  // Picked colours first: they are the holder's choice and never move.
  for (const account of shown) {
    if (account.color) {
      tones.set(account.id, account.color);
      used.add(account.color);
    }
  }
  for (const account of [...shown].sort((a, b) => a.id - b.id)) {
    if (tones.has(account.id)) continue;
    let tone = fallback(account);
    if (used.has(tone)) tone = CARD_TONES.find((next) => !used.has(next)) ?? tone;
    tones.set(account.id, tone);
    used.add(tone);
  }
  return tones;
}

/** One account's colour on its own (its page): picked, else its bank's. */
export const cardTone = (account: Toned): CardTone => account.color || fallback(account);
