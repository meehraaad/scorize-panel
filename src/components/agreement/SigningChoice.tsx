import { useState, type SubmitEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { TextAreaField } from '@/components/ui/TextField';
import type { OfferSigning, OfferSigningMethod } from '@/lib/agreement/api';

const METHOD_ICON: Record<OfferSigningMethod, IconName> = {
  office: 'building',
  post: 'mail',
  otp: 'phone',
};

/** What the choice says, in the words of whoever sees it: the customer, or the seller for them. */
export interface SigningChoiceText {
  legend: string;
  address: string;
  addressNeeded: string;
  saveAddress: string;
  method: Record<OfferSigningMethod, string>;
  hint: Record<OfferSigningMethod, string>;
}

/**
 * One way to sign as a card: a real radio, drawn as an icon in a ring, its name and what it means;
 * the chosen card is outlined in the panel's colour with a check in its corner.
 */
function MethodCard({
  method,
  checked,
  disabled,
  name,
  hint,
  onPick,
}: {
  method: OfferSigningMethod;
  checked: boolean;
  disabled: boolean;
  name: string;
  hint: string;
  onPick: (method: OfferSigningMethod) => void;
}) {
  return (
    <label
      className={`relative flex min-h-row cursor-pointer gap-3.5 rounded-[22px] bg-surface p-4 transition-shadow has-focus-visible:outline-2 has-focus-visible:outline-focus sm:flex-col sm:gap-3 sm:p-5 ${
        checked
          ? 'bg-tint shadow-[inset_0_0_0_2px_var(--primary)]'
          : 'shadow-[inset_0_0_0_1px_var(--academy-rim)] hover:shadow-[inset_0_0_0_1px_var(--line-3)]'
      }`}
    >
      <input
        type="radio"
        name="offer-signing"
        value={method}
        checked={checked}
        disabled={disabled}
        onChange={() => onPick(method)}
        className="sr-only"
      />
      <span
        aria-hidden="true"
        className={`flex size-11 flex-none items-center justify-center rounded-full ${
          checked ? 'bg-primary text-on-primary' : 'bg-canvas text-academy-bronze'
        }`}
      >
        <Icon name={METHOD_ICON[method]} size={20} />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-small font-bold">{name}</span>
        <span className="text-caption leading-6 text-text-2">{hint}</span>
      </span>
      {checked && (
        <span
          aria-hidden="true"
          className="absolute end-3 top-3 flex size-6 items-center justify-center rounded-full bg-primary text-on-primary"
        >
          <Icon name="check" size={14} />
        </span>
      )}
    </label>
  );
}

/**
 * The ways to sign (office, post, texted code) and, by post, the address, shared by the customer's
 * offer desk and the seller's agreement desk. `onSave` saves one choice: it resolves with an
 * address error to show (or nothing) and rejects when the save failed, which puts the pick back.
 */
export function SigningChoice({
  signing,
  address,
  busy,
  text,
  onSave,
  children,
}: {
  signing: OfferSigning;
  /** Where the postal address starts, until one is saved. */
  address: string;
  busy: boolean;
  text: SigningChoiceText;
  onSave: (method: OfferSigningMethod, address?: string) => Promise<string | undefined>;
  /** Shown under the cards for the picked way. */
  children?: (picked: OfferSigningMethod | null) => React.ReactNode;
}) {
  const [picked, setPicked] = useState<OfferSigningMethod | null>(signing.method);
  const [mail, setMail] = useState(signing.address || address);
  const [mailError, setMailError] = useState<string>();

  const save = (method: OfferSigningMethod, to?: string) =>
    onSave(method, to).then(
      (error) => setMailError(error || undefined),
      () => setPicked(signing.method),
    );

  const pick = (method: OfferSigningMethod) => {
    setPicked(method);
    setMailError(undefined);
    // By post, the address is saved with it.
    if (method !== 'post') void save(method);
  };

  const sendTo = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!mail.trim()) {
      setMailError(text.addressNeeded);
      return;
    }
    void save('post', mail.trim());
  };

  return (
    <>
      <fieldset className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-3">
        <legend className="sr-only">{text.legend}</legend>
        {signing.options.map((method) => (
          <MethodCard
            key={method}
            method={method}
            checked={picked === method}
            disabled={busy}
            name={text.method[method]}
            hint={text.hint[method]}
            onPick={pick}
          />
        ))}
      </fieldset>
      {picked === 'post' && (
        <form className="flex flex-col gap-3" onSubmit={sendTo} noValidate>
          <TextAreaField
            label={text.address}
            rows={2}
            maxLength={1000}
            value={mail}
            error={mailError}
            onChange={(event) => setMail(event.target.value)}
          />
          <Button type="submit" variant="outline" className="self-start" disabled={busy}>
            {text.saveAddress}
          </Button>
        </form>
      )}
      {children?.(picked)}
    </>
  );
}
