import { useLocation } from 'react-router';
import { casesPath } from './paths';

const EXECUTIVE_CUSTOMERS = '/executive/customers';

/**
 * Links to the list of cases from pages both panels show (today, reports): the executive panel's
 * customers list there (it filters by stage, not by the email bot), the supervisor panel's case
 * list here.
 */
export function useCaseListPath() {
  const executive = useLocation().pathname.startsWith('/executive');
  return (stage?: string, bot?: 'on' | 'off') => {
    if (!executive) return casesPath(stage, bot);
    return stage ? `${EXECUTIVE_CUSTOMERS}?stage=${stage}` : EXECUTIVE_CUSTOMERS;
  };
}
