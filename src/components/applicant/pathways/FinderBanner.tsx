import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ProgressRing } from '@/components/ui/Progress';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Flag, QuizIcon, type QuizIconName } from '@/components/applicant/pathways/art';
import type { FinderPathway, PathwayLastCheck } from '@/lib/applicant/pathways';
import { useFormat } from '@/lib/i18n/useFormat';

/** What the banner says: not started, answers kept on this device, or the last finished result. */
export type FinderBannerState =
  | { kind: 'start'; countries: FinderPathway['country'][] }
  | { kind: 'partial'; percent: number; ready: FinderPathway | undefined }
  | { kind: 'done'; check: PathwayLastCheck };

/**
 * The pathway finder's banner at the top of «مسیر مهاجرت»: one message and one button for where the
 * person is (start, carry on, see the result). The whole banner is the button; the questions open
 * over the page.
 */
export function FinderBanner({
  state,
  onOpen,
  bare = false,
}: {
  state: FinderBannerState;
  /** No banner colour of its own: it sits on a story's gradient (the home's slider). */
  bare?: boolean;
  /** `begin`: the questions (from where they stopped); `results`: the last result again. */
  onOpen: (to: 'begin' | 'results') => void;
}) {
  const { t } = useTranslation('pathways');
  const f = useFormat();

  if (state.kind === 'start')
    return (
      <Banner
        tone="primary"
        bare={bare}
        eyebrow={<Eyebrow icon="compass">{t('banner.label')}</Eyebrow>}
        title={t('banner.start.title')}
        line={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-label text-on-primary/80">
            <span className="flex items-center gap-1.5">
              <QuizIcon name="clock" size={15} />
              {t('banner.start.time')}
            </span>
            <span className="flex items-center gap-1.5">
              <QuizIcon name="sparkle" size={15} />
              {t('banner.start.free')}
            </span>
          </span>
        }
        // On the home's story the picture behind it shows the way instead.
        art={bare ? null : <FlagCluster countries={state.countries} />}
        // On the home's story the button sits at the story's foot instead (FinderDetails).
        action={
          bare ? null : (
            <button
              type="button"
              onClick={() => {
                onOpen('begin');
              }}
              className={buttonClass('cta', BUTTON)}
            >
              {t('banner.start.action')}
              <QuizIcon name="forward" size={18} />
            </button>
          )
        }
      />
    );

  if (state.kind === 'partial') {
    const route = state.ready ? `${state.ready.country.name} · ${state.ready.name}` : null;
    return (
      <Banner
        tone="tint"
        bare={bare}
        eyebrow={<Eyebrow icon="compass">{t('banner.label')}</Eyebrow>}
        title={t('banner.partial.title')}
        line={
          <span className={`text-small ${bare ? 'text-on-primary/80' : 'text-text-2'}`}>
            {route ? t('banner.partial.ready', { route }) : t('banner.partial.more')}
          </span>
        }
        art={
          <span className="relative block size-28 lg:size-40">
            <ProgressRing
              value={state.percent}
              size={160}
              label={t('banner.partial.progress', { percent: f.number(state.percent) })}
            />
            <span
              aria-hidden="true"
              className={`absolute inset-0 flex items-center justify-center text-title font-extrabold tracking-tight ${bare ? 'text-on-primary' : 'text-text'}`}
            >
              {t('banner.partial.percent', { n: f.number(state.percent) })}
            </span>
            {state.ready && (
              <span
                className={`absolute start-0 -top-1 block size-9 overflow-hidden rounded-full ring-4 lg:size-11 ${bare ? 'ring-on-primary/20' : 'ring-tint'}`}
              >
                <Flag code={state.ready.country.code} name={state.ready.country.name} />
              </span>
            )}
          </span>
        }
        action={
          <button
            type="button"
            onClick={() => {
              onOpen('begin');
            }}
            className={buttonClass(bare ? 'cta' : 'primary', BUTTON)}
          >
            {t('banner.partial.action')}
            <QuizIcon name="forward" size={18} />
          </button>
        }
      />
    );
  }

  const fits = state.check.results.filter((result) => result.qualifies);
  const best = fits[0] ?? state.check.results[0];
  const shown = (fits.length ? fits : state.check.results).slice(0, 3);
  const route = best ? `${best.pathway.country.name} · ${best.pathway.name}` : '';
  return (
    <Banner
      tone="ink"
      bare={bare}
      eyebrow={
        <Eyebrow icon="seal" className="text-live">
          {t('banner.done.eyebrow')}
        </Eyebrow>
      }
      title={
        fits.length
          ? t('banner.done.title', { count: fits.length, n: f.number(fits.length) })
          : t('banner.done.none')
      }
      line={
        <span className="flex flex-col gap-0.5 text-small text-on-hero-2">
          {best && (
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-live" />
              {fits.length ? t('banner.done.best', { route }) : t('banner.done.close', { route })}
            </span>
          )}
          <span className="text-caption text-on-hero-3">
            {t('banner.done.on', { date: f.dateShort(state.check.created_at) })}
          </span>
        </span>
      }
      art={
        <span className="flex h-full w-32 flex-col items-center justify-center gap-3 rounded-[1.25rem] bg-hero-raised lg:w-48">
          <span className="text-display leading-none font-extrabold tracking-tight">
            {f.number(fits.length)}
          </span>
          <FlagRow countries={shown.map((result) => result.pathway.country)} />
        </span>
      }
      action={
        <>
          <button
            type="button"
            onClick={() => {
              onOpen('results');
            }}
            className={buttonClass('cta', BUTTON)}
          >
            {t('banner.done.action')}
            <QuizIcon name="forward" size={18} />
          </button>
          <button
            type="button"
            onClick={() => {
              onOpen('begin');
            }}
            className={buttonClass('onDark', 'relative z-10 h-10 px-4 text-small')}
          >
            <QuizIcon name="restart" size={16} />
            {t('banner.done.again')}
          </button>
        </>
      }
    />
  );
}

