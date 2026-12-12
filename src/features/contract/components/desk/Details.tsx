import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
  type SubmitEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import { GuestHeading } from '@/components/applicant/guest/GuestHeading';
import { Icon } from '@/components/ui/Icon';
import { DigitField } from '@/components/ui/DigitField';
import { LazyDatePicker } from '@/components/ui/LazyDatePicker';
import { TextField } from '@/components/ui/TextField';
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
 * waits for. Once the customer agreed to this version they show as a list.
 */
export function DetailsSection({
  details,
  number,
  editable,
  account,
  handle,
}: {
  details: OfferDetails;
  number: string;
  /** Until the contract is signed (`detailsOpen`). */
  editable: boolean;
  /** Their account's email and (masked) mobile: shown, changed only through support. */
  account?: { email: string; phone: string | null } | undefined;
  /** The desk's «تکمیل اطلاعات» calls `submit`. */
  handle?: Ref<DetailsHandle>;
}) {
  const { t } = useTranslation('contract');
  return (
    <section aria-labelledby="offer-details" className="flex flex-col gap-3.5 px-1.5">
      <GuestHeading id="offer-details" number={number}>
        {t('offer.details.title')}
      </GuestHeading>
      {editable ? (
        <DetailsForm details={details} handle={handle} />
      ) : (
        <DetailsList details={details} />
      )}
      {account && <AccountRows account={account} />}
    </section>
  );
}

