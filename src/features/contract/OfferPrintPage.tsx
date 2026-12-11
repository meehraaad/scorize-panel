import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BackLink } from '@/components/ui/BackLink';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ContractSheet } from '@/components/sales/ContractSheet';
import { offerDocumentQuery } from './api';

/**
 * The offer's contract as it prints, from the offer screen's «دانلود PDF»: the same sheet the
 * seller prints. The panel's chrome and these buttons don't print; the browser's "Save as PDF"
 * makes the file.
 */
export default function OfferPrintPage() {
  const { t } = useTranslation('contract');
  const { data } = useSuspenseQuery(offerDocumentQuery);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <BackLink to="/contract">{t('offer.backToOffer')}</BackLink>
        <Button onClick={() => window.print()}>
          <Icon name="download" size={16} />
          {t('offer.pdf')}
        </Button>
      </div>
      <p className="m-0 text-small text-text-2 print:hidden">{t('offer.pdfHint')}</p>
      <ContractSheet doc={data} />
    </div>
  );
}
