import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import { TRUST, type AdmissionLetter } from './trustContent';

/*
 * The dark "why Scorize" side of the login page, wide screens only (design: "Scorize login and
 * register" canvas): a luxe plum card with a gold rim and faint globe lines, one headline and the
 * applicant journey. Phones show only the form on its soft ground (AuthLayout).
 * With no real admission letters yet, it shows the journey instead.
 */

const JOURNEY = ['consultation', 'contract', 'documents', 'apply', 'admission', 'visa'] as const;

// Where each letter sits in the stack (desktop). Percent offsets keep them inside narrow columns.
const LETTER_LAYOUT = [
  { top: '0px', start: '8%', rotate: '-4deg', delay: '0s' },
  { top: '110px', start: '24%', rotate: '3deg', delay: '1.2s' },
  { top: '200px', start: '2%', rotate: '-2deg', delay: '2.4s' },
] as const;

function Headline({ className }: { className: string }) {
  const { t } = useTranslation();
  return (
    <p className={`m-0 font-display leading-[1.5] font-bold ${className}`}>
      {t(TRUST.letters.length ? 'trust.headline' : 'trust.journeyHeadline')}
    </p>
  );
}

function Stats({ className, valueClass }: { className: string; valueClass: string }) {
  const { t } = useTranslation();
  const format = useFormat();
  if (!TRUST.stats) return null;
  const items = [
    ['admissions', TRUST.stats.admissions],
    ['countries', TRUST.stats.countries],
    ['years', TRUST.stats.years],
  ] as const;
  return (
    <dl className={`m-0 ${className}`}>
      {items.map(([key, value]) => (
        <div key={key} className="flex flex-col-reverse gap-1">
          <dt className="text-[13px] text-on-hero-2">{t(`trust.stats.${key}`)}</dt>
          <dd className={`m-0 font-bold ${valueClass}`}>{format.number(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Letter({ letter, index }: { letter: AdmissionLetter; index: number }) {
  const { t } = useTranslation();
  const format = useFormat();
  const layout = LETTER_LAYOUT[index % LETTER_LAYOUT.length] ?? LETTER_LAYOUT[0];
  return (
    // A paper letter: light colours in both themes.
    <li
      data-theme="light"
      className="absolute flex w-[min(340px,72%)] animate-drift flex-col gap-2.5 rounded-[20px] bg-surface px-5 py-[18px] text-text shadow-[0_24px_50px_rgb(0_0_0/0.35)] motion-reduce:animate-none"
      style={{
        top: layout.top,
        insetInlineStart: layout.start,
        rotate: layout.rotate,
        animationDelay: layout.delay,
        zIndex: index + 1,
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex h-[26px] items-center gap-1.5 rounded-full bg-good-tint px-2.5 text-xs font-bold text-good">
          <Icon name="check" size={12} />
          {t('trust.admitted')}
        </span>
        <span className="text-xs text-text-2">{format.relativeDays(-letter.daysAgo)}</span>
      </div>
      <div dir="ltr" className="flex flex-col gap-0.5 text-left">
        <span className="text-[19px] font-semibold tracking-tight">{letter.university}</span>
        <span className="text-sm text-text-2">{letter.program}</span>
      </div>
      <div className="flex items-center gap-2.5 pt-2.5 shadow-[inset_0_1px_0_var(--hair)]">
        <span className="flex size-[30px] items-center justify-center rounded-[10px] bg-tint text-[13px] font-bold text-primary-text">
          {letter.applicant.charAt(0)}
        </span>
        <span className="text-[13px] text-neutral">
          {t('trust.applicant', {
            name: letter.applicant,
            degree: t(`trust.degree.${letter.degree}`),
          })}
        </span>
      </div>
    </li>
  );
}

/** The journey as one quiet line: its stages joined by small gold dots, the last one in gold. */
function Journey() {
  const { t } = useTranslation();
  return (
    <ol className="m-0 flex list-none flex-wrap items-center gap-x-3.5 gap-y-2.5 p-0 pt-6 text-sm text-on-luxe-2 shadow-[inset_0_1px_0_var(--luxe-line)]">
      {JOURNEY.map((stage, index) => (
        <li key={stage} className="flex items-center gap-3.5">
          {index > 0 && (
            <span aria-hidden="true" className="size-1 rounded-full bg-luxe-gold-light/80" />
          )}
          <span
            className={index === JOURNEY.length - 1 ? 'font-semibold text-luxe-gold-light' : ''}
          >
            {t(`trust.journey.${stage}.title`)}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Thin gold rings and meridians, like a globe seen from far away. Decoration only. */
function Globe() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 620 620"
      fill="none"
      stroke="var(--luxe-line)"
      strokeWidth="1"
      className="pointer-events-none absolute -end-40 -bottom-64 size-[620px] opacity-70"
    >
      <circle cx="310" cy="310" r="300" />
      <circle cx="310" cy="310" r="230" />
      <circle cx="310" cy="310" r="160" />
      <ellipse cx="310" cy="310" rx="120" ry="300" />
      <ellipse cx="310" cy="310" rx="300" ry="110" />
      <circle cx="430" cy="90" r="4" fill="var(--luxe-gold)" stroke="none" />
    </svg>
  );
}

function Eyebrow() {
  const { t } = useTranslation();
  return (
    <p className="relative m-0 flex items-center gap-3 text-[13px] text-luxe-gold-light">
      <span aria-hidden="true" className="h-px w-7 bg-luxe-gold-light/70" />
      {t(TRUST.letters.length ? 'trust.live' : 'trust.journeyLabel')}
    </p>
  );
}

/** Wide screens: the luxe card beside the form column. */
export function TrustWall() {
  const { t } = useTranslation();
  return (
    <aside
      aria-label={t('trust.label')}
      className="relative m-4 hidden w-[min(620px,44%)] flex-none flex-col justify-between gap-8 overflow-hidden rounded-[28px] p-14 text-on-hero shadow-luxe bg-luxe-soft lg:flex"
    >
      <Globe />
      <Eyebrow />

      {TRUST.letters.length > 0 && (
        <ul aria-label={t('trust.lettersLabel')} className="relative m-0 h-[330px] list-none p-0">
          {TRUST.letters.slice(0, LETTER_LAYOUT.length).map((letter, index) => (
            <Letter key={letter.university} letter={letter} index={index} />
          ))}
        </ul>
      )}

      <div className="relative flex max-w-[460px] flex-col gap-7">
        <Headline className="text-[34px] text-on-hero xl:text-[38px]" />
        {TRUST.letters.length ? (
          <Stats
            className="grid grid-cols-3 gap-3 pt-6 shadow-[inset_0_1px_0_var(--luxe-line)]"
            valueClass="text-[26px]"
          />
        ) : (
          <Journey />
        )}
      </div>
    </aside>
  );
}
