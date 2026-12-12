import { useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { ChoiceGroup, TextAreaField } from '@/components/ui/Choices';
import { FileDrop, FileTile } from '@/components/ui/Files';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { OtpInput } from '@/components/ui/OtpInput';
import { StepBar } from '@/components/ui/Progress';
import type { Agreement, OfferSigning, OfferSigningMethod } from '@/lib/agreement/api';
import { ApiError } from '@/lib/api/client';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { checkFile, extensionOf, type FileProblem } from '@/lib/files';
import { toLatinDigits } from '@/lib/text';
import { useFormat } from '@/lib/i18n/useFormat';
import { useSearchParams } from '@/lib/router/searchParams';
import { toast } from '@/lib/toast';
import { safeHref } from '@/lib/url';
import {
  MAX_SCAN_BYTES,
  SCAN_TYPES,
  agreementQuery,
  handoffQuery,
  useChooseSigning,
  useSellerSign,
  useSellerSignCode,
  type HandoffContract,
} from '../api';
import { useUploadScan } from '../api/contractMutations';
import { useSalesFormat } from '../format';
import { JOURNEY_STEPS, journeyOf, type Journey } from '../journey';
import { customerPath } from '../paths';
import { RichChoices } from './RichChoices';

const RULE = { types: SCAN_TYPES, maxBytes: MAX_SCAN_BYTES };
const CODE_LENGTH = 6;

/**
 * The contract on the money tab, from the offer to the active case (canvas «قرارداد و اقساط»): one
 * card, its dark head naming the contract, its state, its amount and the five steps, its body what
 * the current step asks of the seller. While it waits for a signature the seller picks how the
 * customer signs: the texted code (the customer's own, or typed here beside them) or on paper (the
 * signed scan uploaded here, at the office or back by post). Once signed, it shows what activates
 * it: the signature and the first payment. Nothing shows before an offer is sent.
 */
export function ContractJourney({ customer }: { customer: number }) {
  const { data: agreement } = useSuspenseQuery(agreementQuery(customer));
  const { data: handoff } = useSuspenseQuery(handoffQuery(customer));
  const journey = journeyOf(agreement, handoff.contract);
  if (!journey) return null;
  const key = stateKey(journey);
  const contract = handoff.contract;

  return (
    <section
      aria-labelledby="journey-title"
      className="overflow-hidden rounded-card-sm bg-surface shadow-panel lg:rounded-card"
    >
      <JourneyHead journey={journey} agreement={agreement} contract={contract} />
      <div className="flex flex-col gap-5 px-5 py-6 lg:px-8 lg:py-7">
        {journey.step === 'sign' && contract ? (
          <SigningPanel customer={customer} agreement={agreement} contract={contract} />
        ) : journey.step === 'pay' || journey.step === 'active' ? (
          <SignedPanel journey={journey} signing={agreement?.signing} contract={contract} />
        ) : (
          <StepText k={key} />
        )}
      </div>
    </section>
  );
}

type StateKey = 'agree' | 'manager' | 'returned' | 'sign' | 'pay' | 'active' | 'supervisor';
const stateKey = (journey: Journey): StateKey =>
  journey.returned ? 'returned' : journey.supervisor ? 'supervisor' : journey.step;

function StepText({ k, children }: { k: StateKey; children?: ReactNode }) {
  const { t } = useTranslation('sales');
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex max-w-[680px] min-w-0 flex-[1_1_320px] flex-col gap-1.5">
        <h3 className="m-0 text-[19px] font-extrabold">{t(`journey.headline.${k}`)}</h3>
        <p className="m-0 text-[15px] leading-8 text-text-2">{t(`journey.text.${k}`)}</p>
      </div>
      {children}
    </div>
  );
}

