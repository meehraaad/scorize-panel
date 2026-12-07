import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Outlet, useParams } from 'react-router';
import { PageStack } from '@/components/ui/PageColumns';
import { SectionNav } from '@/components/ui/SectionNav';
import { useFormat } from '@/lib/i18n/useFormat';
import { approvalsQuery } from '../api';
import { CONTRACTS_AREA, salesPath } from '../paths';

const SECTIONS = ['templates', 'agreements', 'list'] as const;

/**
 * The manager's «قراردادها» (round 3): the contracts' text and kinds, the agreement desk (with how
 * many offers wait there) and every customer's contract with its status.
 */
export default function ContractsLayout() {
  const { t } = useTranslation('sales');
  const f = useFormat();
  // A contract's editor has its own way back; the sub-tabs are for the three lists.
  const editing = useParams().kind !== undefined;
  // The route starts it, so the number is there with the tabs (and the desk reads the same copy).
  const waiting = useQuery(approvalsQuery).data?.drafts.length;
  return (
    <PageStack>
      {!editing && (
        <SectionNav
          label={t('manager.contractsArea.nav')}
          sections={SECTIONS.map((id) => ({
            id,
            to: salesPath(`${CONTRACTS_AREA}/${id}`),
            label: t(`manager.contractsArea.section.${id}`),
            end: true,
            count: id === 'agreements' && waiting ? f.number(waiting) : undefined,
          }))}
        />
      )}
      <Outlet />
    </PageStack>
  );
}
