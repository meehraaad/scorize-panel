import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Notice } from '@/components/ui/Notice';
import { buttonClass } from '@/components/ui/buttonStyles';
import type { ContractData } from '../api';

export function BillingActivation({ steps }: { steps: ContractData['steps'] }) {
  const { t } = useTranslation('billing');

  return (
    <Notice tone="info">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <strong>{t('activation.pending')}</strong>
          {steps?.signed === false && <p className="m-0">{t('activation.scanPending')}</p>}
        </div>
        <Link to="/contract" className={buttonClass('soft')}>
          {t('activation.contract')}
        </Link>
      </div>
    </Notice>
  );
}
