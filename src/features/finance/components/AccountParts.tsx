import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { accountChangesQuery, type Account, type Currency } from '../api';
import type { OverviewAccount } from '../boardApi';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { useBalance } from '../useBalance';
import { useDeactivateAccount, useEditAccount } from '../mutations';

/** A side card of the account page (design board «یک حساب»): a title and its rows. */
export function SideCard({
  title,
  action,
  anchor,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  /** The section's own address on the page (`#rate-key`). */
  anchor?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <section
      id={anchor}
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-4 rounded-[26px] border border-hair bg-surface p-5 lg:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="m-0 font-display text-[17px] font-extrabold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * The account as its card, in its own colour (`tone`, the same as on «حساب‌ها و صندوق‌ها»): its
 * name and holder, our balance (≈ the main currency), the card's last digits and this month's in
 * and out. `row`: the overview's figures, when they are loaded.
 */
export function AccountHero({
  account,
  row,
  main,
  tone,
}: {
  account: Account;
  row: OverviewAccount | undefined;
  main: Currency | undefined;
  tone: string;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const balance = useBalance();
  const month = f.month(new Date());
  return (
    <section
      aria-labelledby="account-title"
      className={`flex flex-wrap items-end justify-between gap-5 rounded-[26px] px-6 py-6 text-white shadow-lg lg:px-[30px] lg:py-[30px] ${tone} ${
        account.is_active ? '' : 'grayscale'
      }`}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 id="account-title" className="m-0 text-[17px] font-extrabold">
            {account.title}
          </h1>
          <span className="rounded-full bg-white/16 px-2.5 py-0.5 text-[12px]">
            {t('account.holderPill', { name: account.manager.name })}
          </span>
          {account.is_default && (
            <span className="rounded-full bg-white/16 px-2.5 py-0.5 text-[12px]">
              {t('accounts.default')}
            </span>
          )}
          {!account.is_active && (
            <span className="rounded-full bg-white/16 px-2.5 py-0.5 text-[12px]">
              {t('accounts.state.off')}
            </span>
          )}
        </div>
        {row && (
          <>
            <span className="mt-4 text-[13px] text-white/75">{t('account.ours')}</span>
            <strong className="text-[40px] leading-tight font-extralight tracking-tight tabular-nums lg:text-[48px]">
              {balance(row.balance, account.currency)}
            </strong>
            {main && account.currency !== main && row.in_main !== null && (
              <span className="text-[13px] text-white/75 tabular-nums">
                ≈ {m.money(row.in_main, main)}
              </span>
            )}
            {main && main !== 'toman' && row.in_toman != null && (
              <span className="text-[13px] text-white tabular-nums">
                ≈ {balance(row.in_toman, 'toman')}
              </span>
            )}
          </>
        )}
      </div>
      <div className="flex flex-col items-start gap-3 lg:items-end">
        {account.kind === 'account' && account.tail && (
          <span className="flex items-center gap-3 text-[15px] text-white/85">
            <span className="text-[13px] text-white/70">{account.bank}</span>
            <span dir="ltr" className="tracking-[0.14em] tabular-nums">
              {`•••• •••• •••• ${account.tail}`}
            </span>
          </span>
        )}
        {row && (
          <span className="flex flex-wrap gap-2 text-[13px] font-bold">
            <span className="rounded-full bg-white/12 px-3 py-1.5 tabular-nums">
              {t('account.inMonth', { month, amount: m.short('+', row.in, account.currency) })}
            </span>
            <span className="rounded-full bg-white/12 px-3 py-1.5 tabular-nums">
              {t('account.outMonth', { month, amount: m.short('−', row.out, account.currency) })}
            </span>
          </span>
        )}
      </div>
    </section>
  );
}

/** A setting as the board draws it: its words, and a square box that is ticked when it's on. */
function CheckRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  const hintId = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={hintId}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center gap-4 py-3 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-bold">{label}</span>
        <span id={hintId} className="text-[12px] leading-5 text-text-2">
          {hint}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={`flex size-[26px] flex-none items-center justify-center rounded-[7px] transition-colors ${
          checked
            ? 'bg-primary text-on-primary'
            : 'bg-surface shadow-[inset_0_0_0_1.5px_var(--line-3)]'
        } ${disabled ? 'opacity-60' : ''}`}
      >
        {checked && <Icon name="check" size={18} />}
      </span>
    </button>
  );
}

/** «فروش و تأیید»: offered in sales, settled by a matching bank message, and up to how much. */
export function SaleCard({ account, managesAll }: { account: Account; managesAll: boolean }) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const edit = useEditAccount();
  const [cap, setCap] = useState<number | null>(account.auto_settle_max || null);
  const [editingCap, setEditingCap] = useState(false);
  const failed = (error: unknown) => toast.error(t(financeError(error)));
  const save = (body: Parameters<typeof edit.mutate>[0], then?: () => void) =>
    edit.mutate(body, {
      onSuccess: () => {
        toast.success(t('accounts.saved'));
        then?.();
      },
      onError: failed,
    });
  const capValue = cap ?? 0;
  return (
    <SideCard title={t('account.saleCard')}>
      <div className="flex flex-col divide-y divide-hair">
        <CheckRow
          label={t('accounts.sellable')}
          hint={t('accounts.sellableHint')}
          checked={account.sellable}
          disabled={!account.is_active || edit.isPending}
          onChange={(sellable) => save({ id: account.id, sellable })}
        />
        {account.kind === 'account' && (
          <CheckRow
            label={t('accounts.autoSettle')}
            hint={managesAll ? t('accounts.autoSettleHint') : t('accounts.autoSettleLocked')}
            checked={account.auto_settle}
            disabled={!managesAll || !account.is_active || edit.isPending}
            onChange={(auto_settle) => save({ id: account.id, auto_settle })}
          />
        )}
        {account.kind === 'account' && account.auto_settle && (
          <div className="flex flex-col gap-3 py-3">
            {editingCap ? (
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-48 flex-1">
                  <AmountField label={t('accounts.cap')} value={cap} onChange={setCap} />
                </div>
                <Button
                  disabled={edit.isPending || capValue === account.auto_settle_max}
                  onClick={() =>
                    save({ id: account.id, auto_settle_max: capValue }, () => setEditingCap(false))
                  }
                >
                  {t('accounts.saveCap')}
                </Button>
                <Button variant="quiet" onClick={() => setEditingCap(false)}>
                  {t('cancel')}
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <span className="text-[15px] font-bold">{t('account.capLabel')}</span>
                <button
                  type="button"
                  disabled={!managesAll}
                  aria-label={managesAll ? t('account.capEdit') : undefined}
                  onClick={() => setEditingCap(true)}
                  className="rounded-xl bg-canvas px-3 py-2 text-[13px] font-bold tabular-nums enabled:hover:shadow-[inset_0_0_0_1px_var(--line-2)]"
                >
                  {account.auto_settle_max
                    ? m.toman(account.auto_settle_max)
                    : t('accounts.capZero')}
                </button>
              </div>
            )}
            <p className="m-0 rounded-xl bg-warn-tint px-3 py-2 text-[12px] leading-6 text-warn">
              {t('accounts.capNote')}
            </p>
          </div>
        )}
      </div>
    </SideCard>
  );
}

