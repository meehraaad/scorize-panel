import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileDrop, PickedFile } from '@/components/ui/Files';
import { checkFile } from '@/lib/files';
import { Icon } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { EXPENSE_FILE_TYPES, MAX_EXPENSE_FILE_BYTES } from '../categories';

const FILE_RULE = { types: EXPENSE_FILE_TYPES, maxBytes: MAX_EXPENSE_FILE_BYTES };

/**
 * An expense's invoice or receipt (the explain sheet, the expense dialog): a PDF or photo up to
 * 10 MB, checked here before it goes (Django checks the bytes too). `refused`: Django said no.
 */
export function ExpenseFile({
  label,
  file,
  onChange,
  refused = false,
  disabled = false,
}: {
  label: string;
  file: File | null;
  onChange: (file: File | null) => void;
  refused?: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const id = useId();
  const [bad, setBad] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      {file ? (
        <PickedFile
          ext={file.name.split('.').pop() ?? ''}
          name={file.name}
          meta={f.fileSize(file.size)}
          removeLabel={t('explain.remove')}
          disabled={disabled}
          onRemove={() => onChange(null)}
        />
      ) : (
        <FileDrop
          id={id}
          compact
          keepLabel
          accept={EXPENSE_FILE_TYPES}
          chooseLabel={label}
          hint={t('explain.fileHint')}
          errorId={bad || refused ? `${id}-error` : null}
          onFile={(next) => {
            if (!next) return;
            const problem = checkFile(next, FILE_RULE);
            setBad(problem !== null);
            if (!problem) onChange(next);
          }}
        />
      )}
      {(bad || refused) && (
        <p id={`${id}-error`} className="m-0 text-sm text-danger">
          {t('explain.badFile')}
        </p>
      )}
    </div>
  );
}

/**
 * The explain form's dashed «فاکتور» button beside its submit (design board «فرم‌ها»): picks one
 * invoice file (checked as above); green once one is attached, and the body shows it to remove.
 */
export function AttachButton({
  file,
  onChange,
  disabled = false,
}: {
  file: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation('finance');
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => input.current?.click()}
        className={`inline-flex h-12 flex-none items-center gap-2 rounded-[14px] px-4 text-sm font-semibold lg:h-14 ${
          file
            ? 'bg-good-tint text-good'
            : 'border border-dashed border-line-3 text-text-2 hover:text-text'
        }`}
      >
        <Icon name={file ? 'check' : 'paperclip'} size={18} />
        {file ? t('explain.attached') : t('explain.attach')}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        accept={EXPENSE_FILE_TYPES.join(',')}
        onChange={(event) => {
          const next = event.target.files?.[0];
          event.target.value = '';
          if (!next) return;
          if (checkFile(next, FILE_RULE)) toast.error(t('explain.badFile'));
          else onChange(next);
        }}
      />
    </>
  );
}
