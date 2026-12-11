import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { GuestHeading } from '@/components/applicant/guest/GuestHeading';
import { Button } from '@/components/ui/Button';
import { DatePicker } from '@/components/ui/DatePicker';
import { DigitField } from '@/components/ui/DigitField';
import { TextField } from '@/components/ui/TextField';
import {
  missingDetails,
  type Agreement,
  type CustomerBlank,
  type CustomerDetails,
} from '@/lib/agreement/api';
import { ApiError } from '@/lib/api/client';
import { useFormat } from '@/lib/i18n/useFormat';
import { normalizeNationalCode } from '@/lib/identity';
import { toast } from '@/lib/toast';
import { useSaveOfferDetails } from '../../mutations';

type Values = { first_name: string; last_name: string } & Record<string, string>;

const valuesOf = (details: CustomerDetails): Values => ({
  ...Object.fromEntries(details.blanks.map((row) => [`blank:${row.name}`, row.value])),
  first_name: details.first_name,
  last_name: details.last_name,
});

/**
 * «اطلاعات شما»: what the customer fills or corrects on the contract themselves: their name and the
 * blanks about them the seller may have left empty (father's name, national code, address, the
 * language certificate and its date). Saving puts them in the contract's text at once, in the
 * same version; the customer agrees only once the required ones are filled.
 */
export function YourDetails({ agreement, number }: { agreement: Agreement; number: string }) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const details = agreement.details;
  const save = useSaveOfferDetails();
  // The server's values; the form keeps the customer's edits until they save.
  const saved = details ? valuesOf(details) : null;
  const [edits, setEdits] = useState<Partial<Values>>({});
  if (!details || !saved) return null;
  const values = { ...saved, ...edits } as Values;
  const changed = Object.keys(edits).some((key) => edits[key] !== saved[key]);
  const missing = missingDetails(agreement);
  const set = (key: string, value: string) => setEdits((before) => ({ ...before, [key]: value }));
  const nameMissing = !values.first_name.trim() || !values.last_name.trim();

  return (
    <section aria-labelledby="offer-details" className="flex flex-col gap-3.5 px-1.5">
      <GuestHeading id="offer-details" number={number}>
        {t('offer.details.title')}
      </GuestHeading>
      <p className="m-0 text-small leading-7 text-text-2">
        {missing.length > 0
          ? t('offer.details.missing', { names: f.list(missing.map((row) => row.name)) })
          : t('offer.details.hint')}
      </p>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
          event.preventDefault();
          if (!changed || nameMissing) return;
          const blanks = Object.fromEntries(
            details.blanks
              .filter((row) => `blank:${row.name}` in edits)
              .map((row) => [row.name, values[`blank:${row.name}`] ?? '']),
          );
          save.mutate(
            {
              ...('first_name' in edits ? { first_name: values.first_name.trim() } : {}),
              ...('last_name' in edits ? { last_name: values.last_name.trim() } : {}),
              blanks,
            },
            {
              onSuccess: () => {
                setEdits({});
                toast.success(t('offer.details.saved'));
              },
              onError: (error) =>
                toast.error(
                  error instanceof ApiError && error.status === 400
                    ? t('offer.details.invalid')
                    : error instanceof ApiError && error.status === 409
                      ? t('offer.changed')
                      : t('offer.error'),
                ),
            },
          );
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label={t('offer.details.firstName')}
            autoComplete="given-name"
            maxLength={32}
            value={values.first_name}
            error={values.first_name.trim() ? undefined : t('offer.details.nameNeeded')}
            onChange={(event) => set('first_name', event.target.value)}
          />
          <TextField
            label={t('offer.details.lastName')}
            autoComplete="family-name"
            maxLength={128}
            value={values.last_name}
            error={values.last_name.trim() ? undefined : t('offer.details.nameNeeded')}
            onChange={(event) => set('last_name', event.target.value)}
          />
          {details.blanks.map((row) => (
            <BlankInput
              key={row.name}
              row={row}
              value={values[`blank:${row.name}`] ?? ''}
              onChange={(value) => set(`blank:${row.name}`, value)}
            />
          ))}
        </div>
        <Button
          type="submit"
          className="self-start"
          disabled={!changed || nameMissing || save.isPending}
        >
          {t('offer.details.save')}
        </Button>
      </form>
    </section>
  );
}

/** One of the customer's blanks: a calendar for a date, ten digits for a national code, else text. */
function BlankInput({
  row,
  value,
  onChange,
}: {
  row: CustomerBlank;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation('contract');
  const label = row.required ? row.name : t('offer.details.optional', { name: row.name });
  if (row.kind === 'date')
    return (
      <DatePicker label={label} clearable openView="years" value={value} onChange={onChange} />
    );
  if (row.national_id) {
    const wrong = value.length === 10 && normalizeNationalCode(value) === null;
    return (
      <DigitField
        label={label}
        maxDigits={10}
        value={value}
        hint={wrong ? t('offer.details.nationalIdCheck') : undefined}
        onChange={onChange}
      />
    );
  }
  if (row.kind === 'number')
    return <DigitField mode="decimal" label={label} value={value} onChange={onChange} />;
  return (
    <TextField
      label={label}
      maxLength={200}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
