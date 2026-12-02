import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SelectField } from '@/components/ui/Choices';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { Switch } from '@/components/ui/Switch';
import { TagList } from '@/components/ui/Tags';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { accountChangesQuery, type Account } from '../api';
import { financeError } from '../errors';
import { useDeactivateAccount, useEditAccount } from '../mutations';

/** An account page's tabs (`?section=`): its settings, bank-SMS senders, phones and history. */
export type Section = 'settings' | 'senders' | 'phones' | 'history';

/** The picked account as a card: the bank, its name and number, who holds it, and its edit button. */
export function AccountHero({ account, onEdit }: { account: Account; onEdit: () => void }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const facts = [
    { key: 'holder', value: account.manager.name },
    { key: 'name', value: account.holder_name },
    { key: 'currency', value: t(`currency.${account.currency}`) },
  ] as const;
  return (
    <section
      aria-labelledby="account-title"
      className={`flex flex-col gap-6 rounded-[24px] p-6 text-on-hero shadow-luxe bg-luxe lg:p-7 ${
        account.is_active ? '' : 'grayscale'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-sm text-on-luxe-2">
            {account.kind === 'cash'
              ? t('accounts.kind.cash')
              : account.bank || t('accounts.kind.account')}
          </span>
          <h2 id="account-title" className="m-0 font-display text-title font-bold">
            {account.title}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {account.is_default && (
            <span className="text-on-luxe-gold rounded-full px-2.5 py-0.5 text-xs font-bold bg-luxe-gold">
              {t('accounts.default')}
            </span>
          )}
          <span className="rounded-full bg-on-hero/15 px-2.5 py-0.5 text-xs font-semibold">
            {t(
              `accounts.state.${!account.is_active ? 'off' : account.sellable ? 'selling' : 'receiving'}`,
            )}
          </span>
          <Button variant="dark" className="bg-on-hero/15 hover:bg-on-hero/25" onClick={onEdit}>
            {t('accounts.edit')}
          </Button>
        </div>
      </div>
      {account.kind === 'account' && (
        <span
          dir="ltr"
          className="text-end font-display text-2xl font-bold tracking-[0.14em] tabular-nums"
        >
          {`•••• •••• •••• ${f.digits(account.tail)}`}
        </span>
      )}
      <dl className="m-0 flex flex-wrap gap-x-10 gap-y-3">
        {facts.map((fact) => (
          <div key={fact.key} className="flex flex-col gap-0.5">
            <dt className="text-xs text-on-luxe-2">{t(`accounts.fact.${fact.key}`)}</dt>
            <dd className="m-0 font-semibold">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The picked account's settings, SMS senders or history (`section`), in one card. */
export function AccountSettings({
  section,
  account,
  accounts,
  managesAll,
}: {
  section: Exclude<Section, 'phones'>;
  account: Account;
  accounts: Account[];
  managesAll: boolean;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const edit = useEditAccount();
  const deactivate = useDeactivateAccount();
  const [cap, setCap] = useState<number | null>(account.auto_settle_max || null);
  const [sender, setSender] = useState('');
  const [closing, setClosing] = useState<null | 'ask' | { open: number }>(null);
  const [moveTo, setMoveTo] = useState('');
  const history = section === 'history';
  const changes = useQuery({ ...accountChangesQuery(account.id), enabled: history }).data;
  const failed = (error: unknown) => toast.error(t(financeError(error)));
  const save = (body: Parameters<typeof edit.mutate>[0]) =>
    edit.mutate(body, { onSuccess: () => toast.success(t('accounts.saved')), onError: failed });
  const targets = accounts.filter(
    (other) =>
      other.id !== account.id &&
      other.is_active &&
      other.sellable &&
      other.currency === account.currency,
  );
  const close = (move?: number) =>
    deactivate.mutate(
      { id: account.id, move_to: move },
      {
        onSuccess: (answer) => {
          setClosing(null);
          toast.success(
            answer.moved
              ? t('accounts.closedMoved', { n: f.number(answer.moved) })
              : t('accounts.closed'),
          );
        },
        onError: (error) => {
          const body =
            error instanceof ApiError ? (error.body as { code?: string; count?: number }) : null;
          if (body?.code === 'open_payments') setClosing({ open: body.count ?? 0 });
          else failed(error);
        },
      },
    );
  const capValue = cap ?? 0;

  return (
    <Card className="flex min-w-0 flex-col p-5 lg:p-7">
      <div className="divide-y divide-hair">
        {section === 'settings' && (
          <div className="py-2">
            <Switch
              label={t('accounts.sellable')}
              description={t('accounts.sellableHint')}
              checked={account.sellable}
              disabled={!account.is_active || edit.isPending}
              onChange={(sellable) => save({ id: account.id, sellable })}
            />
          </div>
        )}

        {section === 'settings' && account.kind === 'account' && (
          <div className="flex flex-col gap-3 py-2">
            <Switch
              label={t('accounts.autoSettle')}
              description={
                managesAll ? t('accounts.autoSettleHint') : t('accounts.autoSettleLocked')
              }
              checked={account.auto_settle}
              disabled={!managesAll || !account.is_active || edit.isPending}
              onChange={(auto_settle) => save({ id: account.id, auto_settle })}
            />
            {account.auto_settle && (
              <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-canvas p-4">
                <div className="min-w-52 flex-1">
                  <AmountField
                    label={t('accounts.cap')}
                    hint={account.auto_settle_max ? undefined : t('accounts.capZero')}
                    value={cap}
                    disabled={!managesAll}
                    onChange={setCap}
                  />
                </div>
                {managesAll && (
                  <Button
                    variant="outline"
                    disabled={edit.isPending || capValue === account.auto_settle_max}
                    onClick={() => save({ id: account.id, auto_settle_max: capValue })}
                  >
                    {t('accounts.saveCap')}
                  </Button>
                )}
                <p className="m-0 w-full rounded-xl bg-warn-tint px-3 py-2 text-label leading-6 text-warn">
                  {t('accounts.capNote')}
                </p>
              </div>
            )}
          </div>
        )}

        {section === 'senders' && account.kind === 'account' && (
          <div className="flex flex-col gap-3 py-1">
            <div className="flex flex-col gap-0.5">
              <span className="text-[15px] font-medium">{t('accounts.senders')}</span>
              <span className="text-label text-text-2">{t('accounts.sendersHint')}</span>
            </div>
            <TagList
              label={t('accounts.senders')}
              tags={account.sms_senders}
              latin
              removeLabel={(tag) => t('accounts.removeSender', { sender: tag })}
              onRemove={(tag) =>
                save({
                  id: account.id,
                  sms_senders: account.sms_senders.filter((item) => item !== tag),
                })
              }
              disabled={edit.isPending}
            />
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const value = sender.trim();
                if (!/^[A-Za-z0-9+]{1,32}$/.test(value)) {
                  toast.error(t('accounts.senderInvalid'));
                  return;
                }
                save({
                  id: account.id,
                  sms_senders: [...new Set([...account.sms_senders, value])],
                });
                setSender('');
              }}
            >
              <div className="min-w-48 flex-1">
                <TextField
                  label={t('accounts.addSender')}
                  dir="ltr"
                  latinDigits
                  maxLength={32}
                  value={sender}
                  onChange={(event) => setSender(event.target.value)}
                />
              </div>
              <Button variant="outline" type="submit" disabled={!sender.trim() || edit.isPending}>
                {t('accounts.addSenderAction')}
              </Button>
            </form>
          </div>
        )}

        {section === 'settings' && (
          <div className="flex flex-col gap-3 py-4">
            {account.is_active ? (
              closing === null ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[15px] font-medium">{t('accounts.deactivate')}</span>
                    <span className="text-label text-text-2">{t('accounts.deactivateHint')}</span>
                  </div>
                  <Button
                    variant="danger"
                    disabled={account.is_default}
                    onClick={() => setClosing('ask')}
                  >
                    {t('accounts.deactivate')}
                  </Button>
                </div>
              ) : closing === 'ask' ? (
                <InlineConfirm
                  message={t('accounts.deactivateConfirm')}
                  confirmLabel={t('accounts.deactivate')}
                  cancelLabel={t('cancel')}
                  pending={deactivate.isPending}
                  onCancel={() => setClosing(null)}
                  onConfirm={() => close()}
                />
              ) : (
                <div className="flex flex-col gap-3 rounded-2xl bg-danger-tint p-4">
                  <span className="text-sm leading-6 text-danger">
                    {t('accounts.openPayments', { n: f.number(closing.open) })}
                  </span>
                  {targets.length === 0 ? (
                    <span className="text-sm text-danger">{t('accounts.noTarget')}</span>
                  ) : (
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="min-w-56 flex-1">
                        <SelectField
                          label={t('accounts.moveTo')}
                          value={moveTo}
                          onChange={setMoveTo}
                          options={[
                            { value: '', label: t('accounts.pickTarget') },
                            ...targets.map((other) => ({
                              value: String(other.id),
                              label: other.title,
                            })),
                          ]}
                        />
                      </div>
                      <Button
                        variant="danger"
                        className="bg-surface"
                        disabled={!moveTo || deactivate.isPending}
                        onClick={() => close(Number(moveTo))}
                      >
                        {t('accounts.moveAndClose')}
                      </Button>
                    </div>
                  )}
                  <Button variant="quiet" className="self-start" onClick={() => setClosing(null)}>
                    {t('cancel')}
                  </Button>
                </div>
              )
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-text-2">{t('accounts.inactive')}</span>
                <Button
                  variant="outline"
                  disabled={edit.isPending}
                  onClick={() => save({ id: account.id, is_active: true })}
                >
                  {t('accounts.reactivate')}
                </Button>
              </div>
            )}
            {account.is_default && account.is_active && (
              <span className="text-xs text-text-2">{t('accounts.defaultStays')}</span>
            )}
          </div>
        )}

        {history && (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
            {(changes ?? []).map((change) => (
              <li key={change.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  {t('accounts.change', {
                    field: t(`accounts.field.${change.field}`, { defaultValue: change.field }),
                    name: change.by ?? t('decision.system'),
                  })}
                  {(change.old || change.new) && (
                    <span dir="auto" className="text-text-2">
                      {' '}
                      {t('accounts.fromTo', {
                        old: change.old || '–',
                        next: change.new || '–',
                      })}
                    </span>
                  )}
                </span>
                <span className="text-text-2 tabular-nums">{f.dateTime(change.at)}</span>
              </li>
            ))}
            {changes?.length === 0 && <li className="text-text-2">{t('accounts.noHistory')}</li>}
          </ul>
        )}
      </div>
    </Card>
  );
}
