import { useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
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
import { useEditAccount, usePairing, useRevokeDevice } from '../mutations';
import { SideCard } from './AccountParts';
import type { GuideStepId } from './shortcutGuide/steps';

const ShortcutGuideDialog = lazy(() => import('./shortcutGuide/ShortcutGuideDialog'));

/** The pictured guide (layout A of the canvas «راهنمای میانبر آیفون»), loaded when opened. */
function Guide({
  start,
  code,
  onClose,
}: {
  start?: GuideStepId;
  code?: string;
  onClose: () => void;
}) {
  return (
    <Suspense fallback={null}>
      <ShortcutGuideDialog start={start ?? 'install'} code={code ?? null} onClose={onClose} />
    </Suspense>
  );
}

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
  const [guide, setGuide] = useState(false);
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
    <SideCard
      title={t('account.smsCard')}
      action={
        <div className="flex items-center gap-1">
          <IconButton
            icon="help"
            aria-label={t('devices.guide.open')}
            className="text-text-2"
            onClick={() => setGuide(true)}
          />
          {!adding && !code && account.is_active && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="min-h-11 rounded-full px-2 text-[13px] font-bold text-primary-text hover:underline"
            >
              {t('devices.add')}
            </button>
          )}
        </div>
      }
    >
      {guide && <Guide onClose={() => setGuide(false)} />}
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
        <p className="m-0 text-sm leading-6 text-text-2">
          {t('devices.hintFor', { account: m.account(account) })} {t('devices.emptyFor')}
        </p>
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
      <Senders account={account} />
    </SideCard>
  );
}

/** «فرستنده‌های مجاز»: the bank's sender ids, and a dashed «+ افزودن» that opens a small field. */
function Senders({ account }: { account: Account }) {
  const { t } = useTranslation('finance');
  const edit = useEditAccount();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const save = (sms_senders: string[], then?: () => void) =>
    edit.mutate(
      { id: account.id, sms_senders },
      {
        onSuccess: () => {
          toast.success(t('accounts.saved'));
          then?.();
        },
        onError: (error) => toast.error(t(financeError(error))),
      },
    );
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[13px] text-text-2">{t('account.sendersLabel')}</span>
      <ul className="m-0 flex list-none flex-wrap items-center gap-2 p-0">
        {account.sms_senders.map((sender) => (
          <li
            key={sender}
            dir="ltr"
            className="group flex h-9 items-center gap-1 rounded-full bg-canvas ps-3.5 pe-1.5 text-[13px] font-semibold"
          >
            {sender}
            <button
              type="button"
              aria-label={t('accounts.removeSender', { sender })}
              disabled={edit.isPending}
              onClick={() => save(account.sms_senders.filter((item) => item !== sender))}
              className="flex size-6 items-center justify-center rounded-full text-text-3 hover:bg-surface hover:text-danger"
            >
              <Icon name="close" size={13} />
            </button>
          </li>
        ))}
        {account.sms_senders.length < 5 && !open && (
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex h-9 items-center gap-1 rounded-full border border-dashed border-line-3 px-3.5 text-[13px] text-text-2 hover:text-text"
            >
              <Icon name="plus" size={14} />
              {t('account.addSender')}
            </button>
          </li>
        )}
      </ul>
      {open && (
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const sender = value.trim();
            if (!/^[A-Za-z0-9+]{1,32}$/.test(sender)) {
              toast.error(t('accounts.senderInvalid'));
              return;
            }
            save([...new Set([...account.sms_senders, sender])], () => {
              setValue('');
              setOpen(false);
            });
          }}
        >
          <input
            autoFocus
            dir="ltr"
            aria-label={t('accounts.addSender')}
            maxLength={32}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="h-10 min-w-0 flex-1 rounded-full bg-canvas px-4 text-sm outline-none focus-visible:outline-2 focus-visible:outline-focus"
          />
          <Button type="submit" disabled={!value.trim() || edit.isPending}>
            {t('accounts.addSenderAction')}
          </Button>
          <IconButton
            icon="close"
            tone="muted"
            aria-label={t('cancel')}
            onClick={() => setOpen(false)}
          />
        </form>
      )}
    </div>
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

