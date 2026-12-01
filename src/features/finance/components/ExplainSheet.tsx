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
import { AmountHeader } from './AmountHeader';
import { CategoryPicker } from './CategoryPicker';
import { ExpenseFile } from './ExpenseFile';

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
      closeLabel={t('close')}
      footer={
        <>
          {!(asking && ask.match) && (
            <Button disabled={explain.isPending} onClick={submit}>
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
          <AmountHeader
            amount={t('explain.out', { amount: m.money(ask.amount, ask.currency) })}
            where={t('explain.from', {
              account: m.account(ask.account),
              when: t('explain.when', { day: f.dateShort(when), time: f.time(when) }),
            })}
          >
            {!ask.holder && <p className="m-0 text-sm text-warn">{t('explain.noHolder')}</p>}
          </AmountHeader>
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
            <CategoryPicker
              legend={t('explain.category')}
              value={category}
              onChange={setCategory}
              error={tried && !category ? t('explain.categoryNeeded') : undefined}
            />
            <TextField
              label={t('explain.line')}
              hint={t('explain.lineHint')}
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
            <div className="flex flex-col gap-2">
              <span className="text-[15px] font-medium">{t('explain.file')}</span>
              <ExpenseFile
                label={t('explain.file')}
                file={file}
                onChange={setFile}
                refused={Boolean(wrong.file)}
                disabled={explain.isPending}
              />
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
