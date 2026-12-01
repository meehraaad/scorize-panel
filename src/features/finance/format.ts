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

/** The finance pages' own formats on top of `useFormat`: tomans, an amount in its currency, an account. */
export function useFinanceFormat() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const toman = (amount: number) => t('toman', { amount: f.number(amount) });
  return {
    toman,
    /** An amount in its own currency (the toman through the page's own words). */
    money: (amount: number, currency: Currency) =>
      f.price(amount, CURRENCY_CODE[currency], (value) => t('toman', { amount: value })),
    /** «ملت •••• ۴۴۲۱»: the bank (or the account's title) and the number's last 4 digits. */
    account: (account: MaskedAccount | null) =>
      account
        ? t('accountTail', {
            name: account.bank || account.title,
            tail: f.digits(account.tail),
          })
        : t('noAccount'),
    /** A payment's invoice number as people read it: «#۴۸۲۱۷». */
    invoice: (id: number) => `#${f.digits(String(id))}`,
  };
}
