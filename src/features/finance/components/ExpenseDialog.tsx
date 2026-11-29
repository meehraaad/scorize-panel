import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, SelectField, TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { FileDrop, PickedFile } from '@/components/ui/Files';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { LazyDatePicker } from '@/components/ui/LazyDatePicker';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@/lib/api/client';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { parseValue, toValue } from '@/lib/calendar';
import { checkFile } from '@/lib/files';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { toLatinDigits } from '@/lib/text';
import { safeHref } from '@/lib/url';
import {
  expenseAccountsQuery,
  expenseChangesQuery,
  type Explanation,
  type Expense,
  type ExpenseCategory,
} from '../api';
import {
  COMMON_CATEGORIES,
  EXPENSE_FILE_TYPES,
  MAX_EXPENSE_FILE_BYTES,
  MORE_CATEGORIES,
} from '../categories';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { useDeleteExpense, useSaveExpense, type ExpenseWrite } from '../mutations';

const FILE_RULE = { types: EXPENSE_FILE_TYPES, maxBytes: MAX_EXPENSE_FILE_BYTES };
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
  onClose,
}: {
  expense: (Expense & { may_change: boolean }) | null;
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
  const [title, setTitle] = useState(expense?.title ?? '');
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '');
  const [account, setAccount] = useState(expense ? String(expense.account.id) : '');
  const [at, setAt] = useState(toValue(expense?.at ? new Date(expense.at) : new Date(), true));
  const [category, setCategory] = useState<ExpenseCategory | null>(expense?.category ?? null);
  const [more, setMore] = useState(
    expense !== null && !(COMMON_CATEGORIES as readonly string[]).includes(expense.category),
  );
  const [note, setNote] = useState(expense?.note ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [badFile, setBadFile] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const offered = offeredWithdrawal(save.error);
  const wrong = fieldErrors(save.error);
  const bookable = (accounts.data?.results ?? []).filter(
    (item) => item.bookable || item.id === expense?.account.id,
  );
  const picked = bookable.find((item) => String(item.id) === account);
  const number = Number(toLatinDigits(amount));
  const valid =
    title.trim() && category && picked && Number.isInteger(number) && number > 0 && parseValue(at);

  const send = (extra: Partial<ExpenseWrite> = {}) => {
    if (!category || !picked) return;
    const when = parseValue(at) ?? new Date();
    const body: Partial<ExpenseWrite> & { id?: number } = {
      title: title.trim(),
      category,
      note: note.trim(),
      file,
      ...extra,
    };
    if (!fromSms)
      Object.assign(body, { amount: number, account: picked.id, at: when.toISOString() });
    if (expense) body.id = expense.id;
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

  const errorOf = (field: Field) => (wrong[field] ? t(`expense.errors.${field}`) : undefined);
  const options = [...COMMON_CATEGORIES, ...(more ? MORE_CATEGORIES : [])].map((value) => ({
    value,
    label: t(`category.${value}`),
  }));
  const noAccounts = accounts.isSuccess && bookable.length === 0;

  return (
    <Dialog
      open
      onClose={onClose}
      title={t(expense ? 'expense.editTitle' : 'expense.newTitle')}
      subtitle={expense ? m.money(expense.amount, expense.currency) : t('expense.subtitle')}
      closeLabel={t('close')}
      footer={
        readOnly ? (
          <Button variant="outline" onClick={onClose}>
            {t('close')}
          </Button>
        ) : (
          <>
            <Button
              disabled={save.isPending || !valid || offered !== null || noAccounts}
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
            onChange={(event) => setTitle(event.target.value)}
          />
          <SelectField
            label={t('expense.account')}
            value={account}
            onChange={setAccount}
            disabled={fromSms || readOnly}
            error={errorOf('account')}
            options={[
              { value: '', label: t('expense.pickAccount') },
              ...bookable.map((item) => ({ value: String(item.id), label: m.account(item) })),
            ]}
          />
          <TextField
            label={t('expense.amount')}
            hint={
              picked
                ? t('expense.amountHint', { unit: t(`currency.${picked.currency}`) })
                : undefined
            }
            inputMode="numeric"
            dir="ltr"
            value={amount}
            disabled={fromSms || readOnly}
            error={errorOf('amount')}
            onChange={(event) => setAmount(event.target.value.replace(/[^\d۰-۹٠-٩]/g, ''))}
          />
          <LazyDatePicker
            label={t('expense.at')}
            value={at}
            time
            only="past"
            onChange={setAt}
            error={errorOf('at')}
          />
          <ChoiceGroup
            legend={t('expense.category')}
            look="pills"
            value={category}
            onChange={setCategory}
            options={options}
            extra={
              !more && (
                <button
                  type="button"
                  onClick={() => setMore(true)}
                  className="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold text-primary-text hover:bg-tint focus-visible:outline-2 focus-visible:outline-focus"
                >
                  {t('explain.more')}
                </button>
              )
            }
          />
          <TextAreaField
            label={t('explain.note')}
            rows={2}
            maxLength={2000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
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
        {!readOnly &&
          (file ? (
            <PickedFile
              ext={file.name.split('.').pop() ?? ''}
              name={file.name}
              meta={f.fileSize(file.size)}
              removeLabel={t('explain.remove')}
              onRemove={() => setFile(null)}
            />
          ) : (
            <FileDrop
              id={fileId}
              compact
              keepLabel
              accept={EXPENSE_FILE_TYPES}
              chooseLabel={t('expense.file')}
              hint={t('explain.fileHint')}
              errorId={badFile ? `${fileId}-error` : null}
              onFile={(next) => {
                if (!next) return;
                const problem = checkFile(next, FILE_RULE);
                setBadFile(problem !== null);
                if (!problem) setFile(next);
              }}
            />
          ))}
        {badFile && (
          <p id={`${fileId}-error`} className="m-0 text-sm text-danger">
            {t('explain.badFile')}
          </p>
        )}
        {!expense && <p className="m-0 text-sm leading-6 text-text-2">{t('expense.later')}</p>}

        {expense && (
          <section aria-labelledby={`${fileId}-history`} className="flex flex-col gap-2 pt-2">
            <h3 id={`${fileId}-history`} className="m-0 text-sm font-semibold text-text-2">
              {t('expense.history')}
            </h3>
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
