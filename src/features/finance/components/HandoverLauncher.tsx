import { useQuery } from '@tanstack/react-query';
import { cashQuery } from '../api';
import HandoverDialog from './HandoverDialog';

/**
 * «تحویل نقد» from a page that hasn't loaded the cash boxes (the transactions list): reads them,
 * then opens the handover form. Nothing shows until they are here (a fast read).
 */
export default function HandoverLauncher({ onClose }: { onClose: () => void }) {
  const cash = useQuery(cashQuery);
  return cash.data ? <HandoverDialog data={cash.data} onClose={onClose} /> : null;
}
