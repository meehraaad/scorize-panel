import type { ComponentProps, ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import { SITE } from '@/lib/site';

/** "Change number" / "Change email" above a step's title. */
export function BackButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-text-2 hover:text-text"
    >
      <Icon name="chevronStart" size={16} />
      {children}
    </button>
  );
}

/** Sign-up progress: step `current` of 2 (details, then the SMS code). */
export function SignupProgress({ current }: { current: 1 | 2 }) {
  const { t } = useTranslation('auth');
  const format = useFormat();
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-text-2">
      {[1, 2].map((n) => (
        <span
          key={n}
          aria-hidden="true"
          className={`h-1 w-6 rounded-sm ${n <= current ? 'bg-text' : 'bg-line-2'}`}
        />
      ))}
      {t('register.progress', { current: format.number(current), total: format.number(2) })}
    </span>
  );
}

/**
 * A step's main action: ink, with the large fields' corners. While the server answers, three soft
 * dots take the label's place (the label stays for screen readers). Submits unless `type` says not.
 */
export function MainButton({
  pending = false,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, 'variant' | 'size' | 'shape'> & { pending?: boolean }) {
  return (
    <Button
      type="submit"
      variant="ink"
      size="lg"
      shape="soft"
      disabled={pending}
      aria-busy={pending}
      className="w-full"
      {...props}
    >
      {pending ? (
        <>
          <span className="sr-only">{children}</span>
          {[0, 150, 300].map((delay) => (
            <span
              key={delay}
              aria-hidden="true"
              className="size-1.5 animate-pulse rounded-full bg-current motion-reduce:animate-none"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

/** A quiet line under a form: the privacy promise, "never share this code", … */
export function StepNote({
  icon,
  tone,
  children,
}: {
  icon: IconName;
  tone: 'good' | 'warn';
  children: ReactNode;
}) {
  return (
    <p className="m-0 flex items-start gap-2.5 pt-4 text-[13px] leading-[1.8] text-text-2 shadow-[inset_0_1px_0_var(--hair)]">
      <Icon
        name={icon}
        size={16}
        className={`mt-1 flex-none ${tone === 'good' ? 'text-good' : 'text-warn'}`}
      />
      {children}
    </p>
  );
}

/** "By continuing you accept Scorize's terms." `i18nKey` holds a <terms> tag around the link text. */
export function TermsNote({ i18nKey }: { i18nKey: 'identify.terms' | 'register.terms' }) {
  return (
    <p className="m-0 text-center text-[13px] leading-[1.8] text-text-2">
      <Trans
        ns="auth"
        i18nKey={i18nKey}
        components={{
          terms: (
            // Trans puts the link text inside.
            <a
              href={SITE.terms}
              target="_blank"
              rel="noopener"
              className="text-text underline decoration-line-3 underline-offset-4 hover:decoration-current"
            />
          ),
        }}
      />
    </p>
  );
}

/** A phone number or email inside a sentence: kept left-to-right and emphasised. */
export function Identifier({ children }: { children?: ReactNode }) {
  return (
    <span dir="ltr" className="font-semibold text-text">
      {children}
    </span>
  );
}
