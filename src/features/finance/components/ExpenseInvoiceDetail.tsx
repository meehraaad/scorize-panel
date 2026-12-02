import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { buttonClass } from '@/components/ui/buttonStyles';
import { useFormat } from '@/lib/i18n/useFormat';
import { safeHref } from '@/lib/url';
import type { Expense } from '../api';
import { useFinanceFormat } from '../format';

/**
 * One expense's invoice on the review page («فاکتورهای هزینه»), read only: what it was for, on
 * which account, who booked it, and its file. It is changed on «خروجی‌ها».
 */
export function ExpenseInvoiceDetail({
  expense,
  inSheet = false,
}: {
  expense: Expense;
  /** In a phone's sheet, whose title names the expense. */
  inSheet?: boolean;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const facts = [
    { key: 'category', value: t(`category.${expense.category}`) },
    { key: 'account', value: m.account(expense.account) },
    { key: 'at', value: f.dateTime(expense.at ?? expense.created_at) },
    { key: 'by', value: expense.by?.name ?? t('expenseInvoices.noOne') },
    {
      key: 'source',
      value: t(expense.withdrawal ? 'expenseInvoices.fromSms' : 'expenseInvoices.manual'),
    },
  ] as const;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {!inSheet && <h2 className="m-0 font-display text-lg font-bold">{expense.title}</h2>}
        <span className="font-display text-xl font-bold tabular-nums">
          {m.money(expense.amount, expense.currency)}
        </span>
      </div>
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2.5 text-sm">
        {facts.map((fact) => (
          <div key={fact.key} className="contents">
            <dt className="text-text-2">{t(`expenseInvoices.fact.${fact.key}`)}</dt>
            <dd className="m-0">{fact.value}</dd>
          </div>
        ))}
      </dl>
      {expense.note && <p className="m-0 text-sm leading-7 text-text-2">{expense.note}</p>}
      <div className="flex flex-wrap gap-2">
        {expense.file && (
          <a
            href={safeHref(expense.file)}
            target="_blank"
            rel="noreferrer"
            className={buttonClass('outline', 'text-sm')}
          >
            {t('expenseInvoices.open')}
          </a>
        )}
        <Link to="/finance/outgoing" className={buttonClass('quiet', 'text-sm')}>
          {t('expenseInvoices.toOutgoing')}
        </Link>
      </div>
    </div>
  );
}
