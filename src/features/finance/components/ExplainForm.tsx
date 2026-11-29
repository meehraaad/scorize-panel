import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup, TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { FileDrop, PickedFile } from '@/components/ui/Files';
import { TextField } from '@/components/ui/TextField';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { checkFile } from '@/lib/files';
import { useFormat } from '@/lib/i18n/useFormat';
import { type Explanation, type ExpenseCategory } from '../api';
import {
  COMMON_CATEGORIES,
  EXPENSE_FILE_TYPES,
  MAX_EXPENSE_FILE_BYTES,
  MORE_CATEGORIES,
} from '../categories';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { useExplain } from '../mutations';

const FILE_RULE = { types: EXPENSE_FILE_TYPES, maxBytes: MAX_EXPENSE_FILE_BYTES };

/**
 * «این پول برای چه بود؟» (canvas board 5): one withdrawal, its amount large, a few familiar
 * categories, one line and an optional invoice photo, one button pinned under the form (on phones
 * too). When a manual expense fits, the question is «همین هزینه است؟» first. A sheet on phones, a
 * side panel from lg up; used by «خروجی‌ها» and the once-a-session popup. The caller keys it by
 * the withdrawal, so the next one starts blank. Closing it is `onLater`.
 */
export function ExplainSheet({
  ask,
  step,
  onDone,
  onLater,
  laterLabel,
}: {
  ask: Explanation;
  /** «۱ از ۲»: in the popup. */
  step?: { n: number; count: number } | undefined;
  /** Explained, linked, or someone else got there first (`conflict`). */
  onDone: (outcome: 'explained' | 'linked' | 'conflict') => void;
  onLater: () => void;
  laterLabel: string;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const explain = useExplain();
  const fileId = useId();
  const [asking, setAsking] = useState(ask.match !== null);
  const [category, setCategory] = useState<ExpenseCategory | null>(null);
  const [more, setMore] = useState(false);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [badFile, setBadFile] = useState(false);
  const wrong = fieldErrors(explain.error);
  const when = ask.occurred_at ?? ask.received_at;

  const settle = (outcome: 'explained' | 'linked') => ({
    onSuccess: () => onDone(outcome),
    onError: (error: unknown) => {
      if (financeError(error) === 'errors.explained') onDone('conflict');
    },
  });
  const link = () =>
    ask.match && explain.mutate({ id: ask.id, expense: ask.match.id }, settle('linked'));
  const submit = () =>
    category &&
    explain.mutate(
      { id: ask.id, category, title: title.trim(), note: note.trim(), file },
      settle('explained'),
    );
  const failed =
    explain.error &&
    Object.keys(wrong).length === 0 &&
    financeError(explain.error) !== 'errors.explained'
      ? t(financeError(explain.error))
      : null;

  const options = [...COMMON_CATEGORIES, ...(more ? MORE_CATEGORIES : [])].map((value) => ({
    value,
    label: t(`category.${value}`),
  }));

  return (
    <Dialog
      open
      onClose={onLater}
      title={t('explain.title')}
      closeLabel={t('close')}
      footer={
        <>
          {!(asking && ask.match) && (
            <Button disabled={explain.isPending || !category || !title.trim()} onClick={submit}>
              {t('explain.save')}
            </Button>
          )}
          <Button variant="outline" onClick={onLater}>
            {laterLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          {step && step.count > 1 && (
            <p className="m-0 text-sm text-text-2">
              {t('explain.step', { n: f.number(step.n), count: f.number(step.count) })}
            </p>
          )}
          <p className="m-0 font-display text-[34px] leading-tight font-bold text-text tabular-nums lg:text-[40px]">
            {t('explain.out', { amount: m.money(ask.amount, ask.currency) })}
          </p>
          <p className="m-0 text-sm text-text-2">
            {t('explain.from', {
              account: m.account(ask.account),
              when: t('explain.when', { day: f.dateShort(when), time: f.time(when) }),
            })}
          </p>
          {!ask.holder && <p className="m-0 text-sm text-warn">{t('explain.noHolder')}</p>}
        </div>

        {asking && ask.match ? (
          <section
            aria-labelledby={`${fileId}-match`}
            className="flex flex-col gap-4 rounded-3xl bg-tint p-5"
          >
            <h3 id={`${fileId}-match`} className="m-0 text-base font-bold">
              {t('explain.match.title')}
            </h3>
            <div className="flex items-start justify-between gap-3">
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="font-semibold">
                  {ask.match.title || t(`category.${ask.match.category}`)}
                </span>
                <span className="text-sm text-text-2">
                  {t('explain.match.booked', {
                    name: ask.match.by?.name ?? '—',
                    when: f.dateShort(ask.match.at),
                  })}
                </span>
              </span>
              <span className="text-sm font-semibold tabular-nums">
                {m.money(ask.match.amount, ask.currency)}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button disabled={explain.isPending} onClick={link}>
                {t('explain.match.yes')}
              </Button>
              <Button
                variant="outline"
                disabled={explain.isPending}
                onClick={() => setAsking(false)}
              >
                {t('explain.match.no')}
              </Button>
            </div>
          </section>
        ) : (
          <>
            <ChoiceGroup
              legend={t('explain.category')}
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
            <TextField
              label={t('explain.line')}
              hint={t('explain.lineHint')}
              maxLength={120}
              value={title}
              error={wrong.title ? t('expense.errors.title') : undefined}
              onChange={(event) => setTitle(event.target.value)}
            />
            <TextAreaField
              label={t('explain.note')}
              rows={2}
              maxLength={2000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <div className="flex flex-col gap-2">
              <span className="text-[15px] font-medium">{t('explain.file')}</span>
              {file ? (
                <PickedFile
                  ext={file.name.split('.').pop() ?? ''}
                  name={file.name}
                  meta={f.fileSize(file.size)}
                  removeLabel={t('explain.remove')}
                  disabled={explain.isPending}
                  onRemove={() => setFile(null)}
                />
              ) : (
                <FileDrop
                  id={fileId}
                  compact
                  keepLabel
                  accept={EXPENSE_FILE_TYPES}
                  chooseLabel={t('explain.file')}
                  hint={t('explain.fileHint')}
                  errorId={badFile ? `${fileId}-error` : null}
                  onFile={(picked) => {
                    if (!picked) return;
                    const problem = checkFile(picked, FILE_RULE);
                    setBadFile(problem !== null);
                    if (!problem) setFile(picked);
                  }}
                />
              )}
              {(badFile || wrong.file) && (
                <p id={`${fileId}-error`} className="m-0 text-sm text-danger">
                  {t('explain.badFile')}
                </p>
              )}
            </div>
          </>
        )}

        {failed && (
          <p role="alert" className="m-0 text-sm text-danger">
            {failed}
          </p>
        )}
      </div>
    </Dialog>
  );
}
