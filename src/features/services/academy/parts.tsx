import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useFormat } from '@/lib/i18n/useFormat';
import type { ProductLink } from './paths';

/** A white card of the academy (design: 20px corners on phones, 22px wide, a soft shadow). */
export const CARD =
  'rounded-[20px] bg-surface shadow-[0_1px_2px_rgb(36_22_31/0.06)] lg:rounded-[22px]';

/** The design's display headings (Noto Kufi): a section's title. */
export const SECTION_TITLE = 'm-0 font-display text-[18px] leading-[1.6] font-bold lg:text-[24px]';

/** A soft pill action on a card («رزرو وقت», «مشاهده»). */
export const SOFT_ACTION =
  'inline-flex min-h-tap items-center justify-center rounded-full bg-tint px-4 text-[13px] font-bold whitespace-nowrap text-academy-wine hover:brightness-95 lg:px-[18px] lg:text-sm';

/** A price in the design's plum with «تومان» small after it; «رایگان» when free. */
export function Price({
  price,
  old,
  from = false,
  className = 'text-sm lg:text-[15px]',
}: {
  price: number;
  old?: number | null | undefined;
  /** «از …»: the lowest of several. */
  from?: boolean;
  className?: string;
}) {
  const { t } = useTranslation('services');
  const f = useFormat();
  if (price === 0)
    return <span className={`font-bold text-academy-wine ${className}`}>{t('store.free')}</span>;
  return (
    <span
      className={`flex flex-wrap items-baseline gap-x-1.5 font-bold whitespace-nowrap text-academy-wine ${className}`}
    >
      <span className="tabular-nums">
        {from ? t('store.from', { amount: f.number(price) }) : f.number(price)}
      </span>
      <span className="text-caption font-normal text-text-2">{t('store.toman')}</span>
      {old != null && old > price && (
        <del className="text-caption font-normal text-text-3 tabular-nums">{f.number(old)}</del>
      )}
    </span>
  );
}

/** A section's heading, with «همه ›» at its end when the section has its own view. */
export function SectionHead({
  id,
  title,
  subtitle,
  all,
}: {
  id: string;
  title: string;
  subtitle?: string;
  /** Where «همه ›» goes (the shelf alone). */
  all?: string;
}) {
  const { t } = useTranslation('services');
  return (
    <header className="flex items-center justify-between gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 id={id} className={SECTION_TITLE}>
          {title}
        </h2>
        {subtitle && <span className="text-label text-text-2 lg:text-small">{subtitle}</span>}
      </div>
      {all && (
        <Link
          to={all}
          aria-label={t('store.allOf', { title })}
          className="flex min-h-tap flex-none items-center text-[13px] font-semibold text-academy-bronze lg:text-sm"
        >
          {t('store.all')}
        </Link>
      )}
    </header>
  );
}

/** A shelf's cards: swiped sideways on phones, a grid from laptops up. */
export function Rail({ children, label }: { children: ReactNode; label: string }) {
  return (
    <ul
      aria-label={label}
      className="m-0 flex snap-x snap-mandatory [scrollbar-width:none] list-none gap-3 overflow-x-auto p-0 max-lg:-mx-4 max-lg:scroll-px-4 max-lg:px-4 max-lg:pb-1 lg:grid lg:grid-cols-[repeat(auto-fill,minmax(240px,1fr))] lg:gap-5 [&::-webkit-scrollbar]:hidden"
    >
      {children}
    </ul>
  );
}

/** The top of a card: a cover picture, or a big word on plum or sand («۳۰ دقیقه», «SOP»). */
export type Cover =
  | { image: string | null; badge?: string | undefined }
  | { big: string; sub: string; tone: 'plum' | 'sand' };

export function CoverArt({ cover }: { cover: Cover }) {
  if ('big' in cover)
    return (
      <span
        aria-hidden="true"
        className={`flex h-[120px] flex-col items-center justify-center rounded-[14px] lg:h-[150px] lg:rounded-2xl ${
          cover.tone === 'plum' ? 'bg-academy-plum' : 'bg-academy-sand'
        }`}
      >
        <span
          dir="auto"
          className={`font-display text-[34px] leading-[1.4] font-bold lg:text-[42px] ${
            cover.tone === 'plum' ? 'text-luxe-gold-light' : 'text-academy-wine'
          }`}
        >
          {cover.big}
        </span>
        <span
          className={`text-caption font-medium lg:text-label ${
            cover.tone === 'plum' ? 'text-on-primary/80' : 'text-academy-bronze'
          }`}
        >
          {cover.sub}
        </span>
      </span>
    );
  return (
    <span className="relative block">
      {cover.image ? (
        <img
          src={cover.image}
          alt=""
          loading="lazy"
          className="block h-[120px] w-full rounded-[14px] bg-track object-cover lg:h-[150px] lg:rounded-2xl"
        />
      ) : (
        <span
          aria-hidden="true"
          className="block h-[120px] w-full rounded-[14px] bg-academy-plum lg:h-[150px] lg:rounded-2xl"
        />
      )}
      {cover.badge && (
        <span className="absolute start-2 top-2 rounded-full bg-surface px-2 text-[11px] font-bold text-academy-wine lg:start-2.5 lg:top-2.5 lg:px-2.5 lg:text-caption">
          {cover.badge}
        </span>
      )}
    </span>
  );
}

/** One card of a shelf: its cover, kind, title, a line, then the price and an action. */
export function ShelfCard({
  cover,
  kind,
  title,
  meta,
  price,
  action,
  link,
}: {
  cover: Cover;
  kind: string;
  title: string;
  /** Its own page: the cover and title open it. */
  link?: ProductLink | undefined;
  meta?: string | null | undefined;
  price: ReactNode;
  action: ReactNode;
}) {
  return (
    <li
      className={`${CARD} flex flex-none snap-start flex-col gap-2.5 p-2 pb-3 shadow-[0_1px_2px_rgb(36_22_31/0.06),0_12px_28px_-22px_rgb(36_22_31/0.3)] max-lg:w-[220px] lg:gap-3 lg:p-2.5 lg:pb-3.5`}
    >
      {link ? (
        <Link {...link} tabIndex={-1} aria-hidden="true" className="block">
          <CoverArt cover={cover} />
        </Link>
      ) : (
        <CoverArt cover={cover} />
      )}
      <div className="flex flex-col gap-1 px-1.5">
        <span className="text-caption font-semibold text-academy-bronze">{kind}</span>
        {link ? (
          <Link
            {...link}
            className="line-clamp-2 min-h-12 text-[15px] leading-[1.6] font-bold hover:text-primary-text lg:min-h-[51px] lg:text-base"
          >
            {title}
          </Link>
        ) : (
          <span className="line-clamp-2 min-h-12 text-[15px] leading-[1.6] font-bold lg:min-h-[51px] lg:text-base">
            {title}
          </span>
        )}
        {meta && (
          <span className="line-clamp-3 text-caption leading-[1.7] break-words text-text-2 lg:text-label">
            {meta}
          </span>
        )}
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 px-1.5">
        {price}
        {action}
      </div>
    </li>
  );
}