/** The main button: its click area covers the whole banner (one place to tap). */
const BUTTON =
  'h-10 gap-1.5 ps-5 pe-4 shadow-[0_1px_2px_rgb(0_0_0/0.12),0_6px_14px_-4px_rgb(0_0_0/0.22)] after:absolute after:inset-0 after:rounded-[inherit] after:content-[""] lg:h-12 lg:px-6';

const TONES = {
  primary: 'bg-primary text-on-primary shadow-banner',
  tint: 'bg-tint text-text shadow-banner-soft',
  ink: 'bg-hero text-on-hero shadow-banner-ink',
} as const;

function Banner({
  tone,
  bare,
  eyebrow,
  title,
  line,
  art,
  action,
}: {
  tone: keyof typeof TONES;
  bare: boolean;
  eyebrow: ReactNode;
  title: string;
  line: ReactNode;
  art: ReactNode;
  action: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={`relative isolate flex min-h-[12.25rem] overflow-hidden rounded-[1.625rem] p-5 lg:min-h-[16.25rem] lg:rounded-[2rem] lg:px-11 lg:py-9 ${bare ? 'text-on-primary max-lg:px-0' : TONES[tone]}`}
    >
      <div className="relative z-[1] flex max-w-[62%] flex-1 flex-col justify-between gap-4 lg:max-w-[34rem]">
        <div className="flex flex-col gap-1.5 lg:gap-2.5">
          {eyebrow}
          <h2 className="m-0 font-display text-title font-extrabold tracking-tight text-balance">
            {title}
          </h2>
          {line}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </div>
      <div
        aria-hidden="true"
        // On a story with a picture behind it (the home), the picture takes this place.
        className="pointer-events-none absolute inset-y-4 end-4 flex items-center justify-center in-data-pictured:hidden lg:inset-y-6 lg:end-12"
      >
        {art}
      </div>
    </section>
  );
}

function Eyebrow({
  icon,
  className = '',
  children,
}: {
  icon: QuizIconName;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={`flex items-center gap-1.5 text-label font-bold opacity-90 ${className}`}>
      <QuizIcon name={icon} size={15} />
      {children}
    </span>
  );
}

/** Up to three of the countries the finder covers, large and overlapping. */
function FlagCluster({ countries }: { countries: FinderPathway['country'][] }) {
  const spots = [
    'top-0 end-6 size-20 lg:size-28',
    'top-12 end-0 size-[4.5rem] lg:top-16 lg:size-24',
    'top-24 end-12 size-[4.25rem] lg:top-32 lg:end-20 lg:size-24',
  ];
  return (
    <span className="relative block h-40 w-32 lg:h-56 lg:w-48">
      {countries.slice(0, 3).map((country, index) => (
        <span
          key={country.id}
          className={`absolute block overflow-hidden rounded-full ring-[5px] ring-primary ${spots[index] ?? ''}`}
        >
          <Flag code={country.code} name={country.name} />
        </span>
      ))}
    </span>
  );
}

function FlagRow({ countries }: { countries: FinderPathway['country'][] }) {
  return (
    <span className="flex">
      {countries.map((country, index) => (
        <span
          key={`${String(country.id)}-${String(index)}`}
          className="-ms-2 block size-7 overflow-hidden rounded-full ring-2 ring-hero first:ms-0 lg:size-8"
        >
          <Flag code={country.code} name={country.name} />
        </span>
      ))}
    </span>
  );
}
