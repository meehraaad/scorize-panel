import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/TextField';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { useFormat } from '@/lib/i18n/useFormat';
import { type Explanation, type ExpenseCategory } from '../api';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { useExplain } from '../mutations';
import { CategoryPicker } from './CategoryPicker';
import { AttachButton, ExpenseFile } from './ExpenseFile';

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
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [tried, setTried] = useState(false);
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
  const submit = () => {
    setTried(true);
    if (!category || !title.trim()) return;
    explain.mutate(
      { id: ask.id, category, title: title.trim(), note: note.trim(), file },
      settle('explained'),
    );
  };
  const failed =
    explain.error &&
    Object.keys(wrong).length === 0 &&
    financeError(explain.error) !== 'errors.explained'
      ? t(financeError(explain.error))
      : null;

  return (
    <Dialog
      open
      onClose={onLater}
      guard={category !== null || title.trim() !== '' || note.trim() !== '' || file !== null}
      title={t('explain.title')}
      closeLabel={laterLabel}
      footer={
        <div className="flex w-full gap-2.5">
          <AttachButton file={file} onChange={setFile} disabled={explain.isPending} />
          <Button
            variant="dark"
            size="lg"
            shape="rounded"
            className="flex-1 font-extrabold"
            disabled={explain.isPending}
            onClick={submit}
          >
            {t('explain.save')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {step && step.count > 1 && (
          <p className="m-0 text-sm text-text-2">
            {t('explain.step', { n: f.number(step.n), count: f.number(step.count) })}
          </p>
        )}
        <div className="flex flex-col items-center gap-1 rounded-[20px] bg-danger-tint px-4 py-5 text-center">
          <strong className="font-display text-[34px] leading-tight font-extrabold tabular-nums">
            {m.signed('−', ask.amount, ask.currency)}
          </strong>
          <span className="text-[13px] text-text-2">
            {t('explain.from', {
              account: m.account(ask.account),
              when: t('explain.when', { day: f.dateShort(when), time: f.time(when) }),
            })}
          </span>
          {!ask.holder && <span className="text-sm text-warn">{t('explain.noHolder')}</span>}
        </div>

        {asking && ask.match && (
          <section
            aria-labelledby={`${fileId}-match`}
            className="flex flex-col gap-3 rounded-[20px] border border-primary/20 bg-tint/60 p-4"
          >
            <h3 id={`${fileId}-match`} className="m-0 text-[15px] font-bold">
              {t('explain.matchQuestion', {
                title: ask.match.title || t(`category.${ask.match.category}`),
              })}
            </h3>
            <span className="text-[13px] text-text-2">
              {t('explain.match.booked', {
                name: ask.match.by?.name ?? '—',
                when: f.dateShort(ask.match.at),
              })}{' '}
              · {m.money(ask.match.amount, ask.currency)}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <Button shape="rounded" disabled={explain.isPending} onClick={link}>
                {t('explain.match.yes')}
              </Button>
              <Button
                variant="outline"
                shape="rounded"
                disabled={explain.isPending}
                onClick={() => setAsking(false)}
              >
                {t('explain.match.no')}
              </Button>
            </div>
          </section>
        )}

        <CategoryPicker
          look="icons"
          legend={asking && ask.match ? t('explain.orPick') : t('explain.category')}
          value={category}
          onChange={setCategory}
          error={tried && !category ? t('explain.categoryNeeded') : undefined}
        />
        <TextField
          label={t('explain.sentence')}
          placeholder={t('explain.lineHint')}
          maxLength={120}
          value={title}
          error={wrong.title || (tried && !title.trim()) ? t('explain.titleNeeded') : undefined}
          onChange={(event) => setTitle(event.target.value)}
        />
        <TextAreaField
          label={t('explain.note')}
          rows={2}
          maxLength={2000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        {file && (
          <ExpenseFile
            label={t('explain.file')}
            file={file}
            onChange={setFile}
            refused={Boolean(wrong.file)}
            disabled={explain.isPending}
          />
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
