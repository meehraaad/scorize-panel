import { useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TogglePill } from '@/components/ui/Choices';
import { ConfirmIconButton } from '@/components/ui/ConfirmIconButton';
import { CopyButton } from '@/components/ui/CopyButton';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { devicesQuery, type Account, type Device, type Pairing } from '../api';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { usePairing, useRevokeDevice } from '../mutations';

/**
 * «گوشی‌های پیامک بانک» of the picked bank account: the iPhones whose «اسکورایز پیامک» Shortcut
 * forwards its SMS (docs/finance/shortcut.md in lang). A phone is connected with a one-time 8-digit
 * code typed in the Shortcut (15 minutes, shown once): an account's holder for their own accounts, a
 * finance admin for any. A new phone always reads this account; other accounts are an optional extra.
 * «اتصال دوباره» makes a code for one phone, keeping its accounts, and its old key stops working.
 * Only a finance admin revokes. The page mounts it once per account (`key`), so a form or code made
 * for one account never shows under another.
 */
export function DevicesCard({
  account,
  accounts,
  managesAll,
}: {
  account: Account;
  accounts: Account[];
  managesAll: boolean;
}) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  // Preloaded with the page for whoever sees this card; a failed load shows the page's error, not «none».
  const devices = useSuspenseQuery(devicesQuery).data.filter((device) =>
    device.wallets.some((wallet) => wallet.id === account.id),
  );
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState<Pairing | null>(null);
  const pairing = usePairing();
  // A holder pairs only accounts they hold, so the extras are this account's holder's other ones.
  const others = accounts.filter(
    (other) =>
      other.id !== account.id &&
      other.is_active &&
      other.kind === 'account' &&
      (managesAll || other.manager.id === account.manager.id),
  );
  const failed = (error: unknown) => toast.error(t(financeError(error)));
  const rePair = (device: Device) =>
    pairing.mutate({ device: device.id }, { onSuccess: setCode, onError: failed });

  return (
    // No flex basis here: in the page's column it became a 20rem height the card's overflow clipped.
    <Card aria-labelledby="devices-title" className="flex min-w-0 flex-col gap-4 p-5 lg:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="devices-title" className="m-0 font-display text-lg font-bold">
          {t('devices.title')}
        </h2>
        {!adding && !code && account.is_active && (
          <Button variant="outline" onClick={() => setAdding(true)}>
            {t('devices.add')}
          </Button>
        )}
      </div>
      <p className="m-0 text-sm leading-7 text-text-2">
        {t('devices.hintFor', { account: m.account(account) })}
      </p>

      {code && <PairingCode pairing={code} onDone={() => setCode(null)} />}

      {adding && (
        <NewPhoneForm
          account={account}
          others={others}
          onCancel={() => setAdding(false)}
          onMade={(made) => {
            setAdding(false);
            setCode(made);
          }}
        />
      )}

      {devices.length === 0 && !adding && !code ? (
        <span className="text-sm text-text-2">{t('devices.emptyFor')}</span>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {devices.map((device) => (
            <DeviceRow
              key={device.id}
              device={device}
              managesAll={managesAll}
              busy={pairing.isPending}
              onRePair={() => rePair(device)}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Seconds left until `until`, ticking each second; 0 once it passed. */
function useSecondsLeft(until: string) {
  const left = () => Math.max(0, Math.round((new Date(until).getTime() - Date.now()) / 1000));
  const [seconds, setSeconds] = useState(left);
  useEffect(() => {
    // It stops ticking once the code expired: nothing left to count.
    if (left() === 0) return;
    const timer = window.setInterval(() => {
      const next = left();
      setSeconds(next);
      if (next === 0) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `left` reads only `until`
  }, [until]);
  return seconds;
}

const PAIRING_SECONDS = 15 * 60;

function PairingCode({ pairing, onDone }: { pairing: Pairing; onDone: () => void }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const left = useSecondsLeft(pairing.expires_at);
  const clock = `${f.digits(String(Math.floor(left / 60)))}:${f.digits(String(left % 60).padStart(2, '0'))}`;
  const expired = left === 0;
  return (
    <section
      aria-labelledby="pairing-title"
      className="flex flex-col gap-3 rounded-2xl bg-canvas p-4 shadow-[inset_0_0_0_1px_var(--line-2)]"
    >
      <h3 id="pairing-title" className="m-0 text-base font-bold">
        {pairing.device ? t('devices.rePairTitle') : t('devices.codeTitle')}
      </h3>
      <div className="flex items-center gap-2">
        <output
          dir="ltr"
          aria-label={t('devices.code')}
          className={`flex-1 font-display text-3xl font-bold tracking-[0.2em] tabular-nums ${
            expired ? 'text-text-3 line-through' : ''
          }`}
        >
          {pairing.code.slice(0, 4)} {pairing.code.slice(4)}
        </output>
        {!expired && <CopyButton text={pairing.code} label={t('devices.copyCode')} />}
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-track" aria-hidden="true">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear"
          style={{ width: `${String(Math.min(100, (left / PAIRING_SECONDS) * 100))}%` }}
        />
      </div>
      {/* Announced once it expires, not on every tick. */}
      <span
        aria-live={expired ? 'polite' : 'off'}
        className={`text-sm ${expired ? 'text-warn' : 'text-text-2'}`}
      >
        {expired ? t('devices.codeExpired') : t('devices.codeLeft', { clock })}
      </span>
      <span className="text-sm text-text-2">
        {t('devices.codeFor', {
          accounts: f.list(pairing.wallets.map((wallet) => m.account(wallet))),
        })}
      </span>
      <ol className="m-0 flex list-decimal flex-col gap-1.5 ps-5 text-sm leading-7 [&:lang(fa)]:list-[persian]">
        <li>{t('devices.step1')}</li>
        <li>{t('devices.step2')}</li>
        <li>{pairing.device ? t('devices.step3Again') : t('devices.step3')}</li>
      </ol>
      <Button variant="quiet" className="self-start" onClick={onDone}>
        {expired ? t('devices.close') : t('devices.done')}
      </Button>
    </section>
  );
}

function DeviceRow({
  device,
  managesAll,
  busy,
  onRePair,
}: {
  device: Device;
  managesAll: boolean;
  busy: boolean;
  onRePair: () => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const revoke = useRevokeDevice();
  const seen = device.last_seen_at
    ? t('devices.seen', { when: f.timeAgo(device.last_seen_at) })
    : t('devices.neverSeen');
  return (
    <li
      className={`flex items-center gap-3 rounded-2xl p-3.5 shadow-[inset_0_0_0_1px_var(--line-2)] ${
        device.is_active ? '' : 'opacity-70'
      }`}
    >
      <span
        aria-hidden="true"
        className={`size-2.5 flex-none rounded-full ${device.is_active ? 'bg-good' : 'bg-text-3'}`}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-semibold">{device.name}</span>
        <span className="text-xs leading-5 text-text-2">
          {device.is_active
            ? `${f.list(device.wallets.map((wallet) => m.account(wallet)))} · ${seen}`
            : t('devices.revokedAt', { when: f.date(device.revoked_at ?? device.created_at) })}
        </span>
        {device.unread_count > 0 && (
          <span className="text-xs leading-5 text-warn">
            {t('devices.unread', {
              n: f.number(device.unread_count),
              when: device.last_unread_at ? f.timeAgo(device.last_unread_at) : '',
            })}
          </span>
        )}
      </span>
      {device.is_active && (
        <IconButton
          icon="retry"
          tone="muted"
          aria-label={t('devices.rePair', { name: device.name })}
          disabled={busy}
          onClick={onRePair}
        />
      )}
      {device.is_active && managesAll && (
        <ConfirmIconButton
          aria-label={t('devices.revoke', { name: device.name })}
          icon="close"
          disabled={revoke.isPending}
          onConfirm={() =>
            revoke.mutate(device.id, {
              onSuccess: () => toast.success(t('devices.revoked')),
              onError: (error) => toast.error(t(financeError(error))),
            })
          }
        />
      )}
    </li>
  );
}

/** A new phone for `account` (fixed), and, if asked, the other accounts whose SMS come to it. */
function NewPhoneForm({
  account,
  others,
  onCancel,
  onMade,
}: {
  account: Account;
  others: Account[];
  onCancel: () => void;
  onMade: (pairing: Pairing) => void;
}) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const f = useFormat();
  const pairing = usePairing();
  const [more, setMore] = useState(false);
  const [extra, setExtra] = useState<number[]>([]);
  return (
    <form
      aria-labelledby="new-phone-title"
      className="flex flex-col gap-4 rounded-2xl bg-canvas p-4"
      onSubmit={(event) => {
        event.preventDefault();
        pairing.mutate(
          { wallets: [account.id, ...extra] },
          { onSuccess: onMade, onError: (error) => toast.error(t(financeError(error))) },
        );
      }}
    >
      <div className="flex flex-col gap-1">
        <h3 id="new-phone-title" className="m-0 text-base font-bold">
          {t('devices.newFor', { account: m.account(account) })}
        </h3>
        <span className="text-sm leading-6 text-text-2">{t('devices.newHint')}</span>
      </div>
      {others.length > 0 && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            aria-expanded={more}
            aria-controls="new-phone-more"
            onClick={() => setMore((open) => !open)}
            className="flex min-h-11 items-center gap-1.5 self-start rounded-lg text-sm font-semibold text-primary-text focus-visible:outline-2 focus-visible:outline-focus"
          >
            <Icon
              name="chevronDown"
              size={18}
              className={`transition-transform motion-reduce:transition-none ${more ? 'rotate-180' : ''}`}
            />
            {extra.length > 0
              ? t('devices.moreCount', { n: f.number(extra.length) })
              : t('devices.more')}
          </button>
          {more && (
            <fieldset id="new-phone-more" className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-2 text-sm leading-6 text-text-2">
                {t('devices.moreHint')}
              </legend>
              <div className="flex flex-wrap gap-2">
                {others.map((other) => (
                  <TogglePill
                    key={other.id}
                    label={m.account(other)}
                    checked={extra.includes(other.id)}
                    onChange={(on) =>
                      setExtra((current) =>
                        on ? [...current, other.id] : current.filter((id) => id !== other.id),
                      )
                    }
                  />
                ))}
              </div>
            </fieldset>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pairing.isPending}>
          {t('devices.create')}
        </Button>
        <Button variant="outline" onClick={onCancel}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}
