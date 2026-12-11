import { Icon } from '@/components/ui/Icon';
import type { Country } from './plan';
import { Flag } from './art';

/**
 * A country's flag in a ring that fills as its closest route is answered. The flag starts grey and
 * takes its colours as the answers come in; a tick once the route is answered.
 */
export function CountryProgressFlag({
  country,
  small = false,
  onDark = false,
}: {
  country: Country & { total: number; left: number };
  /** Phones' summary: a smaller ring, no tick (the ring turns green). */
  small?: boolean;
  onDark?: boolean;
}) {
  const share = country.total ? (country.total - country.left) / country.total : 0;
  const done = country.left === 0;
  const progress = onDark ? 'var(--hero-accent)' : 'var(--primary)';
  const track = onDark ? 'var(--hero-line)' : 'var(--track)';
  return (
    <span
      aria-hidden="true"
      className={`relative flex-none rounded-full p-0.5 ${small ? 'size-7 shadow-[0_0_0_2px_var(--canvas)]' : 'size-8 lg:size-10'}`}
      style={{
        background: done
          ? 'var(--good)'
          : `conic-gradient(${progress} ${String(share * 100)}%, ${track} 0)`,
      }}
    >
      <span
        className="block size-full overflow-hidden rounded-full bg-surface p-0.5"
        style={{ filter: `grayscale(${String(1 - share)})`, opacity: 0.55 + share * 0.45 }}
      >
        <span className="block size-full overflow-hidden rounded-full">
          <Flag code={country.code} name={country.name} />
        </span>
      </span>
      {done && !small && (
        <span className="absolute -end-1 -bottom-1 flex size-[18px] items-center justify-center rounded-full border border-surface bg-good text-surface">
          <Icon name="check" size={10} />
        </span>
      )}
    </span>
  );
}