/** The account's email and mobile under the details: locked, with the reason in one line. */
function AccountRows({ account }: { account: { email: string; phone: string | null } }) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const rows = [
    { key: 'email', value: account.email },
    { key: 'phone', value: account.phone ? f.digits(account.phone) : '' },
  ] as const;
  return (
    <div className="flex flex-col gap-1.5">
      <dl className="m-0 grid sm:grid-cols-2 sm:gap-x-10">
        {rows.map((row) => (
          <div
            key={row.key}
            className="flex min-h-12 items-center justify-between gap-3 border-b border-hair py-2.5"
          >
            <dt className="text-label text-text-2">{t(`offer.details.account.${row.key}`)}</dt>
            <dd className="m-0 flex min-w-0 items-center gap-2 text-small font-semibold">
              <span dir="ltr" className="truncate">
                {row.value || t('offer.details.empty')}
              </span>
              <Icon name="lock" size={14} className="flex-none text-text-3" />
            </dd>
          </div>
        ))}
      </dl>
      <p className="m-0 text-caption leading-6 text-text-2">{t('offer.details.account.locked')}</p>
    </div>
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
    <div>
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

/** What the desk's «ثبت اطلاعات» does: show what is missing, or save what is left. */
export interface DetailsHandle {
  submit: () => void;
}

/** How long typing pauses before the changed fields save themselves. */
const AUTOSAVE_MS = 700;

type Values = Record<OfferDetailField, string>;

/**
 * One form for every detail, on the page. What changes saves itself once typing pauses (only the
 * changed fields, and only those that are complete: a name not emptied, a national code of 10
 * digits); the footer says whether it is saving or saved. `handle`: the desk's «ثبت اطلاعات».
 */
function DetailsForm({
  details,
  handle,
}: {
  details: OfferDetails;
  handle: Ref<DetailsHandle> | undefined;
}) {
  const { t } = useTranslation('contract');
  const save = useSaveOfferDetails();
  const [values, setValues] = useState<Values>(() => ({
    first_name: details.first_name,
    last_name: details.last_name,
    father_name: details.father_name,
    national_id: details.national_id,
    address: details.address,
    language_score: details.language_score,
    language_deadline: details.language_deadline ?? '',
  }));
  // What the server has: the next save sends only what differs from it.
  const saved = useRef(values);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const needed = new Set(details.needed);
  const set = (field: OfferDetailField) => (value: string) => {
    setValues((now) => ({ ...now, [field]: value }));
    setErrors(({ [field]: _, ...rest }) => rest);
  };
  const label = (field: OfferDetailField) =>
    needed.has(field)
      ? t('offer.details.requiredLabel', { name: t(`offer.details.input.${field}`) })
      : t(`offer.details.input.${field}`);
  const form = useRef<HTMLFormElement>(null);

  // The changed fields that may be sent now.
  const ready = (now: Values) =>
    Object.fromEntries(
      (Object.keys(now) as OfferDetailField[])
        .filter((field) => now[field].trim() !== saved.current[field].trim())
        .filter(
          (field) => !((field === 'first_name' || field === 'last_name') && !now[field].trim()),
        )
        .filter((field) => !(field === 'national_id' && now[field] && now[field].length !== 10))
        .map((field) => [field, now[field]]),
    ) as Partial<Values>;

  const send = (now: Values) => {
    const changed = ready(now);
    if (!Object.keys(changed).length) return;
    setState('saving');
    save.mutate(changed, {
      onSuccess: () => {
        saved.current = { ...saved.current, ...changed };
        setState('saved');
      },
      onError: (error) => {
        setState('idle');
        const found = fieldErrors(error);
        setErrors((before) => ({ ...before, ...found }));
        if (!Object.keys(found).length) toast.error(t('offer.error'));
      },
    });
  };
  // Effects call the latest `send` without re-running when it changes.
  const sendLatest = useEffectEvent(send);

  // Saves itself once typing pauses.
  useEffect(() => {
    const timer = window.setTimeout(() => sendLatest(values), AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
  }, [values]);

  // «ثبت اطلاعات»: mark the empty required fields and go to the first, or save what is left now.
  useImperativeHandle(handle, () => ({
    submit: () => {
      const empty = details.needed.filter((field) => !values[field].trim());
      const marks: Record<string, string> = Object.fromEntries(
        empty.map((field) => [field, t('offer.details.required')]),
      );
      if (values.national_id && values.national_id.length !== 10)
        marks.national_id = t('offer.details.tenDigits');
      setErrors(marks);
      const names = Object.keys(marks);
      if (!names.length) {
        send(values);
        return;
      }
      // The first of them as the form lists them; focusing scrolls it into view.
      [...(form.current?.querySelectorAll<HTMLElement>('[name]') ?? [])]
        .find((field) => names.includes(field.getAttribute('name') ?? ''))
        ?.focus();
    },
  }));
  const badCode =
    values.national_id.length === 10 && normalizeNationalCode(values.national_id) === null;

  return (
    <form
      ref={form}
      className="flex flex-col"
      onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        send(values);
      }}
      noValidate
    >
      <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 lg:gap-x-4">
        <TextField
          size="sm"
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
          size="sm"
          label={label('last_name')}
          name="last_name"
          aria-required={needed.has('last_name') || undefined}
          autoComplete="family-name"
          maxLength={128}
          value={values.last_name}
          error={errors.last_name}
          onChange={(event) => set('last_name')(event.target.value)}
        />
        <TextField
          size="sm"
          label={label('father_name')}
          name="father_name"
          aria-required={needed.has('father_name') || undefined}
          maxLength={32}
          value={values.father_name}
          error={errors.father_name}
          onChange={(event) => set('father_name')(event.target.value)}
        />
        <DigitField
          size="sm"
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
        <div className="col-span-2">
          <TextField
            size="sm"
            label={label('address')}
            name="address"
            aria-required={needed.has('address') || undefined}
            autoComplete="street-address"
            maxLength={200}
            value={values.address}
            error={errors.address}
            onChange={(event) => set('address')(event.target.value)}
          />
        </div>
        <TextField
          size="sm"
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
      <p role="status" className="m-0 flex min-h-11 items-center gap-2 text-caption text-text-2">
        {state === 'saved' && <Icon name="check" size={14} className="text-good" />}
        {state === 'saving'
          ? t('offer.details.saving')
          : state === 'saved'
            ? t('offer.details.autoSaved')
            : t('offer.details.text')}
      </p>
    </form>
  );
}
