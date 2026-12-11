import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { GuestHeading } from '@/components/applicant/guest/GuestHeading';
import { Button } from '@/components/ui/Button';
import { StatusText } from '@/components/ui/Chip';
import { Dialog } from '@/components/ui/Dialog';
import { DigitField } from '@/components/ui/DigitField';
import { Icon } from '@/components/ui/Icon';
import { LazyDatePicker } from '@/components/ui/LazyDatePicker';
import { TextAreaField, TextField } from '@/components/ui/TextField';
import type { OfferDetailField, OfferDetails } from '@/lib/agreement/api';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { normalizeNationalCode } from '@/lib/identity';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { useSaveOfferDetails } from '../../mutations';

/** The rows as the section lists them: the name is one row of two fields. */
const ROWS = ['name', 'father_name', 'national_id', 'address', 'language_score'] as const;
type Row = (typeof ROWS)[number];
const FIELDS_OF: Record<Row, OfferDetailField[]> = {
  name: ['first_name', 'last_name'],
  father_name: ['father_name'],
  national_id: ['national_id'],
  address: ['address'],
  language_score: ['language_score', 'language_deadline'],
};

/**
 * «اطلاعات شما» on the offer: the customer's name, father's name, national code and address (they
 * fill the contract's blanks about them) and their language score with its date. What agreeing
 * waits for is marked; one dialog edits them all, until the customer agrees to this version.
 */
