import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CallRequestButton } from '@/components/applicant/CallRequest';
import { Icon } from '@/components/ui/Icon';
import type { ApplicantAccess } from '@/lib/applicant/access';

/** The bar's main button (gold CTA) and second button (plum outline), and the bar itself. */
export const BAR_MAIN =
  'inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-cta-gold text-sm font-bold transition-[filter] hover:brightness-105';
export const BAR_SECOND =
  'inline-flex h-12 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-primary/35 bg-surface px-[18px] text-[13px] font-semibold text-primary-text';

export const BAR =
  'fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-20 mx-auto flex max-w-lg gap-1.5 rounded-full glass-bar p-1.5 lg:bottom-6 lg:max-w-[460px] print:hidden';

/**
 * A guest page's one action, always on screen (above the tabs on phones, at the foot of the window
 * on laptops): upload the documents, or ask for a call. Every contract starts with one of the two.
 */
export function GuestActionBar({ access, page }: { access: ApplicantAccess; page: string }) {
  const { t } = useTranslation('contract');
  return (
    <div className={BAR}>
      <Link to="/documents" className={BAR_MAIN}>
        <Icon name="upload" size={17} />
        {t('guest.cold.upload')}
      </Link>
      <CallRequestButton
        label={t('guest.cold.call')}
        className={BAR_SECOND}
        phone={access.phone}
        topic="admission"
        page={page}
        reason="guest"
      />
    </div>
  );
}
