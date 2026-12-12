import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from '@/lib/router/searchParams';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { agreementQuery, handoffQuery, paymentsQuery, purchasesQuery } from './api';
import { AgreementDesk } from './components/AgreementDesk';
import { ContractJourney } from './components/ContractJourney';
import { CustomerInstalments } from './components/CustomerInstalments';
import CustomerPaymentsPage from './CustomerPaymentsPage';
import CustomerPurchasesPage from './CustomerPurchasesPage';
import { useCustomerId } from './useCustomerId';

/**
 * The "contract and money" tab: the contract's path to active (where the seller picks how the
 * customer signs), the agreement desk while an offer is being agreed, the contract's instalments
 * (each paid online, by card transfer or in cash), then what the customer bought and their invoices.
 * One tab instead of two (canvas boards Money, EmptyMoney and AgreeSales).
 */
export default function CustomerMoneyPage() {
  const { t } = useTranslation('sales');
  const id = useCustomerId();
  const { data: purchases } = useSuspenseQuery(purchasesQuery(id));
  const { data: payments } = useSuspenseQuery(paymentsQuery(id));
  const { data: agreement } = useSuspenseQuery(agreementQuery(id));
  const { data: handoff } = useSuspenseQuery(handoffQuery(id));
  const [, setParams] = useSearchParams();

  if (
    purchases.items.length === 0 &&
    payments.results.length === 0 &&
    payments.instalments.length === 0 &&
    !agreement &&
    !handoff.contract
  )
    return (
      <EmptyState
        variant="card"
        icon="card"
        title={t('money.emptyTitle')}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() =>
                setParams(
                  (current) => {
                    current.set('sell', 'all');
                    return current;
                  },
                  { replace: true },
                )
              }
            >
              {t('customer.newSale.product')}
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                setParams(
                  (current) => {
                    current.set('contract', 'new');
                    return current;
                  },
                  { replace: true },
                )
              }
            >
              {t('customer.newSale.offer')}
            </Button>
          </div>
        }
      >
        {t('money.empty')}
      </EmptyState>
    );

  return (
    <>
      <ContractJourney customer={id} />
      <AgreementDesk customer={id} />
      <CustomerInstalments data={payments} />
      <CustomerPurchasesPage />
      <CustomerPaymentsPage />
    </>
  );
}