/** A number shown masked as the board prints it: `IR•• •••• •••• 0981`. */
const maskedIban = (iban: string) => `${iban.slice(0, 2)}•• •••• •••• ${iban.slice(-4)}`;

/**
 * «جزئیات»: the IBAN (masked), currency and the last change, «ویرایش», the change history (a
 * dialog) and turning the account off (its open card transfers move to another account first).
 */
export function DetailsCard({
  account,
  accounts,
  managesAll,
  onEdit,
}: {
  account: Account;
  accounts: Account[];
  managesAll: boolean;
  onEdit: () => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const edit = useEditAccount();
  const deactivate = useDeactivateAccount();
  const changes = useQuery(accountChangesQuery(account.id)).data;
  const [showHistory, setShowHistory] = useState(false);
  const [closing, setClosing] = useState<null | 'ask' | { open: number }>(null);
  const [moveTo, setMoveTo] = useState('');
  const failed = (error: unknown) => toast.error(t(financeError(error)));
  const last = changes?.[0];
  const fieldName = (field: string) => t(`accounts.field.${field}`, { defaultValue: field });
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
  const facts = [
    account.iban && { key: 'iban', value: maskedIban(account.iban), ltr: true },
    !account.iban &&
      account.tail && { key: 'cardNumber', value: `•••• ${account.tail}`, ltr: true },
    { key: 'currency', value: t(`currency.${account.currency}`), ltr: false },
    {
      key: 'lastChange',
      value: last
        ? t('account.lastChangeValue', {
            field: fieldName(last.field),
            name: last.by ?? t('decision.system'),
            when: f.dateShort(last.at),
          })
        : t('account.noChange'),
      ltr: false,
    },
  ].filter(Boolean) as {
    key: 'iban' | 'cardNumber' | 'currency' | 'lastChange';
    value: string;
    ltr: boolean;
  }[];

  return (
    <SideCard title={t('account.detailsCard')}>
      <dl className="m-0 flex flex-col gap-3 text-[13px]">
        {facts.map((fact) => (
          <div key={fact.key} className="flex items-baseline justify-between gap-3">
            <dt className="text-text-2">{t(`account.${fact.key}`)}</dt>
            <dd className="m-0 truncate tabular-nums" dir={fact.ltr ? 'ltr' : undefined}>
              {fact.value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" shape="rounded" onClick={onEdit}>
          {t('accounts.edit')}
        </Button>
        <Button
          variant="outline"
          shape="rounded"
          className="text-text-2"
          onClick={() => setShowHistory(true)}
        >
          {t('account.historyButton')}
        </Button>
      </div>

      {account.is_active ? (
        closing === null ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hair pt-3">
            <span className="text-[12px] text-text-2">
              {account.is_default ? t('accounts.defaultStays') : t('accounts.deactivateHint')}
            </span>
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
                <div className="min-w-48 flex-1">
                  <SelectField
                    label={t('accounts.moveTo')}
                    value={moveTo}
                    onChange={setMoveTo}
                    options={[
                      { value: '', label: t('accounts.pickTarget') },
                      ...targets.map((other) => ({ value: String(other.id), label: other.title })),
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hair pt-3">
          <span className="text-sm text-text-2">{t('accounts.inactive')}</span>
          {managesAll && (
            <Button
              variant="outline"
              disabled={edit.isPending}
              onClick={() =>
                edit.mutate(
                  { id: account.id, is_active: true },
                  { onSuccess: () => toast.success(t('accounts.saved')), onError: failed },
                )
              }
            >
              {t('accounts.reactivate')}
            </Button>
          )}
        </div>
      )}

      <Dialog
        open={showHistory}
        onClose={() => setShowHistory(false)}
        title={t('account.historyTitle', { name: account.title })}
        closeLabel={t('close')}
      >
        <ul className="m-0 flex list-none flex-col p-0 text-sm">
          {(changes ?? []).map((change) => (
            <li
              key={change.id}
              className="flex flex-col gap-0.5 border-t border-hair py-3 first:border-t-0"
            >
              <span>
                {t('accounts.change', {
                  field: fieldName(change.field),
                  name: change.by ?? t('decision.system'),
                })}
              </span>
              {(change.old || change.new) && (
                <span dir="auto" className="text-text-2">
                  {t('accounts.fromTo', { old: change.old || '–', next: change.new || '–' })}
                </span>
              )}
              <span className="text-[12px] text-text-3 tabular-nums">{f.dateTime(change.at)}</span>
            </li>
          ))}
          {changes?.length === 0 && <li className="text-text-2">{t('accounts.noHistory')}</li>}
        </ul>
      </Dialog>
    </SideCard>
  );
}
