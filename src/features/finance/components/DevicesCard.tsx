import { useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmIconButton } from '@/components/ui/ConfirmIconButton';
import { Icon } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { devicesQuery, type Account, type Device } from '../api';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { useRevokeDevice } from '../mutations';
import { SideCard } from './AccountParts';

const SmsSetupDialog = lazy(() => import('./shortcutGuide/SmsSetupDialog'));

/** The setup popup (guide and tool in one), loaded when opened. */
export function SetupLauncher({
  account,
  choices,
  rePair = null,
  onClose,
}: {
  account?: Account;
  choices?: Account[];
  rePair?: Device | null;
  onClose: () => void;
}) {
  return (
    <Suspense fallback={null}>
      <SmsSetupDialog
        {...(account ? { account } : {})}
        {...(choices ? { choices } : {})}
        rePair={rePair}
        onClose={onClose}
      />
    </Suspense>
  );
}

/**
 * «گوشی‌های پیامک بانک» of the picked bank account: the iPhones whose «اسکورایز پیامک» Shortcut
 * forwards its SMS (docs/finance/shortcut.md in lang). «اتصال گوشی» opens the setup popup directly:
 * install, the one-time code, the contact and automation, and the two pasted messages that pick or
 * make the template. «اتصال دوباره» opens it on the code step for one phone, keeping its accounts
 * (its old key stops working). Only a finance admin revokes. The page mounts it once per account
 * (`key`), so a popup made for one account never shows under another.
 */
export function DevicesCard({ account, managesAll }: { account: Account; managesAll: boolean }) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  // Preloaded with the page for whoever sees this card; a failed load shows the page's error, not «none».
  const devices = useSuspenseQuery(devicesQuery).data.filter((device) =>
    device.wallets.some((wallet) => wallet.id === account.id),
  );
  const [setup, setSetup] = useState<{ rePair: Device | null } | null>(null);

  return (
    <SideCard
      title={t('account.smsCard')}
      action={
        account.is_active && (
          <button
            type="button"
            onClick={() => setSetup({ rePair: null })}
            className="min-h-11 rounded-full px-2 text-[13px] font-bold text-primary-text hover:underline"
          >
            {t('devices.add')}
          </button>
        )
      }
    >
      {setup && (
        <SetupLauncher account={account} rePair={setup.rePair} onClose={() => setSetup(null)} />
      )}
      {devices.length === 0 ? (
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
              onRePair={() => setSetup({ rePair: device })}
            />
          ))}
        </ul>
      )}
    </SideCard>
  );
}

function DeviceRow({
  device,
  managesAll,
  onRePair,
}: {
  device: Device;
  managesAll: boolean;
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
