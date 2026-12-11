import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { GuestHeading } from '@/components/applicant/guest/GuestHeading';
import { Button } from '@/components/ui/Button';
import { DigitField } from '@/components/ui/DigitField';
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

/**
 * «اطلاعات شما» on the offer: the customer's name, father's name, national code and address (they
 * fill the contract's blanks about them) and their language certificate with its date, as fields
 * already filled with what we know, changed in place and saved together; «*» marks what agreeing
 * waits for. Once the customer agreed to this version they show as a list. `check`: a new value
 * (agreeing with details missing) marks the empty required fields and goes to the first.
 */
export function DetailsSection({
  details,
  number,
  editable,
  check,
}: {
  details: OfferDetails;
  number: string;
  editable: boolean;
  check: number;
}) {
  const { t } = useTranslation('contract');
  return (
    <section aria-labelledby="offer-details" className="flex flex-col gap-3.5 px-1.5">
      <GuestHeading id="offer-details" number={number}>
        {t('offer.details.title')}
      </GuestHeading>
      <p className="m-0 text-small leading-8 text-text-2">{t('offer.details.text')}</p>
      {editable ? (
        // Mounted afresh when the server's values change: the fields start from what is saved.
        <DetailsForm key={JSON.stringify(details)} details={details} check={check} />
      ) : (
        <DetailsList details={details} />
      )}
    </section>
  );
}

function DetailsList({ details }: { details: OfferDetails }) {
  const { t } = useTranslation('contract');
  const f = useFormat();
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
    <div className="rounded-[20px] bg-surface px-4 shadow-[0_0_0_0.8px_var(--academy-rim)] lg:rounded-[24px] lg:px-7">
      <dl className="m-0 grid lg:grid-cols-2 lg:gap-x-10">
        {ROWS.map((row) => {
          const value = valueOf(row);
          const ltr = row === 'national_id' || row === 'language_score';
          return (
            <div
              key={row}
              className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-hair py-3"
            >
              <dt className="text-label text-text-2">{t(`offer.details.field.${row}`)}</dt>
              <dd className="m-0 min-w-0 text-small font-semibold [overflow-wrap:anywhere]">
                {value ? (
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
  );
}

/** One form for every detail, on the page; only what changed is sent. */
function DetailsForm({ details, check }: { details: OfferDetails; check: number }) {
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
      ? t('offer.details.requiredLabel', { name: t(`offer.details.input.${field}`) })
      : t(`offer.details.input.${field}`);
  const form = useRef<HTMLFormElement>(null);
  const dirty = Object.entries(values).some(
    ([field, value]) => value.trim() !== initial[field as keyof typeof initial].trim(),
  );

  // Agreeing with details missing: mark the empty required fields and go to the first.
  const seen = useRef(check);
  useEffect(() => {
    if (check === seen.current) return;
    seen.current = check;
    const empty = details.needed.filter((field) => !values[field].trim());
    setErrors(Object.fromEntries(empty.map((field) => [field, t('offer.details.required')])));
    // The first of them as the form lists them.
    const input = [...(form.current?.querySelectorAll<HTMLElement>('[name]') ?? [])].find((field) =>
      (empty as string[]).includes(field.getAttribute('name') ?? ''),
    );
    // Focusing scrolls the field into view.
    input?.focus();
  }, [check, details, values, t]);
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
    if (!Object.keys(changed).length) return;
    save.mutate(changed, {
      onSuccess: () => toast.success(t('offer.details.saved')),
      onError: (error) => {
        const found = fieldErrors(error);
        setErrors(found);
        if (!Object.keys(found).length) toast.error(t('offer.error'));
      },
    });
  };

  return (
    <form
      ref={form}
      className="flex flex-col gap-4 rounded-[20px] bg-surface p-4 shadow-[0_0_0_0.8px_var(--academy-rim)] lg:rounded-[24px] lg:p-6"
      onSubmit={submit}
      noValidate
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={label('first_name')}
          name="first_name"
          aria-required={needed.has('first_name') || undefined}
          autoComplete="given-name"
          maxLength={30}
          value={values.first_name}
          error={errors.first_name}
          onChange={(event) => set('first_name')(event.target.value)}
        />
        <TextField
          label={label('last_name')}
          name="last_name"
          aria-required={needed.has('last_name') || undefined}
          autoComplete="family-name"
          maxLength={128}
          value={values.last_name}
          error={errors.last_name}
          onChange={(event) => set('last_name')(event.target.value)}
        />
      </div>
      <TextField
        label={label('father_name')}
        name="father_name"
        aria-required={needed.has('father_name') || undefined}
        maxLength={32}
        value={values.father_name}
        error={errors.father_name}
        onChange={(event) => set('father_name')(event.target.value)}
      />
      <DigitField
        label={label('national_id')}
        name="national_id"
        aria-required={needed.has('national_id') || undefined}
        maxDigits={10}
        placeholder="0012345678"
        value={values.national_id}
        error={errors.national_id}
        hint={badCode ? t('offer.details.codeCheck') : undefined}
        onChange={set('national_id')}
      />
      <TextAreaField
        label={label('address')}
        name="address"
        aria-required={needed.has('address') || undefined}
        rows={3}
        maxLength={200}
        value={values.address}
        error={errors.address}
        onChange={(event) => set('address')(event.target.value)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={label('language_score')}
          name="language_score"
          aria-required={needed.has('language_score') || undefined}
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
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button type="submit" disabled={save.isPending || !dirty}>
          {t('offer.detailsSave')}
        </Button>
        {dirty && <span className="text-caption text-warn">{t('offer.detailsUnsaved')}</span>}
      </div>
    </form>
  );
}
