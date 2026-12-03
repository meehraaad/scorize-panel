import type { Currency } from './api';

/** Each currency's own tint for its mark (design boards: $ green, € blue, C$ red). */
export const CURRENCY_TINT: Record<Currency, string> = {
  toman: 'bg-tint text-primary-text',
  usd: 'bg-good-tint text-good',
  eur: 'bg-info-tint text-info',
  cad: 'bg-danger-tint text-danger',
  pound: 'bg-warn-tint text-warn',
};
