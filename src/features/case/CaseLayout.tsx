import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { PageStack } from '@/components/ui/PageColumns';
import { SectionNav } from '@/components/ui/SectionNav';
import { PHONE_QUERY, useMediaQuery } from '@/lib/useMediaQuery';

const SECTIONS = ['documents', 'applications', 'contract'] as const;

/**
 * The applicant's «پرونده»: documents and writing, applications and results, contract and
 * payments, one switch on top (mockup «چهار تب پنل مشتری»). Phones share the row's width between
 * three short labels.
 */
export default function CaseLayout() {
  const { t } = useTranslation();
  const phone = useMediaQuery(PHONE_QUERY);
  return (
    <PageStack>
      <SectionNav
        label={t('panels.applicant.nav.caseSections')}
        look={phone ? 'track' : 'segmented'}
        sections={SECTIONS.map((id) => ({
          id,
          to: `/${id}`,
          label: t(phone ? `panels.applicant.caseTabs.${id}` : `panels.applicant.nav.${id}`),
        }))}
      />
      <Outlet />
    </PageStack>
  );
}