/** The contract's name and terms, its state, its amount, and the five steps. */
function JourneyHead({
  journey,
  agreement,
  contract,
}: {
  journey: Journey;
  agreement: Agreement | null;
  contract: HandoffContract | null;
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const key = stateKey(journey);
  const line = (name: string) =>
    agreement?.lines.find((row) => row.key === name)?.value.trim() || '';
  const title = [line('services'), line('countries')].filter(Boolean).join(' · ');
  const applies = Number(toLatinDigits(line('applies')));
  const terms = [
    line('degree'),
    applies > 0 ? t('journey.applies', { n: f.number(applies) }) : '',
    line('period'),
  ].filter(Boolean);
  const meta = contract
    ? agreement
      ? t('journey.number', { n: f.number(contract.id), v: f.number(agreement.version) })
      : t('journey.numberOnly', { n: f.number(contract.id) })
    : agreement
      ? t('journey.version', { v: f.number(agreement.version) })
      : '';
  const dot =
    key === 'returned'
      ? 'bg-hero-danger'
      : key === 'active' || key === 'supervisor'
        ? 'bg-hero-good'
        : 'bg-luxe-gold-light';

  return (
    <div className="flex flex-col gap-6 px-5 pt-6 pb-5 text-on-hero bg-luxe lg:px-8 lg:pt-7">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-1.5">
          {meta && <span className="text-[13px] text-on-luxe-2">{meta}</span>}
          <h2
            id="journey-title"
            className="m-0 font-display text-[22px] leading-snug font-bold lg:text-[26px]"
          >
            {title || t('journey.title')}
          </h2>
          {terms.length > 0 && <span className="text-sm text-on-luxe-2">{terms.join(' · ')}</span>}
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span className="inline-flex h-7 items-center gap-2 rounded-full bg-white/10 px-3 text-[13px] font-bold">
            <span aria-hidden="true" className={`size-[7px] rounded-full ${dot}`} />
            {t(`journey.badge.${key}`)}
          </span>
          {agreement && agreement.amount > 0 && (
            <>
              <span className="text-[13px] text-on-luxe-2">{t('journey.amount')}</span>
              <span className="font-display text-[22px] font-bold tabular-nums lg:text-2xl">
                {s.exact(agreement.amount, agreement.currency ?? 'IRT')}
              </span>
            </>
          )}
        </div>
      </div>
      <StepBar
        label={t('journey.steps')}
        tone="luxe"
        steps={JOURNEY_STEPS.map((step) => ({ key: step, label: t(`journey.step.${step}`) }))}
        current={JOURNEY_STEPS.indexOf(journey.step)}
        finished={journey.step === 'active'}
      />
    </div>
  );
}

type Mode = 'otp' | 'paper';
const modeOf = (method: OfferSigningMethod | null | undefined): Mode | null =>
  method === 'otp' ? 'otp' : method === 'office' || method === 'post' ? 'paper' : null;

/**
 * How the customer signs, picked by the seller for them (lang `SigningView`): the customer sees it
 * in their panel and may change it. Picking a way saves it at once; by post waits for the address.
 * A kind signed online (their «موافقم») offers no choice, and an older server sends none: then only
 * the signed scan is uploaded here.
 */
function SigningPanel({
  customer,
  agreement,
  contract,
}: {
  customer: number;
  agreement: Agreement | null;
  contract: HandoffContract;
}) {
  const { t } = useTranslation('sales');
  const signing = agreement?.signing;
  const options = signing?.options ?? [];
  const choose = useChooseSigning(customer);
  const saved = signing?.method ?? null;
  const [mode, setMode] = useState<Mode | null>(modeOf(saved));
  const [place, setPlace] = useState<'office' | 'post'>(saved === 'post' ? 'post' : 'office');
  const [address, setAddress] = useState(signing?.address ?? '');
  const [error, setError] = useState<string | null>(null);
  // The server's choice changed (saved here, or by the customer): show it.
  const [shown, setShown] = useState(saved);
  if (shown !== saved) {
    setShown(saved);
    setMode(modeOf(saved));
    if (saved === 'office' || saved === 'post') setPlace(saved);
  }

  const paperPlaces = options.filter(
    (option): option is 'office' | 'post' => option === 'office' || option === 'post',
  );
  const canOtp = options.includes('otp');
  const canPaper = paperPlaces.length > 0;

  const save = (method: OfferSigningMethod, where = '') =>
    choose.mutate(
      { method, address: where },
      {
        onSuccess: () => toast.success(t('journey.sign.saved')),
        onError: (failure) => {
          const found = fieldErrors(failure);
          if (found.address) setError(found.address);
          else if (failure instanceof ApiError && failure.status === 409)
            toast.error(t('journey.sign.closed'));
          else toast.error(t('error'));
        },
      },
    );

  const pick = (next: Mode) => {
    setMode(next);
    setError(null);
    if (next === 'otp' && saved !== 'otp') save('otp');
    if (next === 'paper' && modeOf(saved) !== 'paper') {
      const first = paperPlaces.includes(place) ? place : paperPlaces[0];
      if (!first) return;
      setPlace(first);
      // By post needs its address first.
      if (first === 'office') save('office');
    }
  };

  const pickPlace = (next: 'office' | 'post') => {
    setPlace(next);
    setError(null);
    if (next === 'office' && saved !== 'office') save('office');
  };

  const savePost = (event: SubmitEvent) => {
    event.preventDefault();
    if (!address.trim()) {
      setError(t('journey.sign.addressNeeded'));
      return;
    }
    save('post', address.trim());
  };

  const online = signing !== undefined && options.length === 0;
  const print = (
    <Link to={`${customerPath(customer)}/contract`} className={buttonClass('outline', 'text-sm')}>
      {t('handoff.print')}
    </Link>
  );

  // Nothing to choose: the scan of the signed paper, or (signed online) nothing to do here.
  if (!signing || online || (!canOtp && !canPaper))
    return (
      <>
        <StepText k="sign">{print}</StepText>
        {online ? (
          <Notice tone="info">{t('journey.sign.online')}</Notice>
        ) : (
          <ScanUpload customer={customer} contract={contract} post={false} />
        )}
      </>
    );

  return (
    <>
      <StepText k="sign" />
      <RichChoices<Mode>
        legend={t('journey.sign.legend')}
        hideLegend
        size="lg"
        columns="sm:grid-cols-2"
        value={mode}
        onChange={pick}
        options={[
          ...(canOtp
            ? [
                {
                  value: 'otp' as const,
                  icon: 'phone' as const,
                  label: t('journey.method.otp'),
                  hint: t('journey.sign.hint.otp'),
                  badge: t('journey.sign.suggested'),
                },
              ]
            : []),
          ...(canPaper
            ? [
                {
                  value: 'paper' as const,
                  icon: 'document' as const,
                  label: t('journey.method.paper'),
                  hint: t('journey.sign.hint.paper'),
                },
              ]
            : []),
        ]}
      />

      {mode === 'otp' && (
        <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
          <div className="flex flex-col gap-2">
            <h3 className="m-0 text-[17px] font-extrabold">{t('journey.method.otp')}</h3>
            <p className="m-0 text-[15px] leading-8 text-text-2">
              {t(ON_SERVER.salesSignCode ? 'journey.sign.otpHere' : 'journey.sign.otpPanel', {
                phone: signing.phone ?? '',
              })}
            </p>
            {canPaper && (
              <Button variant="quiet" className="self-start" onClick={() => pick('paper')}>
                {t('journey.sign.toPaper')}
              </Button>
            )}
          </div>
          {ON_SERVER.salesSignCode && (
            <div className="flex flex-col gap-3 rounded-[22px] bg-canvas p-5">
              <SellerSignForm customer={customer} signing={signing} />
            </div>
          )}
        </div>
      )}

      {mode === 'paper' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1.5">
              <h3 className="m-0 text-[17px] font-extrabold">{t('journey.sign.paperTitle')}</h3>
              <p className="m-0 text-[15px] leading-8 text-text-2">
                {t(place === 'post' ? 'journey.sign.postScan' : 'journey.sign.paperText')}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {print}
              {canOtp && (
                <Button variant="quiet" onClick={() => pick('otp')}>
                  {t('journey.sign.toOtp')}
                </Button>
              )}
            </div>
          </div>
          {paperPlaces.length > 1 && (
            <ChoiceGroup<'office' | 'post'>
              legend={t('journey.sign.place')}
              look="segmented"
              value={place}
              onChange={pickPlace}
              options={paperPlaces.map((value) => ({
                value,
                label: t(`journey.method.${value}`),
              }))}
            />
          )}
          {place === 'post' && (
            <form noValidate onSubmit={savePost} className="flex flex-col gap-3">
              <TextAreaField
                label={t('journey.sign.address')}
                rows={2}
                value={address}
                aria-invalid={error ? true : undefined}
                onChange={(event) => {
                  setAddress(event.target.value);
                  setError(null);
                }}
              />
              {(saved !== 'post' || address.trim() !== signing.address) && (
                <Button type="submit" className="self-start" disabled={choose.isPending}>
                  {t('journey.sign.save')}
                </Button>
              )}
            </form>
          )}
          {error && <Notice tone="error">{error}</Notice>}
          <ScanUpload customer={customer} contract={contract} post={place === 'post'} bare />
        </div>
      )}
    </>
  );
}

