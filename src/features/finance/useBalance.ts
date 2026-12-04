import type { Currency } from './api';
import { useFinanceFormat } from './format';

/** A balance as people read it: below zero with its sign as one piece («−۱۸٬۴۰۰٬۰۰۰ تومان»). */
export function useBalance() {
  const m = useFinanceFormat();
  return (amount: number, currency: Currency) =>
    amount < 0 ? m.signed('−', -amount, currency) : m.money(amount, currency);
}
