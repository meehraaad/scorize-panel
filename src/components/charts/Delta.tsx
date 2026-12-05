/** How a change reads: better when the number went up, when it went down, or neither («مانده»). */
export type GoodWhen = 'up' | 'down' | 'neither';

const TONES = {
  good: { background: 'var(--good-tint)', color: 'var(--good)' },
  bad: { background: 'var(--danger-tint)', color: 'var(--danger)' },
  flat: { background: 'var(--neutral-tint)', color: 'var(--neutral)' },
} as const;
// On the dark hero: an outline in the tone's light colour (board R2Compare).
const HERO_TONES = {
  good: 'var(--hero-good)',
  bad: 'var(--hero-danger)',
  flat: 'var(--on-hero-2)',
} as const;

/**
 * A change against another period, as a chip: ▲ or ▼ by its sign and a colour by its meaning, so
 * more cancellations are red and a shorter way to a contract green. A change of 0 is flat, with no
 * arrow. `text` is the size of the change, already formatted; `label` says it in words.
 */
export function Delta({
  change,
  text,
  label,
  goodWhen = 'up',
  onHero = false,
}: {
  change: number;
  text: string;
  label: string;
  goodWhen?: GoodWhen;
  onHero?: boolean;
}) {
  const tone =
    change === 0 || goodWhen === 'neither'
      ? 'flat'
      : change > 0 === (goodWhen === 'up')
        ? 'good'
        : 'bad';
  const arrow = change > 0 ? '▲ ' : change < 0 ? '▼ ' : '';
  return (
    <span
      role="img"
      aria-label={label}
      className="inline-flex items-center rounded-full px-2 text-caption font-bold whitespace-nowrap"
      style={
        onHero
          ? {
              color: HERO_TONES[tone],
              border: `1px solid ${HERO_TONES[tone]}`,
              background: 'var(--hero-raised)',
            }
          : TONES[tone]
      }
      data-tone={tone}
    >
      {arrow}
      {text}
    </span>
  );
}
