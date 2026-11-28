import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TogglePill } from '@/components/ui/Choices';
import { ConfirmIconButton } from '@/components/ui/ConfirmIconButton';
import { CopyButton } from '@/components/ui/CopyButton';
import { TextField } from '@/components/ui/TextField';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { devicesQuery, type Account, type Device, type NewDevice } from '../api';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { useNewDevice, useRevokeDevice } from '../mutations';

/**
 * «گوشی‌های پیام بانک»: the iPhones whose Shortcut forwards deposit SMS (docs/finance/shortcut.md in
 * lang). Each reports only the accounts ticked for it. A new phone's key is shown once, here, and
 * never again: lost, the phone is revoked and made again. A phone counts the messages it sent that
 * no template could read (their text is never kept).
 */
export function DevicesCard({ accounts }: { accounts: Account[] }) {
  const { t } = useTranslation('finance');
  // Preloaded with the page for whoever sees this card; a failed load shows the page's error, not «none».
  const devices = useSuspenseQuery(devicesQuery).data;
  const [adding, setAdding] = useState(false);
  const [made, setMade] = useState<NewDevice | null>(null);
  const bankAccounts = accounts.filter(
    (account) => account.is_active && account.kind === 'account',
  );

  return (
    <Card
      aria-labelledby="devices-title"
      className="flex min-w-0 flex-[1_1_20rem] flex-col gap-4 p-5 lg:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="devices-title" className="m-0 font-display text-lg font-bold">
          {t('devices.title')}
        </h2>
        {!adding && (
          <Button variant="outline" onClick={() => setAdding(true)}>
            {t('devices.add')}
          </Button>
        )}
      </div>
      <p className="m-0 text-sm leading-7 text-text-2">{t('devices.hint')}</p>

      {made && (
        <div className="flex flex-col gap-2.5 rounded-2xl bg-good-tint p-4">
          <span className="font-bold text-good">{t('devices.tokenTitle')}</span>
          <div className="flex items-center gap-2">
            <code
              dir="ltr"
              className="min-w-0 flex-1 truncate rounded-xl bg-surface px-3 py-2.5 text-start text-sm"
            >
              {made.token}
            </code>
            <CopyButton text={made.token} label={t('devices.copyToken')} />
          </div>
          <span className="text-xs leading-6 text-text-2">{t('devices.tokenNote')}</span>
          <Button variant="quiet" className="self-start" onClick={() => setMade(null)}>
            {t('devices.tokenSaved')}
          </Button>
        </div>
      )}

      {adding && (
        <NewDeviceForm
          accounts={bankAccounts}
          onCancel={() => setAdding(false)}
          onMade={(device) => {
            setAdding(false);
            setMade(device);
          }}
        />
      )}

      {devices.length === 0 && !adding ? (
        <span className="text-sm text-text-2">{t('devices.empty')}</span>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {devices.map((device) => (
            <DeviceRow key={device.id} device={device} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function DeviceRow({ device }: { device: Device }) {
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

function NewDeviceForm({
  accounts,
  onCancel,
  onMade,
}: {
  accounts: Account[];
  onCancel: () => void;
  onMade: (device: NewDevice) => void;
}) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const create = useNewDevice();
  const [name, setName] = useState('');
  const [wallets, setWallets] = useState<number[]>([]);
  return (
    <form
      className="flex flex-col gap-3 rounded-2xl bg-canvas p-4"
      onSubmit={(event) => {
        event.preventDefault();
        create.mutate(
          { name: name.trim(), wallets },
          { onSuccess: onMade, onError: (error) => toast.error(t(financeError(error))) },
        );
      }}
    >
      <TextField
        label={t('devices.name')}
        hint={t('devices.nameHint')}
        maxLength={64}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-sm font-semibold text-text-2">{t('devices.accounts')}</legend>
        {accounts.length === 0 ? (
          <span className="text-sm text-text-2">{t('devices.noAccounts')}</span>
        ) : (
          <div className="flex flex-wrap gap-2">
            {accounts.map((account) => (
              <TogglePill
                key={account.id}
                label={m.account(account)}
                checked={wallets.includes(account.id)}
                onChange={(on) =>
                  setWallets((current) =>
                    on ? [...current, account.id] : current.filter((id) => id !== account.id),
                  )
                }
              />
            ))}
          </div>
        )}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={create.isPending || !name.trim() || wallets.length === 0}>
          {t('devices.create')}
        </Button>
        <Button variant="outline" onClick={onCancel}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}
