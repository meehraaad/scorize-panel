import { useTranslation } from 'react-i18next';
import type { ChipTone } from '@/components/ui/Chip';
import { useFormat } from '@/lib/i18n/useFormat';
import {
  CURRENCY_CODE,
  type Currency,
  type Deposit,
  type HandoverSide,
  type MaskedAccount,
  type MatchState,
} from './api';

export const MATCH_TONE: Record<MatchState, ChipTone> = {
  one: 'good',
  none: 'warn',
  several: 'info',
};
export const DEPOSIT_TONE: Record<Deposit['state'], ChipTone> = {
  one: 'good',
  none: 'warn',
  several: 'info',
  late: 'danger',
  dismissed: 'neutral',
  used: 'neutral',
};

/** A handover's side: a cash box by its holder's name, a bank account (or a box with no holder) by its title. */
export const sideName = (side: HandoverSide) =>
  side.kind === 'cash' && side.holder ? side.holder.name : side.title;

export type Sign = '+' | '−';

/**
 * A signed number kept left to right in Persian text (LRI … PDI): the sign stays stuck to the
 * digits on their left wherever the text around it flows, so + and − land on the same side.
 */
const ltr = (text: string) => `\u2066${text}\u2069`;

/** The finance pages' own formats on top of `useFormat`: tomans, an amount in its currency, an account. */
export function useFinanceFormat() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const toman = (amount: number) => t('toman', { amount: f.number(amount) });
  const money = (amount: number, currency: Currency) =>
    f.price(amount, CURRENCY_CODE[currency], (value) => t('toman', { amount: value }));
  return {
    toman,
    /** An amount in its own currency (the toman through the page's own words). */
    money,
    /**
     * Money in or out with its sign («−۲۵۰٬۰۰۰ تومان», «+€۱٬۵۰۰»): the sign and digits as one
     * left-to-right piece, the toman's word outside it. Zero has no sign. No currency: the number.
     */
    signed: (sign: Sign, amount: number, currency?: Currency) => {
      if (!amount) return currency ? money(0, currency) : f.number(0);
      if (!currency) return ltr(`${sign}${f.number(amount)}`);
      return currency === 'toman'
        ? t('toman', { amount: ltr(`${sign}${f.number(amount)}`) })
        : ltr(`${sign}${money(amount, currency)}`);
    },
    /**
     * A row's amount as the boards print it in lists: tomans from a million up in millions
     * («+۴٫۵ م»), everything else in full; `''`: no sign (a balance).
     */
    short: (sign: Sign | '', amount: number, currency: Currency) =>
      currency === 'toman' && amount >= 1_000_000
        ? ltr(
            `${sign}${t('millionShort', { amount: f.number(Math.round(amount / 100_000) / 10) })}`,
          )
        : currency === 'toman'
          ? t('toman', { amount: ltr(`${sign}${f.number(amount)}`) })
          : ltr(`${sign}${money(amount, currency)}`),
    /** An account by its nickname («ملت شرکت»). */
    account: (account: MaskedAccount | null) => (account ? account.name : t('noAccount')),
    /** Its details for a hint or hover: «ملت •••• ۴۴۲۱» (a cash box: nothing). */
    accountDetail: (account: MaskedAccount | null) =>
      account?.tail
        ? t('accountTail', { name: account.bank || account.title, tail: f.digits(account.tail) })
        : '',
    /** A payment's invoice number as people read it: «#۴۸۲۱۷». */
    invoice: (id: number) => `#${f.digits(String(id))}`,
  };
}
