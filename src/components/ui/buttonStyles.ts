const VARIANTS = {
  /** Plum; in the customer panel the gold CTA instead (btn-primary, styles/index.css). */
  primary: 'btn-primary bg-primary text-on-primary hover:bg-primary-hover font-semibold',
  /** The customer panel's main action anywhere: gold, dark text. */
  cta: 'bg-cta-gold font-bold hover:brightness-105 transition-[filter]',
  /** The one main action of a premium page (customer page): plum gradient with a soft glow. */
  premium: 'bg-cta font-semibold hover:brightness-110 transition-[filter]',
  outline:
    'bg-surface text-text font-medium shadow-[inset_0_0_0_1px_var(--line-2)] hover:shadow-[inset_0_0_0_1px_var(--line-3)]',
  /** A calm action in a profile's header: a grey fill, no frame. */
  soft: 'bg-track text-text font-semibold hover:brightness-95 transition-[filter]',
  /** A strong action next to a primary one (an offer card that isn't the featured one). */
  /** The login page's main action: ink with a soft lift (light on ink in the dark theme). */
  ink: 'bg-text text-canvas font-semibold shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_14px_30px_-14px_rgb(27_16_32/0.55)] hover:brightness-125 transition-[filter]',
  dark: 'bg-hero text-on-hero hover:brightness-125 font-semibold transition-[filter]',
  /** A second or third action under the main one (in a sheet): text only, no frame. */
  quiet: 'bg-transparent text-text font-semibold hover:bg-canvas',
  danger: 'bg-transparent text-danger font-medium hover:bg-danger-tint',
  /** The main action on a luxe or forest card: gold, dark text. */
  gold: 'bg-luxe-gold font-bold shadow-[inset_0_1px_0_rgb(255_255_255/0.55)] hover:brightness-105',
  /** The second action on a luxe or forest card: a gold outline. */
  onLuxe:
    'bg-transparent text-on-hero font-semibold shadow-[inset_0_0_0_1px_var(--luxe-rim)] hover:bg-hero-raised',
  /** The main action on a dark plum strip (finance boards): white, ink text. */
  light: 'bg-white text-[#1b1020] font-semibold hover:bg-white/90',
  /** The second action on a dark plum strip: a thin white outline. */
  onDark:
    'bg-transparent text-on-hero font-semibold shadow-[inset_0_0_0_1px_rgb(255_255_255/0.3)] hover:bg-white/10',
} as const;

/**
 * Button sizes follow the type scale: phones get a calmer step (docs/architecture.md, "Type
 * scale"). md stays 44px everywhere (the smallest touch target); lg is 48px on phones, 56px wide.
 */
const SIZES = {
  md: 'h-11 px-5 text-[15px]',
  /** Main action of a form (login, sign-up) or a screen (the bar at the bottom of a phone). */
  lg: 'h-12 px-5 text-button lg:h-14 lg:px-6',
} as const;

/** `soft`: the login page's corners, the same as its large fields. */
export type ButtonShape = 'pill' | 'rounded' | 'soft';
const SHAPES = { pill: 'rounded-full', rounded: 'rounded-xl', soft: 'rounded-[18px]' } as const;
export type ButtonVariant = keyof typeof VARIANTS;
export type ButtonSize = keyof typeof SIZES;

/** Shared pill button styles; also used by links that look like buttons. */
export function buttonClass(
  variant: ButtonVariant = 'primary',
  className = '',
  size: ButtonSize = 'md',
  shape: ButtonShape = 'pill',
) {
  return `inline-flex items-center justify-center gap-2 whitespace-nowrap ${SHAPES[shape]} transition-colors disabled:opacity-50 ${SIZES[size]} ${VARIANTS[variant]} ${className}`;
}

/** A round 44px button with only an icon (a call), in a button variant's colours. */
export function iconButtonClass(variant: ButtonVariant = 'outline') {
  return `inline-flex size-11 flex-none items-center justify-center rounded-full transition-colors disabled:opacity-50 ${VARIANTS[variant]}`;
}

/** A pill tab (filters, form tabs): raised when active. Also used by links (NavLink). `compact`:
 *  for a narrow column (a side pane), still a 40px target. */
export const tabClass = (active: boolean, compact = false) =>
  `inline-flex flex-none items-center gap-2 rounded-full font-medium whitespace-nowrap ${
    compact ? 'h-10 px-3 text-[14px]' : 'h-11 px-4 text-[15px]'
  } ${active ? 'bg-surface text-text shadow-panel' : 'text-text-2 hover:text-text'}`;

/** Parts on one track (a second level of tabs, or two views of one page): the track, then each part. */
export const segmentedTrackClass =
  'flex max-w-full [scrollbar-width:none] gap-1 self-start overflow-x-auto rounded-[14px] bg-track p-1';
export const segmentedClass = (active: boolean) =>
  `inline-flex min-h-11 flex-none items-center gap-2 rounded-[10px] px-3 text-sm font-semibold whitespace-nowrap ${
    active ? 'bg-surface text-text shadow-panel' : 'text-text-2 hover:text-text'
  }`;
