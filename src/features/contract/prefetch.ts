import { queryClient } from '@/lib/api/queryClient';
import { prefetchQueries } from '@/lib/router/lazyPage';
import { cashBoxesQuery, paymentQuery } from './api';

/**
 * A contract instalment opens on cash, which shows its cash boxes: they start as soon as the
 * invoice arrives and says it takes cash, not after the page renders.
 */
export function prefetchCashBoxes(id: number) {
  queryClient
    .query(paymentQuery(id))
    .then((payment) => {
      if (payment && 'cash_allowed' in payment && payment.cash_allowed)
        prefetchQueries([cashBoxesQuery(id)]);
    })
    .catch(() => undefined);
}
