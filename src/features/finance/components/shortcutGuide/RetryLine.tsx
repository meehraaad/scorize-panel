import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';

/** A failed load or request: what went wrong and a button to ask again, on the spot. */
export function RetryLine({
  message,
  onRetry,
  busy = false,
}: {
  message: string;
  onRetry: () => void;
  busy?: boolean;
}) {
  const { t } = useTranslation('finance');
  return (
    <div className="flex flex-col items-center gap-2" role="alert">
      <span className="text-bad text-sm">{message}</span>
      <Button variant="outline" disabled={busy} onClick={onRetry}>
        {t('devices.setup.retry')}
      </Button>
    </div>
  );
}
