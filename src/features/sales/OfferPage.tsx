import { useSuspenseQuery } from '@tanstack/react-query';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { useSearchParams } from '@/lib/router/searchParams';
import { AmountField } from '@/components/ui/AmountField';
import { BackLink } from '@/components/ui/BackLink';
import { Button } from '@/components/ui/Button';
import { SelectField, TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { DatePicker } from '@/components/ui/DatePicker';
import { DigitField } from '@/components/ui/DigitField';
import { Notice } from '@/components/ui/Notice';
import { PageColumns, PageStack } from '@/components/ui/PageColumns';
import { PageHeader } from '@/components/ui/PageHeader';
import { StepBar } from '@/components/ui/Progress';
import { SectionCard } from '@/components/ui/SectionCard';
import { TagList } from '@/components/ui/Tags';
import { TextField } from '@/components/ui/TextField';
import { useFormat } from '@/lib/i18n/useFormat';
import { useDisplayName } from '@/lib/i18n/useDisplayName';
import { ApiError } from '@/lib/api/client';
import { toCalendar, parseValue } from '@/lib/calendar';
import { isNationalIdName, normalizeNationalCode } from '@/lib/identity';
import { namesIn } from '@/lib/contractText';
import { toLatinDigits } from '@/lib/text';
import {
  customerQuery,
  offerQuery,
  templateParam,
  useSaveOffer,
  type ContractFeature,
  type CustomerData,
  type Instalment,
  type Offer,
  type OfferAction,
  type OfferData,
  type ListedServices,
  type ContractVariable,
  type OfferOptions,
} from './api';
import { clausesComplete, offerText } from './clauses';
import { ClauseEditor } from './components/ClauseEditor';
import { ContractChooser } from './components/ContractChooser';
import { ContractSheet } from '@/components/sales/ContractSheet';
import type { ContractDocument } from './api';
import { ScheduleEditor } from './components/ScheduleEditor';
import { useSalesFormat } from './format';
import { customerPath } from './paths';
import {
  rebalance,
  scheduleComplete,
  scheduleProblem,
  scheduleTotal,
  suggestedSchedule,
} from './plan';
import { toast } from '@/lib/toast';

const FLOW = ['draft', 'manager', 'panel', 'signed'] as const;
/** The offer built a step at a time (S71): `?step=1…4`. */
const STEPS = ['s1', 's2', 's3', 's4'] as const;
const stepOf = (value: string | null) => Math.min(Math.max(Number(value) || 1, 1), STEPS.length);

/** The first day of next month, as an ISO date (yyyy-mm-dd). */
const nextMonth = () => {
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
};

const priceOf = (offer: Pick<Offer, 'features' | 'discount'>, options: OfferOptions) =>
  Math.round(
    (options.services
      ? (options.services.price ?? 0)
      : offer.features.reduce(
          (sum, key) => sum + (options.features.find((item) => item.key === key)?.price ?? 0),
          0,
        )) *
      (1 - offer.discount / 100),
  );

/** SVC7: a kind that lists its services starts with its fixed ones. */
const fixedServices = (options: OfferOptions): string[] =>
  (options.services?.services ?? []).filter((row) => row.mode === 'fixed').map((row) => row.key);

/** The chosen services that this kind lists, its fixed ones always in. */
const servicesOn = (chosen: string[] | undefined, options: OfferOptions): string[] =>
  (options.services?.services ?? [])
    .filter((row) => row.mode === 'fixed' || (chosen ?? []).includes(row.key))
    .map((row) => row.key);

/** The standard contract's value in the kind-of-contract choice (its id is null). */
const STANDARD = 'standard';

/** The service an offer starts with: admission if this kind of contract offers it. */
const firstFeature = (options: OfferOptions): ContractFeature[] =>
  options.features.some((item) => item.key === 'admission')
    ? ['admission']
    : options.features.slice(0, 1).map((item) => item.key);

const startingOffer = (customer: CustomerData, options: OfferOptions): Offer => ({
  template: options.template,
  features: options.services ? [] : firstFeature(options),
  ...(options.services ? { services: fixedServices(options) } : {}),
  // The customer's wanted degree, unless this kind of contract isn't offered for it (S73).
  degree:
    customer.headline.degree !== null && options.degrees.includes(customer.headline.degree)
      ? customer.headline.degree
      : (options.degrees[0] ?? 2),
  applies: Math.min(options.max_applies, Math.max(6, options.min_applies)),
  start: nextMonth(),
  months: options.durations.includes(12) ? 12 : (options.durations[0] ?? 12),
  language_score: '',
  language_deadline: '',
  countries: customer.headline.countries.filter((country) => options.countries.includes(country)),
  discount: 0,
  schedule: suggestedSchedule(
    priceOf({ features: firstFeature(options), discount: 0 }, options),
    options.instalments.includes(3) ? 3 : (options.instalments[0] ?? 1),
    nextMonth(),
    options.currency,
  ),
  clauses: [],
  variables: defaultValues(options),
  manager_note: '',
});

/** A blank's value as Django keeps it: a national code in ASCII digits (a string: its leading zero stays). */
const blankValue = (name: string, value: string) =>
  isNationalIdName(name) ? toLatinDigits(value).replace(/\D/g, '') : value;

/** How a blank is typed (S69): older servers send no kind (text) and no `required` (required). */
const kindOf = (row: ContractVariable) => row.kind ?? 'text';
const requiredOf = (row: ContractVariable) => row.required ?? true;

/**
 * A value for each of this kind's blanks (Django's `clean_values`): the draft's, else what the
 * customer's record says (national code, father's name), else the default.
 */
const valuesFor = (values: Record<string, string> | undefined, options: OfferOptions) =>
  Object.fromEntries(
    options.variables.map((row) => [
      row.name,
      blankValue(row.name, values?.[row.name] || options.prefill?.[row.name] || row.default),
    ]),
  );

/** The kind of contract's blanks at their starting values. */
const defaultValues = (options: OfferOptions) => valuesFor(undefined, options);

/** An ISO date as the contract prints it, `1405/11/01` (Django's `variables.jalali`). */
function jalaliText(value: string) {
  const date = parseValue(value);
  if (!date) return value;
  const day = toCalendar(date, 'persian');
  return `${String(day.year)}/${String(day.month).padStart(2, '0')}/${String(day.day).padStart(2, '0')}`;
}

/** One thing that keeps the offer from being sent, on the step and the field that fix it. */
interface Issue {
  step: number;
  /** The id of the field (or its section) to bring into view and focus. */
  field: string;
  text: string;
}

/** Steps of the page the server's 400 fields belong to. */
const FIELD_STEP: Record<string, number> = {
  features: 1,
  services: 1,
  degree: 1,
  applies: 1,
  start: 1,
  months: 1,
  language_score: 1,
  language_deadline: 1,
  countries: 1,
  discount: 2,
  amount: 2,
  schedule: 2,
  clauses: 3,
  variables: 3,
};

/** Focuses the field (or the first control inside a section) and scrolls it to the middle. */
function focusField(field: string) {
  requestAnimationFrame(() => {
    const element = document.getElementById(field);
    if (!element) return;
    const control = element.matches('input, select, textarea, button')
      ? element
      : element.querySelector<HTMLElement>('input:not([readonly]), select, textarea, button');
    element.scrollIntoView({ block: 'center', behavior: 'smooth' });
    (control ?? element).focus({ preventScroll: true });
  });
}

/**
 * The draft moved to another kind of contract (S68): its services that this kind offers, none of
 * its clause edits (they were to the other kind's text), and instalments that follow the price.
 */
const draftOn = (draft: Offer, options: OfferOptions): Offer => {
  if (draft.template === options.template)
    return {
      ...draft,
      variables: valuesFor(draft.variables, options),
      ...(options.services ? { services: servicesOn(draft.services, options) } : {}),
    };
  const features = draft.features.filter((key) =>
    options.features.some((item) => item.key === key),
  );
  return {
    ...draft,
    template: options.template,
    features: options.services ? [] : features.length ? features : firstFeature(options),
    ...(options.services ? { services: servicesOn(draft.services, options) } : {}),
    clauses: [],
    variables: defaultValues(options),
  };
};

/**
 * Build an offer for a customer from a kind of contract (S68: the standard one, or a template the
 * manager keeps, e.g. free apply to Turkey), then send it as is, or send the contract draft to the
 * sales manager; once approved it opens in the customer's panel. Canvas "پیشنهاد و پیش‌نویس
 * قرارداد".
 */
export default function OfferPage() {
  const id = Number(useParams().id);
  const [params, setParams] = useSearchParams();
  const picked = params.get('template');
  const { data: customer } = useSuspenseQuery(customerQuery(id));
  const { data } = useSuspenseQuery(
    offerQuery(id, picked === null ? undefined : templateParam(picked)),
  );
  const update = (change: (search: URLSearchParams) => void, replace = true) =>
    setParams(
      (search) => {
        change(search);
        return search;
      },
      { replace },
    );
  return (
    <OfferForm
      key={data.options.template ?? STANDARD}
      id={id}
      customer={customer}
      data={data}
      step={stepOf(params.get('step'))}
      onStep={(step) => update((search) => search.set('step', String(step)), false)}
      onTemplate={(template) =>
        update((search) => {
          search.set('template', template === null ? STANDARD : String(template));
          search.delete('step');
        })
      }
    />
  );
}

/**
 * The contract as it will print (S71, the last step): this customer's text with the variables
 * coloured in, the services, the price and the instalments. Not approved yet: a draft.
 */
function offerDocument(
  offer: Offer,
  options: OfferData['options'],
  customer: CustomerData,
  schedule: Instalment[],
  total: number,
  kind: string,
): ContractDocument {
  const months = new Date(offer.start);
  months.setMonth(months.getMonth() + offer.months);
  return {
    number: null,
    file_id: null,
    approved_at: null,
    draft: true,
    currency: options.currency,
    template: options.template === null ? '' : kind,
    customer: { name: customer.name, national_code: null, phone: null, email: '' },
    seller: '',
    features: offer.features,
    degrees: [offer.degree],
    countries: offer.countries,
    applies: offer.applies,
    start_date: offer.start,
    end_date: months.toISOString().slice(0, 10),
    months: offer.months,
    language_score: offer.language_score,
    language_deadline: offer.language_deadline || null,
    amount: total,
    installments: schedule.map((row, index) => ({
      id: index,
      number: index,
      amount: row.amount,
      due_date: row.when === 'date' || row.when === 'signing' ? row.date : null,
      condition: null,
    })),
    clauses: offerText(options.clauses, offer.clauses),
    // This customer's clauses framed, as on the approved contract.
    agreement: {
      version: 0,
      changed: offerText(options.clauses, offer.clauses)
        .filter((clause) =>
          offer.clauses.some(
            (edit) =>
              !edit.removed &&
              (edit.clause === null
                ? clause.key?.startsWith('a')
                : clause.key === `c${String(edit.clause)}`),
          ),
        )
        .map((clause) => clause.key ?? clause.title),
      parties: [],
    },
  };
}

function OfferForm({
  id,
  customer,
  data,
  step,
  onStep,
  onTemplate,
}: {
  id: number;
  customer: CustomerData;
  data: OfferData;
  /** 1…4: services and details, price, text and variables, preview and send. */
  step: number;
  onStep: (step: number) => void;
  onTemplate: (template: number | null) => void;
}) {
  const { t } = useTranslation('sales');
  const named = useDisplayName();
  const { t: tc } = useTranslation();
  const f = useFormat();
  const s = useSalesFormat();
  const navigate = useNavigate();
  const save = useSaveOffer(id);
  const { options } = data;
  const sameKind = data.draft !== null && data.draft.template === options.template;
  const [offer, setOffer] = useState<Offer>(() =>
    data.draft ? draftOn(data.draft, options) : startingOffer(customer, options),
  );
  // Until the seller edits the instalments, they follow the price and the start date; once edited
  // (or saved before on this kind of contract), they stay as agreed in the session.
  const [custom, setCustom] = useState(sameKind);
  const set = <K extends keyof Offer>(key: K, value: Offer[K]) => {
    setServerIssues((current) => (current.length ? [] : current));
    setOffer((current) => ({ ...current, [key]: value }));
  };
  const setSchedule = (rows: Instalment[]) => {
    setCustom(true);
    set('schedule', rows);
  };

  const money = (value: number) => s.exact(value, options.currency);
  const price = (key: ContractFeature) =>
    options.features.find((item) => item.key === key)?.price ?? 0;
  const base = offer.features.reduce((sum, key) => sum + price(key), 0);
  const total = priceOf(offer, options);
  // A free contract (a template's services at 0 toman, S68) has no instalments.
  const listed = options.services ?? null;
  const chosenServices = listed ? servicesOn(offer.services, options) : [];
  const free = total === 0 && (listed ? listed.price !== null : offer.features.length > 0);
  // Once edited, the rows typed stay and what is left of the price follows (`rebalance`), also when
  // the price changes afterwards.
  const schedule = free
    ? []
    : custom
      ? rebalance(offer.schedule, total, options.currency)
      : suggestedSchedule(total, offer.schedule.length, offer.start, options.currency);
  // A discount above the limit, or an amount outside the contract's range (S74), goes to the manager first.
  const outsideRange =
    (options.min_amount !== null && total < options.min_amount) ||
    (options.max_amount !== null && total > options.max_amount);
  const needsManager = offer.discount > options.approval_above || outsideRange;
  const rangeText = [
    options.min_amount !== null && money(options.min_amount),
    options.max_amount !== null && money(options.max_amount),
  ]
    .filter(Boolean)
    .join(' – ');
  const rowsDone = (free || scheduleComplete(schedule)) && clausesComplete(offer.clauses);
  const kinds = options.templates.length > 1;
  const addsUp = scheduleTotal(schedule) === total;
  const problem = free ? null : scheduleProblem(schedule, total);
  // Each thing to fix, on the step and field that own it (S71).
  const issues: Issue[] = [];
  if (listed && listed.price === null)
    issues.push({ step: 1, field: 'offer-features', text: t('offer.service.noPrice') });
  if (listed ? !chosenServices.some((key) => key !== 'writing') : offer.features.length === 0)
    issues.push({ step: 1, field: 'offer-features', text: t('offer.issues.features') });
  if (offer.countries.length === 0)
    issues.push({ step: 1, field: 'offer-countries', text: t('offer.issues.countries') });
  if (offer.applies < options.min_applies || offer.applies > options.max_applies) {
    issues.push({
      step: 1,
      field: 'offer-applies',
      text: t('offer.appliesRange', {
        min: f.number(options.min_applies),
        max: f.number(options.max_applies),
      }),
    });
  }
  if (!free && !scheduleComplete(schedule))
    issues.push({ step: 2, field: 'offer-schedule', text: t('offer.schedule.incomplete') });
  else if (!addsUp || problem)
    issues.push({ step: 2, field: 'offer-schedule', text: t('offer.schedule.mismatch') });
  if (!clausesComplete(offer.clauses))
    issues.push({ step: 3, field: 'offer-clauses', text: t('offer.clauses.incomplete') });
  // Only the blanks this contract's text names are asked for: the kind's clauses (Django's `used`)
  // and the clauses the seller wrote or changed. A required one must be filled; optional ones may
  // stay empty.
  const edited = new Set(
    offer.clauses
      .filter((edit) => !edit.removed)
      .flatMap((edit) => namesIn(`${edit.title} ${edit.text}`)),
  );
  const shown = (row: ContractVariable) => row.used !== false || edited.has(row.name);
  options.variables.forEach((row, index) => {
    const value = (offer.variables[row.name] ?? '').trim();
    if (shown(row) && requiredOf(row) && value === '')
      issues.push({
        step: 3,
        field: `offer-var-${String(index)}`,
        text: t('offer.variables.missing', { name: row.name }),
      });
  });
  // What Django refused last time, until the seller changes the offer.
  const [serverIssues, setServerIssues] = useState<Issue[]>([]);
  const allIssues = [...issues, ...serverIssues];
  const blockers = allIssues.map((issue) => issue.text);
  // Steps whose «بعدی» was pressed with something left to fix: their fields show it.
  const [tried, setTried] = useState<number[]>([]);
  const shows = (n: number) => tried.includes(n);
  const issueOf = (field: string) =>
    allIssues.find((issue) => issue.field === field && shows(issue.step))?.text;
  const valid = blockers.length === 0;
  // The customer's details left empty: the seller asks the customer to fill them.
  const forCustomer = options.variables
    .filter((row) => shown(row) && row.customer && (offer.variables[row.name] ?? '').trim() === '')
    .map((row) => row.name);
  const askCustomer = forCustomer.length > 0 && (
    <Notice tone="info">{t('offer.variables.askCustomer', { names: f.list(forCustomer) })}</Notice>
  );
  const names = listed
    ? f.list(
        listed.services.filter((row) => chosenServices.includes(row.key)).map((row) => row.name),
      )
    : f.list(offer.features.map((key) => t(`apply.feature.${key}`)));
  const kind =
    options.templates.find((row) => row.id === options.template)?.name ?? t('chooser.title');
  const [choosing, setChoosing] = useState(false);
  const [big, setBig] = useState(false);
  // What the system fills, as this customer's contract will say it (Django's `values_of`).
  const values: Record<string, string> = {
    ...Object.fromEntries(options.builtins.map((row) => [row.name, ''])),
    'نام مشتری': customer.name,
    'مبلغ قرارداد': money(total),
    // From the instalments step (Django fills them the same way): never typed again.
    'مبلغ کل': money(total),
    پیش‌پرداخت: schedule[0] ? money(schedule[0].amount) : '',
    کشورها: f.list(offer.countries),
    مقطع: tc(`degree.${offer.degree}`),
    'تعداد اپلای': f.number(offer.applies),
    'مدت قرارداد': t('offer.monthsOption', { n: f.number(offer.months) }),
    ...Object.fromEntries(
      options.variables.map((row) => {
        const value = offer.variables[row.name] ?? '';
        return [row.name, kindOf(row) === 'date' && value ? jalaliText(value) : value];
      }),
    ),
  };
  const steps = STEPS.map((key) => ({ key, label: t(`offer.steps.${key}`) }));
  const label = (index: number) => steps[index - 1]?.label ?? '';

  /** «بعدی»: on to the next step, or stay and show what this one still needs, its first field focused. */
  const next = () => {
    const here = issues.filter((issue) => issue.step === step);
    if (here.length === 0) {
      onStep(step + 1);
      return;
    }
    setTried((current) => (current.includes(step) ? current : [...current, step]));
    focusField(here[0]?.field ?? '');
  };
  // A URL change can take longer than a frame. Wait for the target step to mount.
  const pendingFocus = useRef<Issue | null>(null);
  useLayoutEffect(() => {
    const issue = pendingFocus.current;
    pendingFocus.current = null;
    if (issue?.step === step) focusField(issue.field);
  }, [step]);

  const goTo = (issue: Issue) => {
    setTried((current) => (current.includes(issue.step) ? current : [...current, issue.step]));
    if (issue.step === step) focusField(issue.field);
    else {
      pendingFocus.current = issue;
      onStep(issue.step);
    }
  };

  /** Django's 400 as issues on their steps and fields (a blank by its name). */
  const fromServer = (error: unknown): Issue[] => {
    if (!(error instanceof ApiError) || error.status !== 400 || !error.body) return [];
    const body = error.body as Record<string, unknown>;
    const first = (value: unknown) =>
      Array.isArray(value) ? String(value[0] ?? '') : typeof value === 'string' ? value : '';
    return Object.entries(body).flatMap(([key, value]): Issue[] => {
      if (key === 'variables' && value && typeof value === 'object' && !Array.isArray(value))
        return Object.entries(value as Record<string, unknown>).map(([name, message]) => {
          const index = options.variables.findIndex((row) => row.name === name);
          return {
            step: 3,
            field: index < 0 ? 'offer-clauses' : `offer-var-${String(index)}`,
            text: first(message),
          };
        });
      const text = first(value);
      if (!text) return [];
      const at = FIELD_STEP[key] ?? 4;
      const field =
        {
          countries: 'offer-countries',
          applies: 'offer-applies',
          schedule: 'offer-schedule',
          amount: 'offer-schedule',
          discount: 'offer-price',
          clauses: 'offer-clauses',
          variables: 'offer-clauses',
        }[key] ?? (at === 1 ? 'offer-details' : 'offer-note');
      return [{ step: at, field, text }];
    });
  };

  const act = (action: OfferAction) =>
    save.mutate(
      { offer: { ...offer, schedule }, action },
      {
        onError: (error) => {
          const found = fromServer(error);
          if (found.length === 0) {
            toast.error(
              error instanceof ApiError && error.status === 409
                ? ((error.body as { detail?: string } | null)?.detail ?? t('error'))
                : t('error'),
            );
            return;
          }
          setServerIssues(found);
          toast.error(t('offer.issues.server'));
          const firstIssue = found[0];
          if (firstIssue) goTo(firstIssue);
        },
        onSuccess: () => {
          if (action === 'submit') void navigate(customerPath(id));
          else toast.success(t(`offer.done.${action}`));
        },
      },
    );

  const doc = offerDocument(offer, options, customer, schedule, total, kind);
  // «ارسال برای مشتری و مدیر» opens the text on the customer's desk and puts it in the manager's
  // queue at once; «ارسال فقط برای مدیر» stays hidden from the customer until the manager approves.
  const sendButtons = (
    <>
      <Button
        variant="quiet"
        title={t('offer.sendHint')}
        disabled={!valid || needsManager || save.isPending}
        onClick={() => act('send')}
      >
        {t('offer.send')}
      </Button>
      <Button disabled={!valid || save.isPending} onClick={() => act('submit')}>
        {t('offer.submit')}
      </Button>
    </>
  );

  return (
    <PageStack>
      <BackLink to={customerPath(id)}>{named(customer.name)}</BackLink>
      <PageHeader
        title={kind}
        subtitle={t('offer.forCustomer', { name: named(customer.name) })}
        actions={
          kinds ? (
            <Button variant="outline" onClick={() => setChoosing(true)}>
              {t('offer.change')}
            </Button>
          ) : undefined
        }
      />
      {choosing && (
        <ContractChooser
          customer={id}
          name={named(customer.name)}
          onClose={() => setChoosing(false)}
          onPick={onTemplate}
        />
      )}
      <Dialog
        open={big}
        onClose={() => setBig(false)}
        size="wide"
        title={t('offer.previewTitle')}
        subtitle={kind}
        closeLabel={t('close')}
      >
        <ContractSheet doc={doc} framed={false} values={values} />
      </Dialog>
      <PageColumns
        asideLabel={t('offer.preview')}
        main={
          <>
            <nav
              aria-label={t('offer.steps.label')}
              className="rounded-card-sm bg-surface p-3 shadow-panel lg:p-4"
            >
              <StepBar
                label={t('offer.steps.label')}
                steps={steps}
                current={step - 1}
                tone="plum"
                pick={{
                  can: (index) => index !== step - 1,
                  label: (row) => t('offer.steps.go', { step: row.label }),
                  onPick: (index) => onStep(index + 1),
                }}
              />
            </nav>
            {shows(step) && allIssues.some((issue) => issue.step === step) && (
              <IssueList
                issues={allIssues.filter((issue) => issue.step === step)}
                title={t('offer.issues.title')}
                onPick={goTo}
              />
            )}
            {step === 1 && (
              <>
                <SectionCard
                  id="offer-features"
                  variant="panel"
                  size="lg"
                  title={t('offer.features')}
                >
                  {listed ? (
                    <ListedServicesField
                      listed={listed}
                      chosen={chosenServices}
                      price={listed.price === null ? null : money(listed.price)}
                      onChange={(keys) => set('services', keys)}
                    />
                  ) : (
                    <fieldset className="m-0 grid gap-3 border-0 p-0 md:grid-cols-3">
                      <legend className="sr-only">{t('offer.features')}</legend>
                      {options.features.map((item) => (
                        <label
                          key={item.key}
                          className="flex min-h-11 cursor-pointer flex-col gap-2 rounded-2xl p-4 shadow-[inset_0_0_0_1px_var(--line-2)] has-checked:bg-tint has-checked:shadow-[inset_0_0_0_1.5px_var(--primary)] has-focus-visible:outline-2 has-focus-visible:outline-focus"
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-base font-bold">
                              {t(`apply.feature.${item.key}`)}
                            </span>
                            <input
                              type="checkbox"
                              checked={offer.features.includes(item.key)}
                              onChange={(event) =>
                                set(
                                  'features',
                                  event.target.checked
                                    ? [...offer.features, item.key]
                                    : offer.features.filter((key) => key !== item.key),
                                )
                              }
                              className="size-[18px] accent-primary"
                            />
                          </span>
                          <span className="text-[13px] leading-6 text-text-2">
                            {t(`offer.featureHint.${item.key}`)}
                          </span>
                          <span className="text-sm font-semibold">
                            {item.price === 0 ? t('offer.freePrice') : money(item.price)}
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  )}
                </SectionCard>

                <SectionCard
                  id="offer-details"
                  variant="panel"
                  size="lg"
                  title={t('offer.details')}
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <SelectField
                      label={t('offer.degree')}
                      value={String(offer.degree)}
                      onChange={(value) => set('degree', Number(value) as Offer['degree'])}
                      options={options.degrees.map((degree) => ({
                        value: String(degree),
                        label: tc(`degree.${degree}`),
                      }))}
                    />
                    <AmountField
                      id="offer-applies"
                      label={t('offer.applies')}
                      error={issueOf('offer-applies')}
                      value={offer.applies}
                      onChange={(value) =>
                        set('applies', Math.min(options.max_applies, value ?? options.min_applies))
                      }
                    />
                    <DatePicker
                      only="future"
                      label={t('offer.start')}
                      value={offer.start}
                      onChange={(value) => set('start', value)}
                    />
                    <SelectField
                      label={t('offer.months')}
                      value={String(offer.months)}
                      onChange={(value) => set('months', Number(value))}
                      options={options.durations.map((months) => ({
                        value: String(months),
                        label: t('offer.monthsOption', { n: f.number(months) }),
                      }))}
                    />
                    <DigitField
                      mode="decimal"
                      maxDigits={3}
                      label={t('offer.languageScore')}
                      hint={t('offer.languageScoreHint')}
                      placeholder="6.5"
                      value={offer.language_score}
                      onChange={(value) => set('language_score', value)}
                    />
                    <DatePicker
                      only="future"
                      clearable
                      label={t('offer.languageDeadline')}
                      value={offer.language_deadline}
                      onChange={(value) => set('language_deadline', value)}
                    />
                  </div>
                  <div id="offer-countries" className="flex flex-col gap-2.5">
                    <span className="text-sm font-semibold text-text-2">
                      {t('offer.countries')}
                    </span>
                    {issueOf('offer-countries') && (
                      <span role="alert" className="text-sm text-danger">
                        {issueOf('offer-countries')}
                      </span>
                    )}
                    <TagList
                      latin={false}
                      label={t('offer.countries')}
                      tags={offer.countries}
                      removeLabel={(country) => t('offer.removeCountry', { country })}
                      onRemove={(country) =>
                        set(
                          'countries',
                          offer.countries.filter((item) => item !== country),
                        )
                      }
                    />
                    <SelectField
                      inline
                      label={t('offer.addCountry')}
                      value=""
                      onChange={(country) =>
                        country && set('countries', [...offer.countries, country])
                      }
                      options={[
                        { value: '', label: t('customer.logDialog.choose') },
                        ...options.countries
                          .filter((country) => !offer.countries.includes(country))
                          .map((country) => ({ value: country, label: country })),
                      ]}
                    />
                  </div>
                </SectionCard>
              </>
            )}

            {step === 2 && (
              <SectionCard id="offer-price" variant="panel" size="lg" title={t('offer.price')}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label={t('offer.base')} value={money(base)} readOnly />
                  <SelectField
                    label={t('offer.discount')}
                    value={String(offer.discount)}
                    onChange={(value) => set('discount', Number(value))}
                    options={options.discounts.map((percent) => ({
                      value: String(percent),
                      label:
                        percent === 0
                          ? t('offer.noDiscount')
                          : percent > options.approval_above
                            ? t('offer.discountManager', { n: s.percent(percent / 100) })
                            : s.percent(percent / 100),
                    }))}
                  />
                </div>
                {offer.discount > options.approval_above && (
                  <Notice tone="info">
                    {t('offer.managerNeeded', { n: s.percent(options.approval_above / 100) })}
                  </Notice>
                )}
                {outsideRange && (
                  <Notice tone="info">{t('offer.amountManager', { range: rangeText })}</Notice>
                )}
                {free ? (
                  <Notice tone="info">{t('offer.free')}</Notice>
                ) : (
                  <div id="offer-schedule" className="flex flex-col gap-3">
                    <ScheduleEditor
                      schedule={schedule}
                      total={total}
                      currency={options.currency}
                      onChange={setSchedule}
                    />
                  </div>
                )}
              </SectionCard>
            )}

            {step === 3 && (
              <>
                <div className="sticky top-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-card-sm border border-hair bg-surface px-4 py-3 shadow-panel lg:px-5">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-semibold">{t('offer.previewBanner.title')}</span>
                    <span className="text-xs text-text-2">{t('offer.previewBanner.hint')}</span>
                  </div>
                  <Button variant="outline" onClick={() => setBig(true)}>
                    {t('offer.previewBanner.open')}
                  </Button>
                </div>
                <SectionCard
                  id="offer-clauses"
                  variant="panel"
                  size="lg"
                  title={t('offer.textTitle')}
                >
                  {options.variables.some(shown) && (
                    <fieldset className="m-0 flex flex-col gap-3 rounded-2xl border-0 bg-canvas p-4">
                      <legend className="float-start mb-1 p-0 text-sm font-bold">
                        {t('offer.variables.title')}
                      </legend>
                      <p className="m-0 text-[13px] leading-6 text-text-2">
                        {t('offer.variables.hint')}
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {options.variables.map((row, index) =>
                          !shown(row) ? null : (
                            <BlankField
                              key={row.name}
                              id={`offer-var-${String(index)}`}
                              row={row}
                              value={offer.variables[row.name] ?? ''}
                              prefilled={
                                Boolean(options.prefill?.[row.name]) &&
                                options.prefill?.[row.name] === offer.variables[row.name]
                              }
                              error={issueOf(`offer-var-${String(index)}`)}
                              onChange={(value) =>
                                set('variables', { ...offer.variables, [row.name]: value })
                              }
                            />
                          ),
                        )}
                      </div>
                      {askCustomer}
                    </fieldset>
                  )}
                  <ClauseEditor
                    standard={options.clauses}
                    edits={offer.clauses}
                    onChange={(edits) => set('clauses', edits)}
                    values={offer.variables}
                  />
                </SectionCard>
              </>
            )}

            {step === 4 && (
              <>
                <SectionCard
                  id="offer-preview"
                  variant="panel"
                  size="lg"
                  title={t('offer.previewTitle')}
                  subtitle={t('offer.previewHint')}
                  end={
                    <Button variant="outline" onClick={() => setBig(true)}>
                      {t('offer.fullScreen')}
                    </Button>
                  }
                >
                  <div className="max-h-[70dvh] overflow-y-auto rounded-2xl bg-canvas p-3 lg:p-5">
                    <ContractSheet doc={doc} framed={false} values={values} />
                  </div>
                </SectionCard>
                <SectionCard id="offer-note" variant="panel" size="lg" title={t('offer.note')}>
                  <TextAreaField
                    label={t('offer.noteLabel')}
                    rows={3}
                    value={offer.manager_note}
                    onChange={(event) => set('manager_note', event.target.value)}
                  />
                </SectionCard>
                {askCustomer}
                {!valid ? (
                  <IssueList
                    issues={allIssues}
                    title={t('offer.cantSend')}
                    onPick={goTo}
                    withStep
                  />
                ) : (
                  needsManager && (
                    <Notice tone="info">
                      <div className="flex flex-col gap-1">
                        {offer.discount > options.approval_above && (
                          <span>
                            {t('offer.managerNeeded', {
                              n: s.percent(options.approval_above / 100),
                            })}
                          </span>
                        )}
                        {outsideRange && (
                          <span>{t('offer.amountManager', { range: rangeText })}</span>
                        )}
                      </div>
                    </Notice>
                  )
                )}
              </>
            )}

            <StepButtons
              back={step > 1 ? t('offer.steps.back', { step: label(step - 1) }) : null}
              next={step < STEPS.length ? t('offer.steps.next', { step: label(step + 1) }) : null}
              onBack={() => onStep(step - 1)}
              onNext={next}
            >
              {step === STEPS.length && sendButtons}
            </StepButtons>
          </>
        }
        aside={
          <>
            <section
              aria-labelledby="offer-summary"
              className="flex flex-col gap-3 rounded-card-sm bg-hero p-6 text-on-hero shadow-hero lg:rounded-card lg:p-7"
            >
              <span className="text-xs text-on-hero-2">{t('offer.preview')}</span>
              <h2 id="offer-summary" className="m-0 font-display text-xl font-bold">
                {t('offer.contractOf', { features: names || t('due.none') })}
              </h2>
              <span className="text-sm leading-7 text-on-hero-2">
                {t('offer.summary', {
                  degree: tc(`degree.${offer.degree}`),
                  countries: f.list(offer.countries),
                  applies: f.number(offer.applies),
                  months: f.number(offer.months),
                })}
              </span>
              <div className="flex flex-col gap-1 rounded-2xl bg-hero-raised p-4">
                {offer.discount > 0 && (
                  <span className="text-sm text-on-hero-3 line-through">{money(base)}</span>
                )}
                <span className="text-2xl font-bold tabular-nums">{money(total)}</span>
                <span className="text-xs text-on-hero-2">
                  {free
                    ? t('offer.planFree')
                    : schedule.length <= 1
                      ? t('offer.planOnce')
                      : t('offer.planNote', {
                          n: f.number(schedule.length),
                          first: money(schedule[0]?.amount ?? 0),
                        })}
                </span>
              </div>
            </section>

            <SectionCard id="offer-flow" variant="panel" title={t('offer.flow.title')}>
              <ol className="m-0 flex list-none flex-col gap-4 p-0">
                {FLOW.map((step, index) => (
                  <li key={step} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className={`flex size-7 flex-none items-center justify-center rounded-full text-xs font-bold ${index === 0 ? 'bg-primary text-on-primary' : 'bg-neutral-tint text-neutral'}`}
                    >
                      {f.number(index + 1)}
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span className="text-sm font-semibold">{t(`offer.flow.${step}.title`)}</span>
                      <span className="text-xs leading-6 text-text-2">
                        {t(`offer.flow.${step}.text`)}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            </SectionCard>

            <div className="flex flex-col gap-2">
              <Button
                variant="outline"
                disabled={!rowsDone || save.isPending}
                onClick={() => act('save')}
              >
                {t('offer.save')}
              </Button>
              {step === STEPS.length && (
                <span className="text-xs leading-5 text-text-2">{t('offer.sendHint')}</span>
              )}
              {step !== STEPS.length && blockers.length > 0 && (
                <span className="text-xs text-text-2">{blockers[0]}</span>
              )}
            </div>
          </>
        }
      />
    </PageStack>
  );
}

/** Back and next under a step, kept in view at the bottom while scrolling; the last holds send. */
function StepButtons({
  back,
  next,
  onBack,
  onNext,
  children,
}: {
  back: string | null;
  next: string | null;
  onBack: () => void;
  onNext: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="sticky bottom-[calc(var(--panel-bottom,0px)+0.75rem)] z-20">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card-sm border border-hair bg-surface px-4 py-3 shadow-panel lg:px-5">
        {back ? (
          <Button variant="outline" onClick={onBack}>
            {back}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap gap-2">
          {next && <Button onClick={onNext}>{next}</Button>}
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * SVC7: the services of a kind that lists them. Fixed ones are ticked and locked; the seller turns
 * the optional ones on or off. The price is the contract's, whatever is chosen.
 */
function ListedServicesField({
  listed,
  chosen,
  price,
  onChange,
}: {
  listed: ListedServices;
  chosen: string[];
  price: string | null;
  onChange: (keys: string[]) => void;
}) {
  const { t } = useTranslation('sales');
  return (
    <div className="flex flex-col gap-3">
      <fieldset className="m-0 grid gap-3 border-0 p-0 md:grid-cols-3">
        <legend className="sr-only">{t('offer.features')}</legend>
        {listed.services.map((row) => {
          const fixed = row.mode === 'fixed';
          return (
            <label
              key={row.key}
              className={`flex min-h-11 flex-col gap-2 rounded-2xl p-4 shadow-[inset_0_0_0_1px_var(--line-2)] has-checked:bg-tint has-checked:shadow-[inset_0_0_0_1.5px_var(--primary)] has-focus-visible:outline-2 has-focus-visible:outline-focus ${fixed ? '' : 'cursor-pointer'}`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-base font-bold">{row.name}</span>
                <input
                  type="checkbox"
                  checked={fixed || chosen.includes(row.key)}
                  disabled={fixed}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [...chosen, row.key]
                        : chosen.filter((key) => key !== row.key),
                    )
                  }
                  className="size-[18px] accent-primary"
                />
              </span>
              <span className="text-[13px] leading-6 text-text-2">
                {t(fixed ? 'offer.service.fixed' : 'offer.service.optional')}
              </span>
            </label>
          );
        })}
      </fieldset>
      <p className="m-0 text-sm font-semibold">
        {price === null ? t('offer.service.noPrice') : t('offer.service.price', { price })}
      </p>
    </div>
  );
}

/**
 * One blank of the contract as its kind asks (S69): a date picker, digits (a number, or a national
 * code: Persian digits become Latin as typed, its leading zero kept, its check digit hinted), or
 * text. An optional one says so; a value from the customer's record says where it came from.
 */
function BlankField({
  id,
  row,
  value,
  prefilled,
  error,
  onChange,
}: {
  id: string;
  row: ContractVariable;
  value: string;
  prefilled: boolean;
  error: string | undefined;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation('sales');
  const optional = !requiredOf(row);
  const label = row.customer
    ? t('offer.variables.customer', { name: row.name })
    : optional
      ? t('offer.variables.optional', { name: row.name })
      : row.name;
  const fromRecord = prefilled
    ? t('offer.variables.prefilled')
    : row.customer && !value
      ? t('offer.variables.customerHint')
      : undefined;
  if (kindOf(row) === 'date')
    return (
      <div id={id}>
        <DatePicker
          label={label}
          clearable
          value={value}
          error={error}
          hint={fromRecord}
          onChange={onChange}
        />
      </div>
    );
  if (isNationalIdName(row.name)) {
    const checked = value.length === 10 && normalizeNationalCode(value) === null;
    return (
      <DigitField
        id={id}
        label={label}
        maxDigits={10}
        placeholder="0012345678"
        value={value}
        error={error}
        hint={checked ? t('offer.variables.nationalIdCheck') : fromRecord}
        onChange={onChange}
      />
    );
  }
  if (kindOf(row) === 'number')
    return (
      <DigitField
        id={id}
        mode="decimal"
        label={label}
        value={value}
        error={error}
        hint={fromRecord}
        onChange={onChange}
      />
    );
  return (
    <TextField
      id={id}
      label={label}
      value={value}
      error={error}
      hint={fromRecord}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** What is left to fix, each a button that opens its step and focuses its field. */
function IssueList({
  issues,
  title,
  onPick,
  withStep = false,
}: {
  issues: Issue[];
  title: string;
  onPick: (issue: Issue) => void;
  withStep?: boolean;
}) {
  const { t } = useTranslation('sales');
  return (
    <Notice tone="warn">
      <div className="flex flex-col gap-1.5">
        <span className="font-semibold">{title}</span>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {issues.map((issue) => (
            <li key={`${issue.field}-${issue.text}`}>
              <button
                type="button"
                onClick={() => onPick(issue)}
                className="text-start underline decoration-dotted underline-offset-4 hover:decoration-solid"
              >
                {withStep
                  ? t('offer.issues.onStep', {
                      step: t(`offer.steps.${STEPS[issue.step - 1] ?? 's4'}`),
                      text: issue.text,
                    })
                  : issue.text}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Notice>
  );
}
