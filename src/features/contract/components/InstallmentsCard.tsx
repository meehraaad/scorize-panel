import { useTranslation } from 'react-i18next';
import { InstalmentList } from '@/components/invoice/InstalmentList';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { SectionCard } from '@/components/ui/SectionCard';
import { useFormat } from '@/lib/i18n/useFormat';
import type { ContractData } from '../api';
import { useInstalmentViews } from './instalmentViews';

/**
 * Prepayment and instalments as one divided list: what is paid, what is due now and what comes
 * later, each with its own action: the one due now is paid on its own invoice (canvas "Finance
 * phase 2", Contract).
 */
export function InstallmentsCard({ contract }: { contract: ContractData }) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const { installments } = contract;
  const total = installments.reduce((sum, item) => sum + item.amount, 0);
  const paid = installments
    .filter((item) => item.status === 'paid')
    .reduce((sum, item) => sum + item.amount, 0);
  const free = contract.kind === 'turkey';
  const views = useInstalmentViews(installments);
  // Instalments are priced in the contract's currency.
  const money = (amount: number) =>
    f.price(amount, contract.currency, (value) => t('amount', { amount: value }));

  return (
    <SectionCard
      id="contract-installments"
      title={t('installments.title')}
      subtitle={t('installments.subtitle')}
      end={
        installments.length > 0 && (
          <dl className="m-0 flex gap-5 text-sm">
            <div className="flex flex-col gap-0.5">
              <dt className="text-text-2">{t('installments.paid')}</dt>
              <dd className="m-0 font-bold text-good">{money(paid)}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-text-2">{t('installments.left')}</dt>
              <dd className="m-0 font-bold">{money(total - paid)}</dd>
            </div>
          </dl>
        )
      }
    >
      {free ? (
        <div className="px-5 pb-5 lg:px-8 lg:pb-8">
          <p className="m-0 flex items-center gap-3 rounded-[18px] bg-good-tint px-5 py-[18px] text-[15px] leading-7">
            <Icon name="check" className="flex-none text-good" />
            {t('installments.free')}
          </p>
        </div>
      ) : installments.length === 0 ? (
        <EmptyState title={t('installments.emptyTitle')} icon="card">
          {t('installments.empty')}
        </EmptyState>
      ) : (
        <div className="pt-2">
          <InstalmentList items={views} label={t('installments.listLabel')} />
        </div>
      )}
    </SectionCard>
  );
}
