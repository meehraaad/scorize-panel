import { useTranslation } from 'react-i18next';
import { useFormat } from '@/lib/i18n/useFormat';
import type { SaleAccount } from '../api';

/**
 * The card a card transfer goes to, as the customer will see it, masked for the seller: the bank,
 * the last four digits and the exact amount (the sale form's preview and the handoff).
 */
export function SaleCard({ account, amount }: { account: SaleAccount; amount: string }) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-hero p-5 text-on-hero">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold">{account.bank || account.title}</span>
        <span className="opacity-80">{t('sell.previewCard')}</span>
      </div>
      <span dir="ltr" className="text-end text-xl font-bold tracking-[0.12em] tabular-nums">
        •••• {f.digits(account.tail)}
      </span>
      <span className="text-sm opacity-85">{amount}</span>
    </div>
  );
}
