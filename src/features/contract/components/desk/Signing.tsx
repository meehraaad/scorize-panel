import { useEffect, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { GuestHeading } from '@/components/applicant/guest/GuestHeading';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { OtpInput } from '@/components/ui/OtpInput';
import { TextAreaField, TextField } from '@/components/ui/TextField';
import type { OfferSigning, OfferSigningMethod } from '@/lib/agreement/api';
import { ApiError } from '@/lib/api/client';
import { fieldErrors } from '@/lib/api/fieldErrors';
import { useFormat } from '@/lib/i18n/useFormat';
import { toLatinDigits } from '@/lib/text';
import { toast } from '@/lib/toast';
import { useChooseSigning, useSendSignCode, useSignOffer } from '../../mutations';

/** Django's signing code (`common.functions.otp_code_generator`). */
const CODE_LENGTH = 6;

/**
 * «امضای قرارداد» on the offer: the customer chooses to sign on paper (in the office, or by post to
 * an address they give) or here with a code texted to their phone, after which the contract is
 * emailed to them. A code is asked for once the offer is final and they agreed; once signed, the
 * section says when and where the copy went. Not shown for a kind signed by agreeing alone.
 */
export function SigningSection({
  signing,
  address,
  number,
}: {
  signing: OfferSigning;
  /** The customer's address from their details, to start the postal address from. */
  address: string;
  number: string;
}) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const choose = useChooseSigning();
  const [picked, setPicked] = useState<OfferSigningMethod | null>(signing.method);
  const [mail, setMail] = useState(signing.address || address);
  const [mailError, setMailError] = useState<string>();
  const [signingOpen, setSigningOpen] = useState(false);
  const signed = signing.signed_at !== null;

  const save = (method: OfferSigningMethod, to?: string) =>
    choose.mutate(
      { method, ...(to === undefined ? {} : { address: to }) },
      {
        onSuccess: () => toast.success(t(`offer.sign.saved.${method}`)),
        onError: (error) => {
          const found = fieldErrors(error);
          if (found.address) setMailError(found.address);
          else toast.error(t('offer.error'));
          setPicked(signing.method);
        },
      },
    );

  const pick = (method: OfferSigningMethod) => {
    setPicked(method);
    setMailError(undefined);
    // By post, the address is saved with it.
    if (method !== 'post') save(method);
  };

  const sendTo = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!mail.trim()) {
      setMailError(t('offer.sign.addressNeeded'));
      return;
    }
    save('post', mail.trim());
  };

  return (
    <section aria-labelledby="offer-signing" className="flex flex-col gap-3.5 px-1.5">
      <GuestHeading id="offer-signing" number={number}>
        {t('offer.sign.title')}
      </GuestHeading>
      {signed ? (
        <div className="flex items-start gap-3 rounded-[20px] bg-good-tint p-4 text-small leading-7">
          <Icon name="fileCheck" size={20} className="mt-0.5 flex-none text-good" />
          <span className="flex flex-col gap-0.5">
            <span className="font-bold">
              {t('offer.sign.signed', { when: f.date(signing.signed_at ?? '') })}
            </span>
            <span className="text-text-2">{t('offer.sign.emailed', { email: signing.email })}</span>
            <span className="text-text-2">{t('offer.plan.activates')}</span>
          </span>
        </div>
      ) : (
        <>
          <p className="m-0 text-small leading-8 text-text-2">{t('offer.sign.text')}</p>
          <ChoiceGroup
            legend={t('offer.sign.title')}
            hideLegend
            look="cards"
            value={picked}
            onChange={pick}
            options={signing.options.map((method) => ({
              value: method,
              label: t(`offer.sign.method.${method}`),
              hint:
                method === 'otp'
                  ? t('offer.sign.hint.otp', { phone: signing.phone ?? '' })
                  : t(`offer.sign.hint.${method}`),
              disabled: choose.isPending,
            }))}
          />
          {picked === 'post' && (
            <form className="flex flex-col gap-3" onSubmit={sendTo} noValidate>
              <TextAreaField
                label={t('offer.sign.address')}
                rows={2}
                maxLength={1000}
                value={mail}
                error={mailError}
                onChange={(event) => setMail(event.target.value)}
              />
              <Button
                type="submit"
                variant="outline"
                className="self-start"
                disabled={choose.isPending}
              >
                {t('offer.sign.saveAddress')}
              </Button>
            </form>
          )}
          {signing.method === 'otp' && picked === 'otp' && (
            <div className="flex flex-col gap-2.5 rounded-[20px] bg-surface p-4 shadow-[0_0_0_0.8px_var(--academy-rim)]">
              <p className="m-0 text-small leading-7 text-text-2">
                {signing.can_sign ? t('offer.sign.ready') : t('offer.sign.later')}
              </p>
              {signing.can_sign && (
                <Button className="self-start" onClick={() => setSigningOpen(true)}>
                  <Icon name="pen" size={16} />
                  {t('offer.sign.start')}
                </Button>
              )}
            </div>
          )}
          {signing.method !== null && signing.method !== 'otp' && picked === signing.method && (
            <p className="m-0 text-small leading-7 text-text-2">
              {t(`offer.sign.chosen.${signing.method}`)}
            </p>
          )}
        </>
      )}
      <Dialog
        open={signingOpen}
        onClose={() => setSigningOpen(false)}
        title={t('offer.sign.dialogTitle')}
        subtitle={t('offer.sign.dialogHint')}
        closeLabel={t('offer.cancel')}
        size="center"
        guard
      >
        <SignForm signing={signing} onDone={() => setSigningOpen(false)} />
      </Dialog>
    </section>
  );
}