/** Signed, or active: what activates the contract, each done or not, and the signed scans. */
function SignedPanel({
  journey,
  signing,
  contract,
}: {
  journey: Journey;
  signing: OfferSigning | undefined;
  contract: HandoffContract | null;
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const s = useSalesFormat();
  const [, setParams] = useSearchParams();
  const key = stateKey(journey);
  const active = journey.step === 'active';
  const prepayment = contract?.prepayment ?? null;
  const amount = prepayment ? s.exact(prepayment.amount, prepayment.currency ?? 'IRT') : '';
  const scanned = (contract?.scans.length ?? 0) > 0;
  const signedNote = signing?.signed_at
    ? t('journey.signedBy.otp', { date: f.dateTime(signing.signed_at) })
    : scanned
      ? t('journey.signedBy.scan')
      : t('journey.signedBy.any');

  return (
    <>
      <div className="flex flex-wrap items-center gap-4">
        <span
          aria-hidden="true"
          className={`flex size-12 flex-none items-center justify-center rounded-2xl ${
            active ? 'bg-good-tint text-good' : 'bg-info-tint text-info'
          }`}
        >
          <Icon name="check" size={24} />
        </span>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-1">
          <h3 className="m-0 text-[19px] font-extrabold">{t(`journey.headline.${key}`)}</h3>
          <p className="m-0 text-[15px] leading-7 text-text-2">{t(`journey.text.${key}`)}</p>
        </div>
        {!active && journey.prepayment === 'unpaid' && prepayment && (
          <Button
            onClick={() =>
              setParams(
                (current) => {
                  current.set('pay', 'prepayment');
                  return current;
                },
                { replace: true },
              )
            }
          >
            {t('journey.prepay')}
          </Button>
        )}
      </div>
      <ul
        aria-label={t('journey.activates')}
        className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2"
      >
        <Requirement done label={t('journey.check.signed')} note={signedNote} />
        <Requirement
          done={journey.prepayment === 'paid'}
          label={t('journey.check.prepaymentTitle')}
          note={[t(`journey.check.prepayment.${journey.prepayment}`), amount]
            .filter(Boolean)
            .join(' · ')}
        />
      </ul>
      {contract?.scans.map((scan, index) => (
        <FileTile
          key={scan.id}
          ext={extensionOf(scan.url)}
          name={t('handoff.scan.name', { n: f.number(index + 1) })}
          href={safeHref(scan.url) ?? '#'}
          meta={f.timeAgo(scan.uploaded_at)}
        />
      ))}
    </>
  );
}

function Requirement({ done, label, note }: { done: boolean; label: string; note: string }) {
  return (
    <li
      className={`flex items-center gap-3 rounded-[18px] p-4 ${done ? 'bg-good-tint' : 'bg-warn-tint'}`}
    >
      <span aria-hidden="true" className={done ? 'text-good' : 'text-warn'}>
        <Icon name={done ? 'check' : 'clock'} size={20} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[15px] font-bold">{label}</span>
        <span className="text-[13px] text-text-2">{note}</span>
      </span>
    </li>
  );
}

/** The signed paper's scan (`contract/scan/`): at the office, or back by post. */
function ScanUpload({
  customer,
  contract,
  post,
  bare = false,
}: {
  customer: number;
  contract: HandoffContract;
  post: boolean;
  /** Under the paper's own heading: only the files and the drop. */
  bare?: boolean;
}) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const upload = useUploadScan(customer);
  const [problem, setProblem] = useState<{ problem: FileProblem; size: number } | null>(null);
  const inputId = 'journey-scan';
  const errorId = `${inputId}-error`;

  const send = (file: File) =>
    upload.mutate({
      file,
      messages: { failed: t('handoff.scan.error'), retry: () => send(file) },
    });
  const choose = (picked: File | undefined) => {
    if (!picked) return;
    const found = checkFile(picked, RULE);
    setProblem(found ? { problem: found, size: picked.size } : null);
    if (!found) send(picked);
  };

  return (
    <div className="flex flex-col gap-2.5">
      {!bare && (
        <>
          <h3 className="m-0 text-sm font-semibold text-text-2">{t('handoff.scan.title')}</h3>
          <span className="text-sm leading-7 text-text-2">
            {post
              ? t('journey.sign.postScan')
              : t('handoff.scan.hint', { size: f.fileSize(MAX_SCAN_BYTES) })}
          </span>
        </>
      )}
      {contract.scans.map((scan, index) => (
        <FileTile
          key={scan.id}
          ext={extensionOf(scan.url)}
          name={t('handoff.scan.name', { n: f.number(index + 1) })}
          href={safeHref(scan.url) ?? '#'}
          meta={f.timeAgo(scan.uploaded_at)}
        />
      ))}
      <FileDrop
        id={inputId}
        accept={SCAN_TYPES}
        disabled={upload.isPending}
        errorId={problem ? errorId : null}
        chooseLabel={contract.scans.length ? t('handoff.scan.more') : t('handoff.scan.choose')}
        inputLabel={t('handoff.scan.title')}
        hint={
          bare
            ? t('journey.sign.dropHint', { size: f.fileSize(MAX_SCAN_BYTES) })
            : t('handoff.scan.dropHint')
        }
        touchHint={t('handoff.scan.dropHintTouch')}
        onFile={choose}
      />
      {problem && (
        <p id={errorId} className="m-0 text-sm leading-6 text-danger">
          {problem.problem === 'tooBig'
            ? t('handoff.scan.tooBig', {
                size: f.fileSize(problem.size),
                max: f.fileSize(MAX_SCAN_BYTES),
              })
            : t('handoff.scan.badType')}
        </p>
      )}
    </div>
  );
}

