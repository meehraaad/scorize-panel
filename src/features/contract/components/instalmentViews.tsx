import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { InstalmentView } from '@/components/invoice/InstalmentList';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Chip } from '@/components/ui/Chip';
import { useFormat } from '@/lib/i18n/useFormat';
import type { Installment } from '../api';

/**
 * The customer's instalments as the shared list shows them, each with what they can do: pay the
 * one due now (its own invoice), open a paid one's invoice or the receipt in review, or nothing
 * yet. `current`: the invoice on screen (a payment id), whose row has no link to itself.
 */
export function useInstalmentViews(items: Installment[], current?: number) {
  const { t } = useTranslation('contract');
  const f = useFormat();

  return items.map((item): InstalmentView => {
    const name =
      item.number === 0
        ? t('installments.prepayment')
        : t('installments.number', { n: f.number(item.number) });
    const when =
      item.status === 'review'
        ? t('installments.status.review')
        : item.status === 'paid' && item.paid_at
          ? t('installments.paidOn', { date: f.date(item.paid_at) })
          : item.due_date
            ? t('installments.dueOn', { date: f.date(item.due_date) })
            : [item.condition, item.note].filter(Boolean).join('، ');
    const invoice = item.payment_id === null ? null : `/payments/${String(item.payment_id)}`;
    const here = item.payment_id !== null && item.payment_id === current;
    let action;
    if (item.status === 'upcoming') action = <Chip tone="neutral">{t('installments.notYet')}</Chip>;
    else if (invoice && !here && item.status === 'due')
      action = (
        <Link to={invoice} className={buttonClass('primary')}>
          {t('installments.pay', { name })}
        </Link>
      );
    else if (invoice && !here)
      action = (
        <Link
          to={invoice}
          className={buttonClass('quiet')}
          aria-label={t('installments.invoiceOf', { name })}
        >
          {item.status === 'review' ? t('installments.details') : t('installments.invoice')}
        </Link>
      );
    return {
      id: item.id,
      number: f.number(item.number),
      state: item.status,
      name,
      when,
      amount: f.price(item.amount, item.currency, (amount) => t('amount', { amount })),
      action,
    };
  });
}

/** The row (instalment id) of the invoice on screen. */
export const currentRow = (items: Installment[], payment: number) =>
  items.find((item) => item.payment_id === payment)?.id;