export function DetailsSection({
  details,
  number,
  editable,
  onEdit,
}: {
  details: OfferDetails;
  number: string;
  editable: boolean;
  onEdit: () => void;
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const missing = new Set(details.missing);
  const needed = new Set(details.needed);
  const valueOf = (row: Row) => {
    if (row === 'name') return [details.first_name, details.last_name].filter(Boolean).join(' ');
    if (row === 'language_score')
      return [
        details.language_score,
        details.language_deadline &&
          t('offer.details.until', { date: f.date(details.language_deadline) }),
      ]
        .filter(Boolean)
        .join(' · ');
    return details[row];
  };

  return (
    <section aria-labelledby="offer-details" className="flex flex-col gap-3.5 px-1.5">
      <GuestHeading id="offer-details" number={number}>
        {t('offer.details.title')}
      </GuestHeading>
      <p className="m-0 text-small leading-8 text-text-2">
        {details.missing.length ? t('offer.details.missingText') : t('offer.details.text')}
      </p>
      <div className="rounded-[20px] bg-surface px-4 shadow-[0_0_0_0.8px_var(--academy-rim)] lg:rounded-[24px] lg:px-7">
        <dl className="m-0 grid lg:grid-cols-2 lg:gap-x-10">
          {ROWS.map((row) => {
            const value = valueOf(row);
            const empty = FIELDS_OF[row].some((field) => missing.has(field));
            const ltr = row === 'national_id' || row === 'language_score';
            return (
              <div
                key={row}
                className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-hair py-3"
              >
                <dt className="text-label text-text-2">
                  {t(`offer.details.field.${row}`)}
                  {!FIELDS_OF[row].some((field) => needed.has(field)) && (
                    <span className="sr-only"> {t('offer.details.optional')}</span>
                  )}
                </dt>
                <dd className="m-0 min-w-0 text-small font-semibold [overflow-wrap:anywhere]">
                  {empty ? (
                    <StatusText tone="warn">{t('offer.details.needed')}</StatusText>
                  ) : value ? (
                    <span dir={ltr ? 'ltr' : undefined}>{value}</span>
                  ) : (
                    <span className="font-normal text-text-3">{t('offer.details.empty')}</span>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
      {editable && (
        <Button variant="outline" className="self-start" onClick={onEdit}>
          <Icon name="pen" size={16} />
          {details.missing.length ? t('offer.details.fill') : t('offer.details.edit')}
        </Button>
      )}
    </section>
  );
}

/** One form for every detail; only what changed is sent. */
export function DetailsDialog({
  details,
  open,
  onClose,
}: {
  details: OfferDetails;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation('contract');
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('offer.details.title')}
      subtitle={t('offer.details.dialogHint')}
      closeLabel={t('offer.cancel')}
      size="center"
      guard
    >
      {/* Mounted per opening: the form starts from the saved values each time. */}
      <DetailsForm details={details} onDone={onClose} />
    </Dialog>
  );
}

function DetailsForm({ details, onDone }: { details: OfferDetails; onDone: () => void }) {
  const { t } = useTranslation('contract');
  const save = useSaveOfferDetails();
  const initial = {
    first_name: details.first_name,
    last_name: details.last_name,
    father_name: details.father_name,
    national_id: details.national_id,
    address: details.address,
    language_score: details.language_score,
    language_deadline: details.language_deadline ?? '',
  };
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const needed = new Set(details.needed);
  const set = (field: OfferDetailField) => (value: string) =>
    setValues((now) => ({ ...now, [field]: value }));
  const label = (field: OfferDetailField) =>
    needed.has(field)
      ? t(`offer.details.input.${field}`)
      : t('offer.details.optionalLabel', { name: t(`offer.details.input.${field}`) });
  const badCode =
    values.national_id.length === 10 && normalizeNationalCode(values.national_id) === null;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const missing: Record<string, string> = {};
    for (const field of ['first_name', 'last_name'] as const)
      if (!values[field].trim()) missing[field] = t('offer.details.required');
    if (values.national_id && values.national_id.length !== 10)
      missing.national_id = t('offer.details.tenDigits');
    if (Object.keys(missing).length) {
      setErrors(missing);
      return;
    }
    const changed = Object.fromEntries(
      Object.entries(values).filter(
        ([field, value]) => value.trim() !== initial[field as keyof typeof initial].trim(),
      ),
    ) as Partial<Record<OfferDetailField, string>>;
    if (!Object.keys(changed).length) {
      onDone();
      return;
    }
    save.mutate(changed, {
      onSuccess: () => {
        toast.success(t('offer.details.saved'));
        onDone();
      },
      onError: (error) => {
        const found = fieldErrors(error);
        setErrors(found);
        if (!Object.keys(found).length) toast.error(t('offer.error'));
      },
    });
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={label('first_name')}
          autoComplete="given-name"
          maxLength={30}
          value={values.first_name}
          error={errors.first_name}
          onChange={(event) => set('first_name')(event.target.value)}
        />
        <TextField
          label={label('last_name')}
          autoComplete="family-name"
          maxLength={128}
          value={values.last_name}
          error={errors.last_name}
          onChange={(event) => set('last_name')(event.target.value)}
        />
      </div>
      <TextField
        label={label('father_name')}
        maxLength={32}
        value={values.father_name}
        error={errors.father_name}
        onChange={(event) => set('father_name')(event.target.value)}
      />
      <DigitField
        label={label('national_id')}
        maxDigits={10}
        placeholder="0012345678"
        value={values.national_id}
        error={errors.national_id}
        hint={badCode ? t('offer.details.codeCheck') : undefined}
        onChange={set('national_id')}
      />
      <TextAreaField
        label={label('address')}
        rows={3}
        maxLength={200}
        value={values.address}
        error={errors.address}
        onChange={(event) => set('address')(event.target.value)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={label('language_score')}
          placeholder={t('offer.details.scoreExample')}
          maxLength={200}
          value={values.language_score}
          error={errors.language_score}
          onChange={(event) => set('language_score')(event.target.value)}
        />
        <LazyDatePicker
          label={label('language_deadline')}
          clearable
          value={values.language_deadline}
          error={errors.language_deadline}
          onChange={set('language_deadline')}
        />
      </div>
      <div className="flex flex-col gap-1 pt-1">
        <Button type="submit" disabled={save.isPending}>
          {t('offer.details.save')}
        </Button>
        <Button variant="quiet" onClick={onDone}>
          {t('offer.cancel')}
        </Button>
      </div>
    </form>
  );
}
