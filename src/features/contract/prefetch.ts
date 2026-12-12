import { queryClient } from '@/lib/api/queryClient';
import { prefetchQueries } from '@/lib/router/lazyPage';
import { cashPricesQuery, paymentQuery } from './api';

/**
 * A contract instalment opens on cash, which shows its cash prices: they start as soon as the
 * invoice arrives and says it takes cash, not after the page renders.
 */
export function prefetchCashPrices(id: number) {
  queryClient
    .query(paymentQuery(id))
    .then((payment) => {
      if (payment && 'cash_allowed' in payment && payment.cash_allowed)
        prefetchQueries([cashPricesQuery(id)]);
    })
    .catch(() => undefined);
}
