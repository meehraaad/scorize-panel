import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { useFormat } from '@/lib/i18n/useFormat';
import { warningOf } from '../liveWarning';
import { liveError } from '../liveRates';
import type { LiveRates } from '../settingsApi';
import { RateChange } from './RateChange';
import { RefreshRatesButton } from './RefreshRatesButton';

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
            <span className="flex flex-col items-end">
              <strong className="tabular-nums">
                {rate.toman === null ? '—' : t('toman', { amount: f.number(rate.toman) })}
              </strong>
              {/* A currency Navasan hasn't priced lately: its own (old) day, under its price. */}
              {rate.stale && rate.at && (
                <span className="text-[12px] text-warn">
                  {t('live.rateOf', { when: when(rate.at) })}
                </span>
              )}
            </span>
            <span className="text-end text-[12px]">
              {rate.change !== null && rate.change !== 0 ? (
                <RateChange change={rate.change} />
              ) : (
                <span className="text-text-2">
                  <span aria-hidden="true">—</span>
                  <span className="sr-only">
                    {t(rate.change === 0 ? 'live.unchanged' : 'live.noChange')}
                  </span>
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
  const error = liveError(data.error);
  const reason = data.can_refresh && error ? t(`live.errors.${error}`) : t('live.failing');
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
  const usd = data.rates.find((rate) => rate.currency === 'usd');
  const line = [when, usd?.source === 'manual' ? t('settings.rates.manual') : source]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 ${
        sheet ? 'pt-2' : 'px-4 py-3 shadow-[inset_0_1px_0_var(--hair)]'
      }`}
    >
      <span className={`text-[12px] ${data.status === 'failing' ? 'text-warn' : 'text-text-2'}`}>
        {data.status === 'failing' && when ? t('live.lastRate', { when }) : line}
      </span>
      <RefreshRatesButton data={data} wide />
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
