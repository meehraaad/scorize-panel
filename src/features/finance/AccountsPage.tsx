import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, lazy, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { SelectField } from '@/components/ui/Choices';
import { EmptyState } from '@/components/ui/EmptyState';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { Switch } from '@/components/ui/Switch';
import { TagList } from '@/components/ui/Tags';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { accountChangesQuery, accountsQuery, type Account } from './api';
import { DevicesCard } from './components/DevicesCard';
import { financeError } from './errors';
import { useFinanceFormat } from './format';
import { useDeactivateAccount, useEditAccount } from './mutations';

const AccountDialog = lazy(() => import('./components/AccountDialog'));

/**
 * «حساب‌های دریافت» (canvas board 3): the cards and cash boxes money is paid into. Sellers see only
 * the ones «در فروش». Managers of every account (`can_manage_all_wallet`) add accounts, set the
 * auto-settle switch and its cap and keep the phones; a manager of an account edits its own. Every
 * change is logged (`changes/`, numbers masked).
 */
export default function AccountsPage() {
  const { t } = useTranslation('finance');
  const { data } = useSuspenseQuery(accountsQuery);
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const selected =
    data.results.find((account) => String(account.id) === params.get('account')) ?? data.results[0];

  return (
    <PageStack>
      <PageHeader
        title={t('accounts.title')}
        subtitle={t('accounts.subtitle')}
        actions={
          data.manages_all && <Button onClick={() => setAdding(true)}>{t('accounts.add')}</Button>
        }
      />
      {adding && (
        <Suspense fallback={null}>
          <AccountDialog account={null} manager onClose={() => setAdding(false)} />
        </Suspense>
      )}
      {data.results.length === 0 ? (
        <EmptyState variant="card" icon="card">
          {t('accounts.empty')}
        </EmptyState>
      ) : (
        <div
          role="group"
          aria-label={t('accounts.list')}
          className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4"
        >
          {data.results.map((account) => (
            <AccountCard
              key={account.id}
              account={account}
              selected={account.id === selected?.id}
              onPick={() =>
                setParams(
                  (current) => {
                    current.set('account', String(account.id));
                    return current;
                  },
                  { replace: true },
                )
              }
            />
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-start gap-4 lg:gap-7">
        {selected && (
          <AccountSettings
            key={selected.id}
            account={selected}
            accounts={data.results}
            managesAll={data.manages_all}
          />
        )}
        <DevicesCard accounts={data.results} managesAll={data.manages_all} />
      </div>
    </PageStack>
  );
}

function AccountCard({
  account,
  selected,
  onPick,
}: {
  account: Account;
  selected: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const state = !account.is_active ? 'off' : account.sellable ? 'selling' : 'receiving';
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onPick}
      className={`flex aspect-[1.7] flex-col justify-between gap-4 overflow-hidden rounded-3xl p-5 text-start text-on-hero focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
        account.kind === 'cash' ? 'bg-hero-raised' : 'bg-hero'
      } ${selected ? 'shadow-[0_0_0_3px_var(--canvas),0_0_0_5px_var(--primary)]' : ''} ${
        account.is_active ? '' : 'opacity-55 grayscale'
      }`}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="truncate font-bold">{account.title}</span>
        <span className="shrink-0 rounded-full bg-on-hero/15 px-2.5 py-0.5 text-xs font-semibold">
          {t(`accounts.state.${state}`)}
        </span>
      </span>
      <span dir="ltr" className="text-end text-lg font-bold tracking-[0.12em] tabular-nums">
        {account.kind === 'cash' ? t('accounts.cash') : `•••• ${f.digits(account.tail)}`}
      </span>
      <span className="flex justify-between gap-2 text-sm opacity-85">
        <span className="truncate">{account.holder_name}</span>
        <span>{t(`currency.${account.currency}`)}</span>
      </span>
    </button>
  );
}

function AccountSettings({
  account,
  accounts,
  managesAll,
}: {
  account: Account;
  accounts: Account[];
  managesAll: boolean;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const edit = useEditAccount();
  const deactivate = useDeactivateAccount();
  const [editing, setEditing] = useState(false);
  const [cap, setCap] = useState(String(account.auto_settle_max || ''));
  const [sender, setSender] = useState('');
  const [closing, setClosing] = useState<null | 'ask' | { open: number }>(null);
  const [moveTo, setMoveTo] = useState('');
  const [history, setHistory] = useState(false);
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
  const capValue = Number(cap.replace(/[^\d]/g, ''));

  return (
    <Card
      aria-labelledby="account-title"
      className="flex min-w-0 flex-[1.3_1_26rem] flex-col p-5 lg:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 pb-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="account-title" className="m-0 font-display text-lg font-bold">
            {account.title}
          </h2>
          <span className="text-sm text-text-2">
            {t('accounts.manager', { name: account.manager.name })}
            {account.card_number && ` · ${m.account(account)}`}
          </span>
        </div>
        <div className="flex gap-2">
          {account.is_default && <Chip tone="primary">{t('accounts.default')}</Chip>}
          <Button variant="outline" onClick={() => setEditing(true)}>
            {t('accounts.edit')}
          </Button>
        </div>
      </div>
      {editing && (
        <Suspense fallback={null}>
          <AccountDialog account={account} manager={managesAll} onClose={() => setEditing(false)} />
        </Suspense>
      )}

      <div className="divide-y divide-hair">
        <div className="py-2">
          <Switch
            label={t('accounts.sellable')}
            description={t('accounts.sellableHint')}
            checked={account.sellable}
            disabled={!account.is_active || edit.isPending}
            onChange={(sellable) => save({ id: account.id, sellable })}
          />
        </div>

        {account.kind === 'account' && (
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
                  <TextField
                    label={t('accounts.cap')}
                    hint={account.auto_settle_max ? undefined : t('accounts.capZero')}
                    inputMode="numeric"
                    value={cap}
                    disabled={!managesAll}
                    onChange={(event) => setCap(event.target.value)}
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
                <p className="m-0 w-full rounded-xl bg-warn-tint px-3 py-2 text-[13px] leading-6 text-warn">
                  {t('accounts.capNote')}
                </p>
              </div>
            )}
          </div>
        )}

        {account.kind === 'account' && (
          <div className="flex flex-col gap-3 py-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-[15px] font-medium">{t('accounts.senders')}</span>
              <span className="text-[13px] text-text-2">{t('accounts.sendersHint')}</span>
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

        <div className="flex flex-col gap-3 py-4">
          {account.is_active ? (
            closing === null ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[15px] font-medium">{t('accounts.deactivate')}</span>
                  <span className="text-[13px] text-text-2">{t('accounts.deactivateHint')}</span>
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

        <div className="flex flex-col gap-2 pt-4">
          <Button
            variant="quiet"
            className="self-start"
            aria-expanded={history}
            onClick={() => setHistory(!history)}
          >
            {t(history ? 'accounts.hideHistory' : 'accounts.showHistory')}
          </Button>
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
                        {t('accounts.fromTo', { old: change.old || '–', next: change.new || '–' })}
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
      </div>
    </Card>
  );
}
