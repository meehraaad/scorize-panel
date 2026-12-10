import type { ReactNode } from 'react';
import hero from './heroCard.module.css';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';

export interface HeroStep {
  key: string;
  icon: IconName;
  label: string;
  hint?: string | undefined;
}

/**
 * The case tabs' coloured card without a contract (mockup «پنل مشتری بدون قرارداد»): a glass label,
 * the promise, a ring of how many documents are in, and the way ahead (none: the card's action
 * instead). Phones: the steps are
 * one row of pills, the current one white. Laptops: the words at the start, the steps as three
 * large circles at the end.
 */
export function CaseHero({
  id,
  tone,
  badge,
  title,
  text,
  ring,
  route = '',
  steps = [],
  action,
}: {
  id: string;
  tone: 'plum' | 'red';
  badge: ReactNode;
  title: string;
  text: string;
  ring: { done: number; total: number; label: string } | null;
  route?: string;
  /** The first one is where the person is now. */
  steps?: HeroStep[];
  /** Under the words, when the card has one (Turkey before its questions). */
  action?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`${hero.card} ${hero[tone]} flex flex-col gap-3.5 p-5 lg:flex-row lg:items-center lg:gap-12 lg:px-10 lg:py-8`}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-2.5">
            <span className={hero.chip}>{badge}</span>
            <h2
              id={id}
              className="m-0 text-xl leading-[1.55] font-extrabold tracking-[-0.01em] lg:text-[28px] lg:leading-normal"
            >
              {title}
            </h2>
          </div>
          {ring && (
            <span className="lg:hidden">
              <ProgressRing {...ring} />
            </span>
          )}
        </div>
        <p
          className={`m-0 text-sm leading-7 text-white/72 ${steps.length > 0 ? 'max-lg:hidden' : ''}`}
        >
          {text}
        </p>
        {action}
      </div>
      {steps.length > 0 && (
        <ol
          aria-label={route}
          className="m-0 flex list-none items-center gap-1.5 p-0 text-xs font-bold lg:w-[470px] lg:flex-none lg:items-start lg:gap-0"
        >
          {steps.map((step, index) => {
            const now = index === 0;
            const body = (
              <span
                className={`flex flex-none items-center gap-1.5 lg:w-[110px] lg:flex-col lg:gap-2 lg:text-center ${
                  now
                    ? 'h-[30px] rounded-full bg-white px-3 text-(--hero-mid) lg:h-auto lg:bg-transparent lg:px-0 lg:text-white'
                    : 'text-white/80 lg:text-white'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex lg:size-12 lg:items-center lg:justify-center lg:rounded-full ${
                    now
                      ? 'lg:bg-white lg:text-(--hero-mid)'
                      : 'lg:bg-white/10 lg:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)]'
                  }`}
                >
                  <Icon name={step.icon} size={15} className="lg:hidden" />
                  <Icon name={step.icon} size={21} className="max-lg:hidden" />
                </span>
                <span className="whitespace-nowrap lg:text-sm">{step.label}</span>
                {step.hint && (
                  <span className="-mt-1.5 text-xs font-normal text-white/62 max-lg:hidden">
                    {step.hint}
                  </span>
                )}
              </span>
            );
            return (
              <li
                key={step.key}
                aria-current={now ? 'step' : undefined}
                className={
                  now
                    ? 'flex flex-none'
                    : 'flex flex-1 items-center gap-1.5 lg:items-start lg:gap-0'
                }
              >
                {!now && (
                  <span
                    aria-hidden="true"
                    className="h-px min-w-2 flex-1 bg-white/30 lg:mt-6 lg:h-[1.5px]"
                  />
                )}
                {body}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

const RADIUS = 24;
const ROUND = 2 * Math.PI * RADIUS;

/** How many documents are in, as a ring with "1/4" in its middle. */
export function ProgressRing({
  done,
  total,
  label,
}: {
  done: number;
  total: number;
  label: string;
}) {
  const f = useFormat();
  const part = total > 0 ? Math.min(done / total, 1) : 0;
  return (
    <span
      role="img"
      aria-label={label}
      className="relative flex size-[58px] flex-none items-center justify-center"
    >
      <svg
        viewBox="0 0 58 58"
        aria-hidden="true"
        className="absolute inset-0 size-full -rotate-90 rtl:-scale-y-100"
      >
        <circle
          cx="29"
          cy="29"
          r={RADIUS}
          fill="none"
          stroke="rgb(255 255 255 / 0.2)"
          strokeWidth="4"
        />
        {part > 0 && (
          <circle
            cx="29"
            cy="29"
            r={RADIUS}
            fill="none"
            stroke="#fff"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${String(part * ROUND)} ${String(ROUND)}`}
          />
        )}
      </svg>
      <span aria-hidden="true" className="text-[13px] font-extrabold tabular-nums">
        {f.number(done)}/{f.number(total)}
      </span>
    </span>
  );
}