export function PairingCode({ pairing, onDone }: { pairing: Pairing; onDone: () => void }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const left = useSecondsLeft(pairing.expires_at);
  const clock = `${f.digits(String(Math.floor(left / 60)))}:${f.digits(String(left % 60).padStart(2, '0'))}`;
  const expired = left === 0;
  const [guide, setGuide] = useState(false);
  return (
    <section
      aria-labelledby="pairing-title"
      className="flex flex-col items-center gap-3 rounded-[18px] border-2 border-dashed border-primary/35 px-4 py-5 text-center"
    >
      <h3 id="pairing-title" className="sr-only">
        {pairing.device ? t('devices.rePairTitle') : t('devices.codeTitle')}
      </h3>
      {/* Announced once it expires, not on every tick. */}
      <span
        aria-live={expired ? 'polite' : 'off'}
        className={`text-[12px] ${expired ? 'text-warn' : 'text-text-2'}`}
      >
        {expired ? t('devices.codeExpired') : t('devices.codeBox', { clock })}
      </span>
      <div className="flex items-center gap-2">
        <output
          dir="ltr"
          aria-label={t('devices.code')}
          className={`font-display text-[34px] leading-none font-extrabold tracking-[0.18em] tabular-nums ${
            expired ? 'text-text-3 line-through' : ''
          }`}
        >
          {pairing.code.slice(0, 4)} {pairing.code.slice(4)}
        </output>
        {!expired && <CopyButton text={pairing.code} label={t('devices.copyCode')} />}
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-track" aria-hidden="true">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear"
          style={{ width: `${String(Math.min(100, (left / PAIRING_SECONDS) * 100))}%` }}
        />
      </div>
      <span className="text-[13px] text-text-2">
        {t('devices.once')}{' '}
        {t('devices.codeFor', {
          accounts: f.list(pairing.wallets.map((wallet) => m.account(wallet))),
        })}
      </span>
      <ol className="m-0 flex list-decimal flex-col gap-1 self-stretch ps-5 text-start text-[13px] leading-6 text-text-2 [&:lang(fa)]:list-[persian]">
        <li>{t('devices.step1')}</li>
        <li>{t('devices.step2')}</li>
        <li>{pairing.device ? t('devices.step3Again') : t('devices.step3')}</li>
      </ol>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="quiet" onClick={() => setGuide(true)}>
          <Icon name="image" size={18} />
          {t('devices.guide.openShort')}
        </Button>
        <Button variant="quiet" onClick={onDone}>
          {expired ? t('devices.close') : t('devices.done')}
        </Button>
      </div>
      {guide && (
        <Guide
          start={pairing.device ? 'open' : 'install'}
          {...(expired ? {} : { code: pairing.code })}
          onClose={() => setGuide(false)}
        />
      )}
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
  // When the row was drawn first: a phone quiet for a day since then is shown in amber.
  const [now] = useState(() => Date.now());
  const fresh =
    device.last_seen_at !== null && now - new Date(device.last_seen_at).getTime() < 86_400_000;
  return (
    <li
      className={`flex items-center gap-3 rounded-[18px] bg-canvas p-3.5 ${
        device.is_active ? '' : 'opacity-70'
      }`}
    >
      <span
        aria-hidden="true"
        className="flex size-10 flex-none items-center justify-center rounded-xl bg-surface text-text"
      >
        <Icon name="tablet" size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-bold">{device.name}</span>
        {device.is_active ? (
          <span
            className={`flex items-center gap-1.5 text-[12px] ${fresh ? 'text-good' : 'text-warn'}`}
          >
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full ${fresh ? 'bg-good' : 'bg-warn'}`}
            />
            {seen}
          </span>
        ) : (
          <span className="text-[12px] text-text-2">
            {t('devices.revokedAt', { when: f.date(device.revoked_at ?? device.created_at) })}
          </span>
        )}
        {device.is_active && device.wallets.length > 1 && (
          <span className="truncate text-[12px] text-text-2">
            {f.list(device.wallets.map((wallet) => m.account(wallet)))}
          </span>
        )}
        {device.unread_count > 0 && (
          <span className="text-[12px] leading-5 text-warn">
            {t('devices.unread', {
              n: f.number(device.unread_count),
              when: device.last_unread_at ? f.timeAgo(device.last_unread_at) : '',
            })}
          </span>
        )}
      </span>
      {device.is_active && (
        <button
          type="button"
          aria-label={t('devices.rePair', { name: device.name })}
          disabled={busy}
          onClick={onRePair}
          className="min-h-11 flex-none rounded-full px-2 text-[13px] font-bold text-primary-text hover:underline disabled:opacity-50"
        >
          {t('devices.rePairShort')}
        </button>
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