function SignForm({ signing, onDone }: { signing: OfferSigning; onDone: () => void }) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const send = useSendSignCode();
  const sign = useSignOffer();
  const [email, setEmail] = useState(signing.email);
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [testCode, setTestCode] = useState<string>();
  const [wait, setWait] = useState(0);

  // The resend button opens again once the server allows another code.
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
      onError: (error) => {
        if (error instanceof ApiError && error.status === 429) {
          setWait(error.retryAfter ?? 60);
          toast.error(t('offer.sign.tooSoon'));
        } else toast.error(t('offer.error'));
      },
    });

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const missing: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) missing.email = t('offer.sign.emailNeeded');
    if (code.length !== CODE_LENGTH) missing.code = t('offer.sign.codeIncomplete');
    if (Object.keys(missing).length) {
      setErrors(missing);
      return;
    }
    sign.mutate(
      { code, email: email.trim() },
      {
        onSuccess: () => {
          toast.success(t('offer.sign.done'));
          onDone();
        },
        onError: (error) => {
          const found = fieldErrors(error);
          if (Object.keys(found).length) setErrors(found);
          else if (error instanceof ApiError && error.status === 409)
            setErrors({ code: t('offer.sign.askAgain') });
          else toast.error(t('offer.error'));
        },
      },
    );
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <TextField
        label={t('offer.sign.email')}
        type="email"
        dir="ltr"
        autoComplete="email"
        value={email}
        error={errors.email}
        onChange={(event) => setEmail(event.target.value)}
      />
      {sentTo === null ? (
        <Button onClick={ask} disabled={send.isPending}>
          {t('offer.sign.send', { phone: signing.phone ?? '' })}
        </Button>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <label htmlFor="offer-sign-code" className="text-label font-semibold">
              {t('offer.sign.code', { phone: sentTo })}
            </label>
            <OtpInput
              id="offer-sign-code"
              length={CODE_LENGTH}
              value={code}
              invalid={Boolean(errors.code)}
              aria-describedby={errors.code ? 'offer-sign-error' : undefined}
              onChange={(raw) => {
                setCode(toLatinDigits(raw).replace(/\D/g, '').slice(0, CODE_LENGTH));
                setErrors(({ code: _, ...rest }) => rest);
              }}
            />
            {errors.code && (
              <span id="offer-sign-error" className="text-caption text-danger">
                {errors.code}
              </span>
            )}
            {testCode && (
              <span className="text-caption text-text-2">
                {t('offer.sign.testCode', { code: testCode })}
              </span>
            )}
          </div>
          <Button type="submit" disabled={sign.isPending}>
            {t('offer.sign.submit')}
          </Button>
          <Button variant="quiet" onClick={ask} disabled={send.isPending || wait > 0}>
            {wait > 0 ? t('offer.sign.resendIn', { n: f.number(wait) }) : t('offer.sign.resend')}
          </Button>
        </>
      )}
      <p className="m-0 text-caption leading-6 text-text-2">{t('offer.plan.activates')}</p>
    </form>
  );
}