/**
 * Signing with the customer beside the seller (`ON_SERVER.salesSignCode`), in the signing card: the
 * code goes to the customer's phone, they read it out, the seller types it in. The same code the
 * customer would type in their panel.
 */
function SellerSignForm({ customer, signing }: { customer: number; signing: OfferSigning }) {
  const { t } = useTranslation('sales');
  const f = useFormat();
  const send = useSellerSignCode(customer);
  const sign = useSellerSign(customer);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [testCode, setTestCode] = useState<string>();
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((left) => left - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  const ask = () =>
    send.mutate(undefined, {
      onSuccess: (answer) => {
        setSentTo(answer.phone);
        setTestCode(answer.test_otp);
        setWait(answer.resend);
        setCode('');
      },
      onError: (failure) => {
        if (failure instanceof ApiError && failure.status === 429) {
          setWait(failure.retryAfter ?? 60);
          toast.error(t('journey.sign.tooSoon'));
        } else toast.error(t('error'));
      },
    });

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (code.length !== CODE_LENGTH) {
      setError(t('journey.sign.codeIncomplete'));
      return;
    }
    sign.mutate(code, {
      onSuccess: () => toast.success(t('journey.sign.signed')),
      onError: (failure) => {
        const found = fieldErrors(failure);
        if (found.code) setError(found.code);
        else if (failure instanceof ApiError && failure.status === 409)
          setError(t('journey.sign.askAgain'));
        else toast.error(t('error'));
      },
    });
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      {sentTo === null ? (
        <Button onClick={ask} disabled={send.isPending}>
          {t('journey.sign.send', { phone: signing.phone ?? '' })}
        </Button>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <label htmlFor="journey-sign-code" className="text-label font-semibold">
              {t('journey.sign.code', { phone: sentTo })}
            </label>
            <OtpInput
              id="journey-sign-code"
              length={CODE_LENGTH}
              value={code}
              invalid={Boolean(error)}
              aria-describedby={error ? 'journey-sign-error' : undefined}
              onChange={(raw) => {
                setCode(toLatinDigits(raw).replace(/\D/g, '').slice(0, CODE_LENGTH));
                setError(null);
              }}
            />
            {error && (
              <span id="journey-sign-error" className="text-caption text-danger">
                {error}
              </span>
            )}
            {testCode && (
              <span className="text-caption text-text-2">
                {t('journey.sign.testCode', { code: testCode })}
              </span>
            )}
          </div>
          <Button type="submit" disabled={sign.isPending}>
            {t('journey.sign.submit')}
          </Button>
          <Button variant="quiet" onClick={ask} disabled={send.isPending || wait > 0}>
            {wait > 0
              ? t('journey.sign.resendIn', { n: f.number(wait) })
              : t('journey.sign.resend')}
          </Button>
        </>
      )}
    </form>
  );
}
