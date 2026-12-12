import { useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { ChoiceGroup, TextAreaField } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { FileDrop, FileTile } from '@/components/ui/Files';
import { Icon } from '@/components/ui/Icon';
import { Notice } from '@/components/ui/Notice';
import { OtpInput } from '@/components/ui/OtpInput';
import { StepBar } from '@/components/ui/Progress';
import { SectionCard } from '@/components/ui/SectionCard';
import type { Agreement, OfferSigning, OfferSigningMethod } from '@/lib/agreement/api';
import { ApiError } from '@/lib/api/client';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { checkFile, extensionOf, type FileProblem } from '@/lib/files';
import { toLatinDigits } from '@/lib/text';
import { useFormat } from '@/lib/i18n/useFormat';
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

const RULE = { types: SCAN_TYPES, maxBytes: MAX_SCAN_BYTES };
const CODE_LENGTH = 6;

/**
 * The contract on the money tab, from the offer to the active case (canvas «قرارداد و اقساط»): the
 * luxe card says where it stands and what activates it (signed, and the first payment paid), with
 * the five steps under it. While it waits for a signature, the card under it is where the seller
 * picks how the customer signs: the texted code, at the office (the signed scan uploaded here) or
 * by post. Nothing shows before an offer is sent.
 */
export function ContractJourney({ customer }: { customer: number }) {
  const { data: agreement } = useSuspenseQuery(agreementQuery(customer));
  const { data: handoff } = useSuspenseQuery(handoffQuery(customer));
  const journey = journeyOf(agreement, handoff.contract);
  if (!journey) return null;
  return (
    <>
      <JourneyHero journey={journey} contract={handoff.contract} signing={agreement?.signing} />
      {journey.step === 'sign' && handoff.contract && (
        <SigningCard customer={customer} agreement={agreement} contract={handoff.contract} />
      )}
    </>
  );
}

function JourneyHero({
  journey,
  contract,
  signing,
}: {
  journey: Journey;
  contract: HandoffContract | null;
  signing: OfferSigning | undefined;
}) {
  const { t } = useTranslation('sales');
  const s = useSalesFormat();
  const key = journey.returned ? 'returned' : journey.supervisor ? 'supervisor' : journey.step;
  const active = journey.step === 'active';
  const prepayment = contract?.prepayment;
  const method = signing?.method;

  return (
    <section
      aria-labelledby="journey-title"
      className="flex flex-col gap-7 rounded-[24px] px-5 py-6 text-on-hero shadow-luxe bg-luxe lg:rounded-[36px] lg:p-9"
    >
      <div className="grid gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3.5">
          <span className="inline-flex h-7 items-center self-start rounded-full px-3.5 text-[13px] font-bold bg-luxe-gold">
            {t(`journey.badge.${key}`)}
          </span>
          <h2
            id="journey-title"
            className="m-0 font-display text-[24px] leading-snug font-bold lg:text-[32px]"
          >
            {t(`journey.headline.${key}`)}
          </h2>
          <p className="m-0 max-w-[620px] text-[15px] leading-7 text-on-luxe-2">
            {t(`journey.text.${key}`)}
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:border-s lg:border-[var(--luxe-line)] lg:ps-10">
          <h3 className="m-0 text-sm font-semibold text-on-luxe-2">{t('journey.activates')}</h3>
          <ul
            aria-label={t('journey.activates')}
            className="m-0 flex list-none flex-col gap-2.5 p-0"
          >
            <CheckRow
              done={journey.signed}
              label={t(journey.signed ? 'journey.check.signed' : 'journey.check.unsigned')}
              hint={method ? t(`journey.method.${method}`) : undefined}
            />
            <CheckRow
              done={journey.prepayment === 'paid'}
              waiting={journey.prepayment === 'review'}
              label={t(`journey.check.prepayment.${journey.prepayment}`)}
              hint={
                prepayment ? s.exact(prepayment.amount, prepayment.currency ?? 'IRT') : undefined
              }
            />
          </ul>
        </div>
      </div>

      <StepBar
        label={t('journey.steps')}
        tone="luxe"
        steps={JOURNEY_STEPS.map((step) => ({ key: step, label: t(`journey.step.${step}`) }))}
        current={JOURNEY_STEPS.indexOf(journey.step)}
        finished={active}
        className="pt-5 shadow-[inset_0_1px_0_var(--luxe-line)]"
      />
    </section>
  );
}

function CheckRow({
  done,
  waiting = false,
  label,
  hint,
}: {
  done: boolean;
  waiting?: boolean;
  label: string;
  hint?: string | undefined;
}) {
  return (
    <li className="flex items-center gap-3 rounded-2xl px-3.5 py-3 shadow-[inset_0_0_0_1px_var(--luxe-line)]">
      <span
        aria-hidden="true"
        className={`flex size-8 flex-none items-center justify-center rounded-full ${
          done
            ? 'bg-luxe-gold'
            : waiting
              ? 'text-luxe-gold-light shadow-[inset_0_0_0_1.5px_currentColor]'
              : 'shadow-[inset_0_0_0_1.5px_var(--luxe-line)]'
        }`}
      >
        {done ? <Icon name="check" size={16} /> : waiting ? <Icon name="clock" size={16} /> : null}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-[15px] font-semibold">{label}</span>
        {hint && <span className="text-[13px] text-on-luxe-2 tabular-nums">{hint}</span>}
      </span>
    </li>
  );
}

/**
 * How the customer signs, picked by the seller for them (lang `SigningView`): the customer sees it in
 * their panel and may change it. A kind signed online (their «موافقم») offers no choice, and an
 * older server sends none: then only the signed scan is uploaded here.
 */
function SigningCard({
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
  const choose = useChooseSigning(customer);
  const saved = signing?.method ?? null;
  const [picked, setPicked] = useState<OfferSigningMethod | null>(saved);
  const [address, setAddress] = useState(signing?.address ?? '');
  const [error, setError] = useState<string | null>(null);
  const [signOpen, setSignOpen] = useState(false);
  // The server's choice changed (saved here, or by the customer): show it.
  const [shown, setShown] = useState(saved);
  if (shown !== saved) {
    setShown(saved);
    setPicked(saved);
  }

  const online = signing !== undefined && signing.options.length === 0;
  const changed =
    picked !== null &&
    (picked !== saved || (picked === 'post' && address.trim() !== (signing?.address ?? '')));

  const save = (event: SubmitEvent) => {
    event.preventDefault();
    if (!picked) return;
    if (picked === 'post' && !address.trim()) {
      setError(t('journey.sign.addressNeeded'));
      return;
    }
    choose.mutate(
      { method: picked, address: picked === 'post' ? address.trim() : '' },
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
  };

  return (
    <SectionCard
      id="contract-signing"
      variant="panel"
      size="lg"
      title={t('journey.sign.title')}
      subtitle={t(online ? 'journey.sign.online' : 'journey.sign.subtitle')}
      end={
        <Link
          to={`${customerPath(customer)}/contract`}
          className={buttonClass('outline', 'text-sm')}
        >
          {t('handoff.print')}
        </Link>
      }
    >
      {signing && !online && (
        <form noValidate onSubmit={save} className="flex flex-col gap-4">
          <ChoiceGroup<OfferSigningMethod>
            legend={t('journey.sign.legend')}
            look="cards"
            value={picked}
            onChange={(value) => {
              setPicked(value);
              setError(null);
            }}
            options={signing.options.map((option) => ({
              value: option,
              label: t(`journey.method.${option}`),
              hint: t(`journey.sign.hint.${option}`, { phone: signing.phone ?? '' }),
            }))}
          />
          {picked === 'post' && (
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
          )}
          {error && <Notice tone="error">{error}</Notice>}
          {changed && (
            <Button type="submit" className="self-start" disabled={choose.isPending}>
              {t('journey.sign.save')}
            </Button>
          )}
        </form>
      )}

      {saved === 'otp' && picked === 'otp' && signing && (
        <div className="flex flex-col gap-3 rounded-2xl bg-row-highlight px-4 py-4">
          <span className="text-[15px] leading-7">
            {t(ON_SERVER.salesSignCode ? 'journey.sign.otpHere' : 'journey.sign.otpPanel', {
              phone: signing.phone ?? '',
            })}
          </span>
          {ON_SERVER.salesSignCode && (
            <Button className="self-start" onClick={() => setSignOpen(true)}>
              <Icon name="pen" size={16} />
              {t('journey.sign.start')}
            </Button>
          )}
        </div>
      )}

      {(!signing || online || saved === 'office' || saved === 'post') && (
        <ScanUpload customer={customer} contract={contract} post={saved === 'post'} />
      )}

      {ON_SERVER.salesSignCode && signing && (
        <Dialog
          open={signOpen}
          onClose={() => setSignOpen(false)}
          title={t('journey.sign.dialogTitle')}
          subtitle={t('journey.sign.dialogHint')}
          closeLabel={t('cancel')}
          size="center"
          guard
        >
          <SellerSignForm customer={customer} signing={signing} onDone={() => setSignOpen(false)} />
        </Dialog>
      )}
    </SectionCard>
  );
}

/** The signed paper's scan (`contract/scan/`): at the office, or back by post. */
function ScanUpload({
  customer,
  contract,
  post,
}: {
  customer: number;
  contract: HandoffContract;
  post: boolean;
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
      <h3 className="m-0 text-sm font-semibold text-text-2">{t('handoff.scan.title')}</h3>
      <span className="text-sm leading-7 text-text-2">
        {post
          ? t('journey.sign.postScan')
          : t('handoff.scan.hint', { size: f.fileSize(MAX_SCAN_BYTES) })}
      </span>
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
        hint={t('handoff.scan.dropHint')}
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
 * Signing with the customer beside the seller (`ON_SERVER.salesSignCode`): the code goes to the
 * customer's phone, they read it out, the seller types it in. The same code the customer would type
 * in their panel.
 */
function SellerSignForm({
  customer,
  signing,
  onDone,
}: {
  customer: number;
  signing: OfferSigning;
  onDone: () => void;
}) {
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
      onSuccess: () => {
        toast.success(t('journey.sign.signed'));
        onDone();
      },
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
