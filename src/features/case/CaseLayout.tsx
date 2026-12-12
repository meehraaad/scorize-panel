import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Outlet } from 'react-router';
import { PageStack } from '@/components/ui/PageColumns';
import { SectionNav } from '@/components/ui/SectionNav';
import { accessQuery } from '@/lib/applicant/access';
import { PHONE_QUERY, useMediaQuery } from '@/lib/useMediaQuery';

const SECTIONS = ['documents', 'applications', 'contract'] as const;
/** Without a contract the switch leads with the contract: what to sign, then where to apply. */
const GUEST_SECTIONS = ['contract', 'applications', 'documents'] as const;

// Whole class names, so Tailwind sees them.
const GUEST_HERO_TABS = [
  'group-has-[[data-guest-hero]]/panel:[&_nav]:rounded-full group-has-[[data-guest-hero]]/panel:[&_nav]:p-[3px] group-has-[[data-guest-hero]]/panel:[&_a]:min-h-9 group-has-[[data-guest-hero]]/panel:[&_a]:rounded-full',
  'group-has-[[data-guest-hero]]/panel:[&_a[aria-current=page]]:font-bold group-has-[[data-guest-hero]]/panel:[&_a[aria-current=page]]:shadow-none',
  'max-lg:group-has-[[data-guest-hero]]/panel:[&_nav]:bg-white/8 max-lg:group-has-[[data-guest-hero]]/panel:[&_nav]:ring-1 max-lg:group-has-[[data-guest-hero]]/panel:[&_nav]:ring-white/12',
  'max-lg:group-has-[[data-guest-hero]]/panel:[&_a]:text-white/75 max-lg:group-has-[[data-guest-hero]]/panel:[&_a[aria-current=page]]:bg-white',
  'max-lg:group-has-[[data-guest-hero]]/panel:[&_a[aria-current=page]]:text-[#6e1050]',
  'lg:group-has-[[data-guest-hero]]/panel:flex lg:group-has-[[data-guest-hero]]/panel:justify-center lg:group-has-[[data-guest-hero]]/panel:[&_nav]:bg-surface lg:group-has-[[data-guest-hero]]/panel:[&_nav]:ring-1',
  'lg:group-has-[[data-guest-hero]]/panel:[&_nav]:ring-hair lg:group-has-[[data-guest-hero]]/panel:[&_a]:px-6 lg:group-has-[[data-guest-hero]]/panel:[&_a[aria-current=page]]:text-white',
  'lg:group-has-[[data-guest-hero]]/panel:[&_a[aria-current=page]]:bg-linear-160',
  'lg:group-has-[[data-guest-hero]]/panel:[&_a[aria-current=page]]:from-[#4f0b39] lg:group-has-[[data-guest-hero]]/panel:[&_a[aria-current=page]]:to-[#951768]',
].join(' ');

/**
 * The applicant's «پرونده»: documents and writing, applications and results, contract and
 * payments, one switch on top (mockup «چهار تب پنل مشتری»). Phones share the row's width between
 * three short labels. Without a contract the order is قرارداد، اپلای‌ها، مدارک (2026-12-09).
 */
export default function CaseLayout() {
  const { t } = useTranslation();
  const phone = useMediaQuery(PHONE_QUERY);
  const guest = useQuery(accessQuery).data?.state === 'guest';
  return (
    <PageStack>
      {/* Above a page's backdrop. On the guest contract: round pills, light on its gradient on
          phones, a plum active pill on laptops (mockup «صفحهٔ قرارداد برای کاربر سرد»). */}
      {/* Hidden while an offer's desk fills the screen (state 2). */}
      <div
        className={`relative z-1 ${GUEST_HERO_TABS} group-has-[[data-offer-desk]]/panel:hidden max-lg:group-has-[[data-contract-focus]]/panel:hidden`}
      >
        <SectionNav
          label={t('panels.applicant.nav.caseSections')}
          look={phone ? 'track' : 'segmented'}
          sections={(guest ? GUEST_SECTIONS : SECTIONS).map((id) => ({
            id,
            to: `/${id}`,
            label: t(phone ? `panels.applicant.caseTabs.${id}` : `panels.applicant.nav.${id}`),
          }))}
        />
      </div>
      <Outlet />
    </PageStack>
  );
}
