import { useTranslation } from 'react-i18next';
import { CallRequestButton } from '@/components/applicant/CallRequest';
import { Icon } from '@/components/ui/Icon';

/** "No time to upload?" in one tinted line: an advisor calls and asks for it all by phone. */
export function CallLine({ phone }: { phone: string | null }) {
  const { t } = useTranslation('documents');
  return (
    <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-0 rounded-[18px] bg-tint px-4 py-1.5 text-sm text-text lg:px-[18px]">
      <span aria-hidden="true" className="text-primary-text">
        <Icon name="phone" size={19} />
      </span>
      <span className="flex-[1_1_200px]">{t('newUser.call.text')}</span>
      <CallRequestButton
        label={t('newUser.call.button')}
        className="min-h-11 font-bold text-primary-text"
        phone={phone}
        topic="admission"
        page="documents"
        reason="guest"
      />
    </p>
  );
}
