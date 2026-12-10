import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { useSearchParams } from '@/lib/router/searchParams';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { oldSiteUrl } from '@/lib/oldSite';
import { oldCrmPath, positive } from '../oldCrm';

/**
 * Shown on the panel page a seller was sent to from the old sales CRM (`?from=old-crm`): a way back
 * to the old page (lang sets a cookie that keeps them there for 30 days), and a close that drops it.
 */
export function OldCrmNotice() {
  const { t } = useTranslation('sales');
  const [params, setParams] = useSearchParams();
  const customer = positive(useParams().id);
  if (params.get('from') !== 'old-crm') return null;
  const next = oldCrmPath(params.get('old'), customer, positive(params.get('payment')));
  const href = oldSiteUrl(`/profile/crm/stay-old/?next=${encodeURIComponent(next)}`);
  const close = () =>
    setParams(
      (current) => {
        current.delete('from');
        current.delete('old');
        return current;
      },
      { replace: true },
    );
  return (
    <Notice tone="info">
      <div className="flex items-center gap-3">
        <p className="m-0 min-w-0 flex-1">
          {t('oldCrm.notice')}
          {' · '}
          <a href={href} className="font-semibold underline underline-offset-4">
            {t('oldCrm.back')}
          </a>
        </p>
        <IconButton
          icon="close"
          tone="inherit"
          aria-label={t('oldCrm.close')}
          tip=""
          onClick={close}
        />
      </div>
    </Notice>
  );
}
