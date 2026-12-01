const TONES = {
  default: 'text-text',
  primary: 'text-primary-text',
  good: 'text-good',
  urgent: 'text-urgent',
} as const;

export interface Stat {
  label: string;
  /** Already formatted for the locale. */
  value: string;
  /** Small text after the number ("of 15", "applications"). */
  unit?: string;
  /** A line under the number ("oldest: 33 minutes", "team goal: 15"). */
  note?: string;
  tone?: keyof typeof TONES;
  /** A link-styled button under the note: the list behind the number. */
  action?: { label: string; onClick: () => void };
}

/**
 * A row of numbers in tiles (2 columns on phones, 4 on wide screens). `compact`: smaller tiles
 * that share one row however many there are (a tab's figures under a page header).
 */
export function StatGrid({
  label,
  stats,
  compact = false,
  className = '',
}: {
  label: string;
  stats: readonly Stat[];
  compact?: boolean;
  className?: string;
}) {
  return (
    <section aria-label={label}>
      <dl
        className={`${
          compact
            ? 'm-0 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3'
            : 'm-0 grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4'
        } ${className}`}
      >
        {stats.map((stat) => (
          <div
            key={stat.label}
            className={
              compact
                ? 'flex flex-col gap-1 rounded-card-sm bg-surface px-[18px] py-4 shadow-panel'
                : 'flex flex-col gap-2 rounded-card-sm bg-surface p-4 shadow-panel lg:rounded-card lg:px-6 lg:py-[22px]'
            }
          >
            <dt className="text-sm text-text-2">{stat.label}</dt>
            <dd className="m-0 flex items-baseline gap-1.5">
              <span
                className={`${compact ? 'text-[21px] leading-8 font-extrabold' : 'text-[26px] leading-none font-bold lg:text-[32px]'} tabular-nums ${TONES[stat.tone ?? 'default']}`}
              >
                {stat.value}
              </span>
              {stat.unit && <span className="text-sm text-text-2">{stat.unit}</span>}
            </dd>
            {stat.note && <dd className="m-0 text-[13px] text-text-2">{stat.note}</dd>}
            {stat.action && (
              <dd className="m-0">
                <button
                  type="button"
                  onClick={stat.action.onClick}
                  className="-my-2 inline-flex min-h-11 items-center text-[13px] font-semibold text-primary-text underline decoration-1 underline-offset-4"
                >
                  {stat.action.label}
                </button>
              </dd>
            )}
          </div>
        ))}
      </dl>
    </section>
  );
}
