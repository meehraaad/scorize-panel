import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { AmountField } from '@/components/ui/AmountField';
import { SelectField, TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { LazyDatePicker } from '@/components/ui/LazyDatePicker';
import { Notice } from '@/components/ui/Notice';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@/lib/api/client';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { parseValue, toValue } from '@/lib/calendar';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { safeHref } from '@/lib/url';
import {
  expenseAccountsQuery,
  expenseChangesQuery,
  type Explanation,
  type Expense,
  type ExpenseCategory,
} from '../api';
import type { MonthValue, RecurringState } from '../boardApi';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { useDeleteExpense, useSaveExpense, type ExpenseWrite } from '../mutations';
import { CategoryPicker } from './CategoryPicker';
import { ExpenseFile } from './ExpenseFile';

type Field = 'title' | 'amount' | 'account' | 'at';

/** Django's 409 when a withdrawal SMS of this amount on this account has no explanation yet. */
function offeredWithdrawal(error: unknown): Explanation | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const body = error.body as { code?: unknown; withdrawal?: Explanation } | null;
  return body?.code === 'withdrawal_match' && body.withdrawal ? body.withdrawal : null;
}

/**
 * «ثبت هزینه» (canvas board 4): an expense with no bank SMS (office shopping), or an expense's
 * details. Only accounts the person may book on are offered; Django refuses the rest anyway. When
 * the bank's SMS for the same spend is already here, Django says so and the person picks: it is
 * that withdrawal (booked as its explanation) or a separate spend. An expense from an SMS keeps the
 * message's account, amount and time; a reader without the write key sees it read-only.
 */
