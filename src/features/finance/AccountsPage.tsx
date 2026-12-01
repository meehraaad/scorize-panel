import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, lazy, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { SelectField } from '@/components/ui/Choices';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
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

type Section = 'settings' | 'senders' | 'phones' | 'history';
const GROUPS = ['banks', 'boxes', 'off'] as const;

/**
 * «حساب‌ها» (canvas board 3): the cards and cash boxes money is paid into, as a calm list beside
 * the one picked (`?account=`): its card on top, then its settings, SMS senders, the SMS phones and
 * its history in tabs (`?section=`). Sellers see only the ones «در فروش». Managers of every account
 * (`can_manage_all_wallet`) add accounts, set the auto-settle switch and its cap and keep the
 * phones; a manager of an account edits its own. Every change is logged (`changes/`, numbers masked).
 */
export default function AccountsPage() {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const { data } = useSuspenseQuery(accountsQuery);
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const selected =
    data.results.find((account) => String(account.id) === params.get('account')) ?? data.results[0];
  const banks = data.results.filter((item) => item.is_active && item.kind === 'account');
  const boxes = data.results.filter((item) => item.is_active && item.kind === 'cash');
  const off = data.results.filter((item) => !item.is_active);
  // A cash box gets no bank SMS, so it has no senders or phones.
  const sections: Section[] = [
    'settings',
    ...(selected?.kind === 'account' ? (['senders', 'phones'] as const) : []),
    'history',
  ];
  const asked = params.get('section') as Section | null;
  const section = asked && sections.includes(asked) ? asked : 'settings';
  const set = (values: Record<string, string | null>) =>
    setParams(
      (current) => {
        for (const [key, value] of Object.entries(values))
          if (value === null) current.delete(key);
          else current.set(key, value);
        return current;
      },
      { replace: true },
    );

  return (
    <PageStack>
      <PageHeader
        title={t('accounts.title')}
        subtitle={t('accounts.summary', {
          banks: f.number(banks.length),
          boxes: f.number(boxes.length),
        })}
        actions={
          data.manages_all && <Button onClick={() => setAdding(true)}>{t('accounts.add')}</Button>
        }
      />
      {adding && (
        <Suspense fallback={null}>
          <AccountDialog account={null} manager onClose={() => setAdding(false)} />
        </Suspense>
      )}
      {!selected ? (
        <EmptyState variant="card" icon="card">
          {t('accounts.empty')}
        </EmptyState>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-7">
          <Card aria-label={t('accounts.list')} className="min-w-0 overflow-hidden py-2">
            {GROUPS.map((group) => [group, { banks, boxes, off }[group]] as const).map(
              ([group, rows]) =>
                rows.length > 0 && (
                  <section key={group} aria-labelledby={`accounts-${group}`}>
                    <h2
                      id={`accounts-${group}`}
                      className="m-0 px-5 pt-3 pb-1.5 text-xs font-bold text-text-2"
                    >
                      {t(`accounts.group.${group}`)}
                    </h2>
                    <ul className="m-0 list-none p-0">
                      {rows.map((account) => (
                        <li key={account.id}>
                          <AccountRow
                            account={account}
                            selected={account.id === selected.id}
                            onPick={() => set({ account: String(account.id), section: null })}
                          />
                        </li>
                      ))}
                    </ul>
                  </section>
                ),
            )}
          </Card>
          <div className="flex min-w-0 flex-col gap-5">
            <AccountHero account={selected} onEdit={() => setEditing(true)} />
            {editing && (
              <Suspense fallback={null}>
                <AccountDialog
                  account={selected}
                  manager={data.manages_all}
                  onClose={() => setEditing(false)}
                />
              </Suspense>
            )}
            <FilterTabs
              label={t('accounts.sections')}
              value={section}
              onChange={(value) => set({ section: value === 'settings' ? null : value })}
              options={sections.map((value) => ({
                value,
                label: t(`accounts.section.${value}`),
              }))}
            />
            {section === 'phones' ? (
              <DevicesCard
                key={selected.id}
                account={selected}
                accounts={data.results}
                managesAll={data.manages_all}
              />
            ) : (
              <AccountSettings
                key={selected.id}
                section={section}
                account={selected}
                accounts={data.results}
                managesAll={data.manages_all}
              />
            )}
          </div>
        </div>
      )}
    </PageStack>
  );
}

/** One account in the list: its bank's first letter, its name, number's end and holder, its state. */
function AccountRow({
  account,
  selected,
  onPick,
}: {
  account: Account;
  selected: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const state = !account.is_active ? 'off' : account.sellable ? 'selling' : 'receiving';
  const mark =
    account.kind === 'cash'
      ? t(`currencyMark.${account.currency}`)
      : (account.bank || account.title).slice(0, 1);
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onPick}
      className={`flex min-h-16 w-full items-center gap-3 px-5 py-2.5 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${
        selected ? 'bg-row-highlight shadow-[inset_-3px_0_0_var(--primary)]' : 'hover:bg-canvas'
      } ${account.is_active ? '' : 'opacity-60'}`}
    >
      <span
        aria-hidden="true"
        className={`flex size-10 flex-none items-center justify-center rounded-xl text-[15px] font-extrabold ${
          account.kind === 'cash' ? 'bg-track text-text' : 'bg-tint text-primary-text'
        }`}
      >
        {mark}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-bold">{account.title}</span>
        <span className="truncate text-xs text-text-2">
          {account.kind === 'cash'
            ? account.manager.name
            : t('accounts.rowMeta', { number: m.account(account), name: account.manager.name })}
        </span>
      </span>
      {state !== 'receiving' || account.kind === 'account' ? (
        <Chip tone={state === 'selling' ? 'good' : 'neutral'} small>
          {t(`accounts.state.${state}`)}
        </Chip>
      ) : null}
    </button>
  );
}

/** The picked account as a card: the bank, its name and number, who holds it, and its edit button. */
function AccountHero({ account, onEdit }: { account: Account; onEdit: () => void }) {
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
function AccountSettings({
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
