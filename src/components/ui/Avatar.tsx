import { FACE_FILL, type Face } from '@/lib/face/api';
import { initialOf } from '@/lib/text';

const SIZES = {
  xs: 'size-6 text-[11px]',
  sm: 'size-9 text-sm',
  md: 'size-10 text-base',
  /** A page's own person (a staff file's hero). */
  xl: 'size-16 text-[26px] lg:size-[76px] lg:text-[30px]',
  /** A profile's own header (a staff file, «من»): the biggest. */
  '2xl': 'size-20 text-[32px] lg:size-24 lg:text-[38px]',
} as const;
const TONES = {
  tint: 'bg-tint text-primary-text',
  hero: 'bg-hero text-on-hero',
  primary: 'bg-primary text-on-primary',
  /** A profile's header: a plum gradient with a soft glow. */
  brand:
    'bg-linear-to-br from-primary to-primary-hover text-on-primary shadow-[0_10px_28px_-8px_var(--primary)]',
  /** On a dark hero: a light veil and a thin rim. */
  onHero: 'bg-hero-raised text-on-hero shadow-[inset_0_0_0_1px_var(--hero-line)]',
} as const;

/**
 * A person's first letter in a circle (no photos yet), or their chosen face (emoji and colour)
 * when they set one. Decorative: the name is always shown beside it.
 * `stacked`: overlaps the avatar before it, with a ring in the card colour (a group of people).
 */
export function Avatar({
  name,
  face = null,
  size = 'md',
  tone = 'tint',
  shape = 'circle',
  stacked = false,
}: {
  name: string;
  face?: Face | null;
  size?: keyof typeof SIZES;
  tone?: keyof typeof TONES;
  shape?: 'circle' | 'rounded';
  stacked?: boolean;
}) {
  const fill = face?.color ? `${FACE_FILL[face.color]} text-text` : TONES[tone];
  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center font-bold ${shape === 'rounded' ? 'rounded-xl' : 'rounded-full'} ${SIZES[size]} ${fill} ${
        stacked ? 'shadow-[0_0_0_3px_var(--surface)] not-first:-ms-2.5' : ''
      }`}
    >
      {face?.emoji ? (
        <span className="text-[1.25em] leading-none">{face.emoji}</span>
      ) : (
        initialOf(name)
      )}
    </span>
  );
}
