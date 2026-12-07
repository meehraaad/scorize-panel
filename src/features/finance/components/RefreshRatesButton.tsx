import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { financeError } from '../errors';
import type { LiveRates } from '../settingsApi';
import { useRefreshRates } from '../settingsMutations';

/** «۱۲:۰۰ امروز» or «فردا», for the next daily call. */
function useNextCall() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  return (at: string) =>
    t(
      new Date(at).toDateString() === new Date().toDateString()
        ? 'live.nextToday'
        : 'live.nextTomorrow',
      {
        time: f.time(at),
      },
    );
}

/**
 * «به‌روزرسانی (N)»: one more call to Navasan, for managers of every account. In the rates bubble
 * and on the settings page's key card (the only way in before any rate is stored). Used up, it
 * says which limit and when the next rates come.
 */
export function RefreshRatesButton({ data, wide = false }: { data: LiveRates; wide?: boolean }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const next = useNextCall();
  const refresh = useRefreshRates();
  const left = data.refreshes_left ?? 0;
  if (!data.can_refresh) return null;

  const run = () =>
    refresh.mutate(undefined, {
      onSuccess: (answer) => {
        if (answer.status === 'failing') toast.error(t('live.refreshFailed'));
        else toast.success(t('live.refreshed'));
      },
      onError: (error) => {
        const status = error instanceof ApiError ? error.status : 0;
        const code =
          error instanceof ApiError ? (error.body as { code?: unknown } | null)?.code : undefined;
        toast.error(
          status === 429
            ? t(code === 'monthly_limit' ? 'live.monthReached' : 'live.limitReached')
            : status === 503
              ? t('live.notConfigured')
              : status === 409
                ? t('live.notNavasan')
                : t(financeError(error)),
        );
      },
    });

  if (left > 0)
    return (
      <Button
        variant={data.status === 'failing' ? 'primary' : 'outline'}
        shape="rounded"
        className="gap-1.5"
        onClick={run}
        disabled={refresh.isPending}
        aria-label={t('live.refreshLabel', { n: f.number(left) })}
      >
        <Icon name="retry" size={14} />
        {t(data.status === 'failing' ? 'live.retry' : 'live.refresh', { n: f.number(left) })}
      </Button>
    );
  return (
    <span className={`flex flex-col gap-1.5 ${wide ? 'w-full' : ''}`}>
      <Button variant="outline" shape="rounded" disabled className={wide ? 'w-full' : ''}>
        {t(data.refresh_block === 'month' ? 'live.monthUsedUp' : 'live.usedUp')}
      </Button>
      {data.next_at && <span className="text-[12px] text-text-2">{next(data.next_at)}</span>}
    </span>
  );
}
