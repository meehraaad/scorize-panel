import { useTranslation } from 'react-i18next';
import { SigningChoice, type SigningChoiceText } from '@/components/agreement/SigningChoice';
import { Icon } from '@/components/ui/Icon';
import type { OfferSigning, OfferSigningMethod } from '@/lib/agreement/api';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { useChooseSigning } from '../api';

/**
 * How the customer signs: they pick in their panel, and the seller (or the manager) can pick for
 * them, the same three ways. Once signed with the code, it says when.
 */
export function SellerSigning({ signing, customer }: { signing: OfferSigning; customer: number }) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const choose = useChooseSigning(customer);
  const text: SigningChoiceText = {
    legend: t('agreement.sign.title'),
    address: t('agreement.sign.address'),
    addressNeeded: t('agreement.sign.addressNeeded'),
    saveAddress: t('agreement.sign.saveAddress'),
    method: {
      office: t('agreement.sign.method.office'),
      post: t('agreement.sign.method.post'),
      otp: t('agreement.sign.method.otp'),
    },
    hint: {
      office: t('agreement.sign.hint.office'),
      post: t('agreement.sign.hint.post'),
      otp: t('agreement.sign.hint.otp', { phone: signing.phone ?? '' }),
    },
  };
  const save = (method: OfferSigningMethod, to?: string) =>
    choose
      .mutateAsync({ method, ...(to === undefined ? {} : { address: to }) })
      .then(() => {
        toast.success(t('agreement.sign.saved'));
        return undefined;
      })
      .catch((error: unknown) => {
        const found = fieldErrors(error);
        if (found.address) return found.address;
        toast.error(t('error'));
        throw error;
      });

  return (
    <section aria-labelledby="agreement-signing" className="flex flex-col gap-3.5">
      <h3 id="agreement-signing" className="m-0 text-base font-bold">
        {t('agreement.sign.title')}
      </h3>
      {signing.signed_at ? (
        <p className="m-0 flex items-start gap-2 rounded-2xl bg-good-tint px-4 py-3 text-sm leading-7 text-good">
          <Icon name="fileCheck" size={18} className="mt-1 flex-none" />
          {t('agreement.sign.signed', { when: f.date(signing.signed_at) })}
        </p>
      ) : (
        <>
          <p className="m-0 text-sm leading-7 text-text-2">{t('agreement.sign.text')}</p>
          <SigningChoice
            signing={signing}
            address=""
            busy={choose.isPending}
            text={text}
            onSave={save}
          >
            {(picked) =>
              picked !== null && picked === signing.method ? (
                <p className="m-0 text-sm leading-7 text-text-2">
                  {t(`agreement.sign.chosen.${picked}`)}
                </p>
              ) : null
            }
          </SigningChoice>
        </>
      )}
    </section>
  );
}