export default function ExpenseDialog({
  expense,
  pays,
  onClose,
}: {
  expense: (Expense & { may_change: boolean }) | null;
  /** A recurring payment («اجارهٔ دفتر») this expense pays for a Persian month (`1405-09`): once. */
  pays?: { recurring: RecurringState; period: MonthValue } | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const fileId = useId();
  const accounts = useQuery(expenseAccountsQuery);
  const save = useSaveExpense();
  const remove = useDeleteExpense();
  const changes = useQuery({
    ...expenseChangesQuery(expense?.id ?? 0),
    enabled: expense !== null,
  });
  const fromSms = Boolean(expense?.withdrawal);
  const readOnly = expense !== null && !expense.may_change;
  const [title, setTitle] = useState(expense?.title ?? pays?.recurring.title ?? '');
  const [amount, setAmount] = useState<number | null>(
    expense?.amount ?? pays?.recurring.amount ?? null,
  );
  const [account, setAccount] = useState(
    expense
      ? String(expense.account.id)
      : pays?.recurring.wallet
        ? String(pays.recurring.wallet)
        : '',
  );
  const [at, setAt] = useState(toValue(expense?.at ? new Date(expense.at) : new Date(), true));
  const [category, setCategory] = useState<ExpenseCategory | null>(
    expense?.category ?? pays?.recurring.category ?? null,
  );
  const [note, setNote] = useState(expense?.note ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [tried, setTried] = useState(false);
  const [dirty, setDirty] = useState(false);
  const offered = offeredWithdrawal(save.error);
  const wrong = fieldErrors(save.error);
  const bookable = (accounts.data?.results ?? []).filter(
    (item) => item.bookable || item.id === expense?.account.id,
  );
  const picked = bookable.find((item) => String(item.id) === account);
  /** A field changed: the answer to the last try (an offered withdrawal, a refusal) no longer holds. */
  const edit =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      if (save.error) save.reset();
      setDirty(true);
      set(value);
    };

  const send = (extra: Partial<ExpenseWrite> = {}) => {
    setTried(true);
    if (!category || !picked || !title.trim() || (!fromSms && !amount)) return;
    const when = parseValue(at) ?? new Date();
    const body: Partial<ExpenseWrite> & { id?: number } = {
      title: title.trim(),
      category,
      note: note.trim(),
      file,
      ...extra,
    };
    if (!fromSms) Object.assign(body, { amount, account: picked.id, at: when.toISOString() });
    if (expense) body.id = expense.id;
    else if (pays) Object.assign(body, { recurring: pays.recurring.id, period: pays.period });
    save.mutate(body, {
      onSuccess: () => {
        toast.success(t(expense ? 'expense.saved' : 'expense.created'));
        onClose();
      },
      onError: (error) => {
        if (offeredWithdrawal(error) || Object.keys(fieldErrors(error)).length > 0) return;
        toast.error(t(financeError(error)));
      },
    });
  };
  const erase = () =>
    expense &&
    remove.mutate(expense.id, {
      onSuccess: () => {
        toast.success(t('expense.deleted'));
        onClose();
      },
      onError: (error) => toast.error(t(financeError(error))),
    });

  const missing: Partial<Record<Field | 'category', string>> = tried
    ? {
        ...(!title.trim() && { title: t('expense.errors.title') }),
        ...(!fromSms && !amount && { amount: t('expense.errors.amount') }),
        ...(!picked && { account: t('expense.errors.accountNeeded') }),
        ...(!category && { category: t('expense.errors.category') }),
      }
    : {};
  const errorOf = (field: Field) =>
    wrong[field] ? t(`expense.errors.${field}`) : (missing[field] ?? undefined);
  const noAccounts = accounts.isSuccess && bookable.length === 0;

  return (
    <Dialog
      open
      onClose={onClose}
      guard={dirty || file !== null}
      title={
        expense
          ? t('expense.editTitle')
          : pays
            ? t('expense.payTitle', { title: pays.recurring.title })
            : t('expense.newTitle')
      }
      subtitle={
        expense
          ? m.money(expense.amount, expense.currency)
          : pays
            ? t('expense.paySubtitle')
            : t('expense.subtitle')
      }
      closeLabel={t('close')}
      footer={
        readOnly ? (
          <Button variant="outline" onClick={onClose}>
            {t('close')}
          </Button>
        ) : (
          <>
            <Button
              disabled={save.isPending || offered !== null || noAccounts}
              onClick={() => send()}
            >
              {t(expense ? 'expense.saveEdit' : 'expense.save')}
            </Button>
            <Button variant="outline" onClick={onClose}>
              {t('cancel')}
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {readOnly && <Notice tone="info">{t('expense.readOnly')}</Notice>}
        {fromSms && <Notice tone="info">{t('expense.fromSms')}</Notice>}
        {accounts.isError && (
          <Notice tone="error">
            {t('expense.accountsError')}{' '}
            <button
              type="button"
              onClick={() => void accounts.refetch()}
              className="font-semibold text-primary-text underline-offset-4 hover:underline"
            >
              {t('expense.retry')}
            </button>
          </Notice>
        )}
        {noAccounts && !expense && (
          <Notice tone="warn">
            <strong className="block">{t('expense.notYours.title')}</strong>
            {t('expense.notYours.text')}
          </Notice>
        )}
        {offered && (
          <section
            aria-labelledby={`${fileId}-offer`}
            className="flex flex-col gap-3 rounded-3xl bg-tint p-5"
          >
            <h3 id={`${fileId}-offer`} className="m-0 text-base font-bold">
              {t('expense.match.title')}
            </h3>
            <p className="m-0 text-sm leading-6 text-text-2">
              {t('expense.match.text', {
                account: m.account(offered.account),
                when: f.dateTime(offered.occurred_at ?? offered.received_at),
              })}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={save.isPending} onClick={() => send({ withdrawal: offered.id })}>
                {t('expense.match.same')}
              </Button>
              <Button
                variant="outline"
                disabled={save.isPending}
                onClick={() => send({ separate: true })}
              >
                {t('expense.match.separate')}
              </Button>
            </div>
          </section>
        )}
        <fieldset disabled={readOnly} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
          <TextField
            label={t('expense.title')}
            maxLength={120}
            value={title}
            error={errorOf('title')}
            onChange={(event) => edit(setTitle)(event.target.value)}
          />
          <SelectField
            label={t('expense.account')}
            value={account}
            onChange={edit(setAccount)}
            disabled={fromSms || readOnly}
            error={errorOf('account')}
            options={[
              { value: '', label: t('expense.pickAccount') },
              ...bookable.map((item) => ({ value: String(item.id), label: m.account(item) })),
            ]}
          />
          <AmountField
            label={t('expense.amount')}
            hint={
              picked
                ? t('expense.amountHint', { unit: t(`currency.${picked.currency}`) })
                : undefined
            }
            value={amount}
            disabled={fromSms || readOnly}
            error={errorOf('amount')}
            onChange={edit(setAmount)}
          />
          {fromSms && expense?.at ? (
            // The bank's time: an SMS expense keeps it.
            <TextField label={t('expense.at')} readOnly value={f.dateTime(expense.at)} />
          ) : (
            <LazyDatePicker
              label={t('expense.at')}
              value={at}
              time
              only="past"
              onChange={edit(setAt)}
              error={errorOf('at')}
            />
          )}
          <CategoryPicker
            legend={t('expense.category')}
            value={category}
            onChange={edit(setCategory)}
            error={missing.category}
          />
          <TextAreaField
            label={t('explain.note')}
            rows={2}
            maxLength={2000}
            value={note}
            onChange={(event) => edit(setNote)(event.target.value)}
          />
        </fieldset>
        {expense?.file && !file && (
          <a
            href={safeHref(expense.file)}
            target="_blank"
            rel="noreferrer"
            className="text-sm font-semibold text-primary-text underline-offset-4 hover:underline"
          >
            {t('expense.openFile')}
          </a>
        )}
        {!readOnly && <ExpenseFile label={t('expense.file')} file={file} onChange={setFile} />}
        {!expense && <p className="m-0 text-sm leading-6 text-text-2">{t('expense.later')}</p>}

        {expense && (
          <section aria-labelledby={`${fileId}-history`} className="flex flex-col gap-2 pt-2">
            <h3 id={`${fileId}-history`} className="m-0 text-sm font-semibold text-text-2">
              {t('expense.history')}
            </h3>
            {changes.isPending && <SkeletonRows rows={2} />}
            {changes.isError && (
              <p className="m-0 text-sm text-danger">
                {t('expense.historyError')}{' '}
                <button
                  type="button"
                  onClick={() => void changes.refetch()}
                  className="font-semibold text-primary-text underline-offset-4 hover:underline"
                >
                  {t('expense.retry')}
                </button>
              </p>
            )}
            {changes.data && changes.data.results.length === 0 && (
              <p className="m-0 text-sm text-text-2">{t('expense.noHistory')}</p>
            )}
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {changes.data?.results.map((change) => (
                <li key={change.id} className="text-sm leading-6">
                  <span className="font-semibold">{change.by.name}</span>{' '}
                  {t(`expense.actions.${change.action}`)}
                  <span className="block text-text-2">
                    {change.changes.length > 0
                      ? t('expense.changedAt', {
                          when: f.dateTime(change.at),
                          fields: f.list(
                            change.changes.map((item) =>
                              t(`expense.fields.${item.field}`, { defaultValue: item.field }),
                            ),
                          ),
                        })
                      : f.dateTime(change.at)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {expense?.may_change &&
          (deleting ? (
            <InlineConfirm
              message={t('expense.confirmDelete')}
              confirmLabel={t('expense.delete')}
              cancelLabel={t('cancel')}
              pending={remove.isPending}
              onConfirm={erase}
              onCancel={() => setDeleting(false)}
            />
          ) : (
            <Button variant="danger" className="self-start" onClick={() => setDeleting(true)}>
              {t('expense.delete')}
            </Button>
          ))}
      </div>
    </Dialog>
  );
}
