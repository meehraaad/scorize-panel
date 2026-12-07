import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { financeError } from '../errors';
import { warningOf } from '../liveWarning';
import type { LiveRates } from '../settingsApi';
import { useRefreshRates } from '../settingsMutations';
import { RateChange } from './RateChange';

const KNOWN_ERRORS = new Set([
  'unauthorized',
  'limit',
  'unavailable',
  'bad_data',
  'far',
  'network',
]);

/** «امروز ۱۲:۰۰», else the day and time. */
function useWhen() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  return (at: string) =>
    new Date(at).toDateString() === new Date().toDateString()
      ? t('live.today', { time: f.time(at) })
      : f.dateTime(at);
}

/**
 * The rates bubble's list (canvas «Finance live rates», boards Main and States): each currency in
 * tomans with its change since yesterday, when and where from, what is wrong (a failed call, old
 * rates, the key's renewal) and, for managers of every account, the day's refreshes.
 */
export default function RatesList({ data, sheet = false }: { data: LiveRates; sheet?: boolean }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const when = useWhen();
  const warning = warningOf(data);
  const usd = data.rates.find((rate) => rate.currency === 'usd');
  const source = data.source === 'navasan' ? t('live.navasan') : t('live.tgju');

  return (
    <div className={`flex flex-col ${sheet ? 'gap-2' : ''}`}>
      {!sheet && (
        <div className="flex items-baseline justify-between gap-3 px-4 pt-4 pb-1.5">
          <h2 className="m-0 text-[15px] font-bold">{t('live.title')}</h2>
          <span className="text-[12px] text-text-2">{t('live.market')}</span>
        </div>
      )}
      {warning && (
        <div className={sheet ? '' : 'px-3 pt-2'}>
          <WarningNotice data={data} warning={warning} />
        </div>
      )}
      <ul aria-label={t('live.title')} className={`m-0 list-none p-0 ${sheet ? '' : 'px-2 py-1'}`}>
        {data.rates.map((rate) => (
          <li
            key={rate.currency}
            className={`grid grid-cols-[1fr_auto_4.5rem] items-center gap-2 border-t border-hair first:border-t-0 ${
              sheet ? 'py-3 text-[15px]' : 'px-2 py-2.5 text-sm'
            }`}
          >
            <span>{t(`currency.${rate.currency}`)}</span>
            <strong className="tabular-nums">
              {rate.toman === null ? '—' : t('toman', { amount: f.number(rate.toman) })}
            </strong>
            <span className="text-end text-[12px]">
              {rate.change ? (
                <RateChange change={rate.change} />
              ) : (
                <span className="text-text-2">
                  <span aria-hidden="true">—</span>
                  <span className="sr-only">{t('live.noChange')}</span>
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <Footer data={data} sheet={sheet} when={usd?.at ? when(usd.at) : null} source={source} />
    </div>
  );
}

function WarningNotice({
  data,
  warning,
}: {
  data: LiveRates;
  warning: NonNullable<ReturnType<typeof warningOf>>;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  if (warning === 'renew')
    return (
      <Notice tone="warn">
        {t('live.renew', { date: data.key_reminder_on ? f.dateShort(data.key_reminder_on) : '' })}{' '}
        <Link to="/finance/settings#rate-key" className="font-bold underline">
          {t('settings.link')}
        </Link>
      </Notice>
    );
  if (warning === 'stale') return <Notice tone="warn">{t('live.stale')}</Notice>;
  // A manager reads why (the key, the quota, the service); everyone else that the rates are old.
  const reason =
    data.can_refresh && data.error && KNOWN_ERRORS.has(data.error)
      ? t(`live.errors.${data.error as 'unauthorized'}`)
      : t('live.failing');
  return <Notice tone="error">{reason}</Notice>;
}

function Footer({
  data,
  sheet,
  when,
  source,
}: {
  data: LiveRates;
  sheet: boolean;
  when: string | null;
  source: string;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const refresh = useRefreshRates();
  const usd = data.rates.find((rate) => rate.currency === 'usd');
  const left = data.refreshes_left ?? 0;
  const line = [when, usd?.source === 'manual' ? t('settings.rates.manual') : source]
    .filter(Boolean)
    .join(' · ');

  const run = () =>
    refresh.mutate(undefined, {
      onSuccess: (next) => {
        if (next.status === 'failing') toast.error(t('live.refreshFailed'));
        else toast.success(t('live.refreshed'));
      },
      onError: (error) => {
        const status = error instanceof ApiError ? error.status : 0;
        toast.error(
          status === 429
            ? t('live.limitReached')
            : status === 503
              ? t('live.notConfigured')
              : status === 409
                ? t('live.notNavasan')
                : t(financeError(error)),
        );
      },
    });

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 ${
        sheet ? 'pt-2' : 'px-4 py-3 shadow-[inset_0_1px_0_var(--hair)]'
      }`}
    >
      <span className={`text-[12px] ${data.status === 'failing' ? 'text-warn' : 'text-text-2'}`}>
        {data.status === 'failing' && when ? t('live.lastRate', { when }) : line}
      </span>
      {data.can_refresh &&
        (left > 0 ? (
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
        ) : (
          <span className="flex w-full flex-col gap-1.5">
            <Button variant="outline" shape="rounded" disabled className="w-full">
              {t('live.usedUp')}
            </Button>
            <span className="text-[12px] text-text-2">{t('live.nextNoon')}</span>
          </span>
        ))}
    </div>
  );
}

/** The same list in a bottom sheet, for phones. */
export function RatesSheet({ data, onClose }: { data: LiveRates; onClose: () => void }) {
  const { t } = useTranslation('finance');
  return (
    <Sheet open onClose={onClose} title={t('live.title')} closeLabel={t('close')}>
      <RatesList data={data} sheet />
    </Sheet>
  );
}
