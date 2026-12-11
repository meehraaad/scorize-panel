import { useTranslation } from 'react-i18next';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Icon } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import { safeHref } from '@/lib/url';
import type { Offer } from '../api';

/**
 * "This week's offer" (mockup «پنل مشتری بدون قرارداد»): the package's artwork, its name and price
 * (and the one before the discount), the server's label at the end of the heading. The whole card
 * opens it on the main site; laptops add a "buy" button.
 */
export function OfferCard({ offer }: { offer: Offer }) {
  const { t } = useTranslation('services');
  const f = useFormat();
  return (
    <section aria-labelledby="services-offer" className="flex flex-col gap-2 lg:gap-2.5">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id="services-offer" className="m-0 text-[17px] font-extrabold lg:text-[19px]">
          {t('offer.title')}
        </h2>
        <span className="truncate text-xs font-bold text-[#c4314b] lg:text-[13px]">
          {offer.label}
        </span>
      </div>
      <a
        href={safeHref(offer.url)}
        className="flex items-center gap-3.5 rounded-[22px] bg-surface p-3 text-text shadow-panel lg:gap-5 lg:rounded-3xl lg:p-4"
      >
        <span
          aria-hidden="true"
          className="flex size-[76px] flex-none items-center justify-center rounded-2xl bg-[linear-gradient(150deg,#0e3b5c,#1f6f8b_60%,#7fc8c2)] text-white lg:h-24 lg:w-[150px] lg:rounded-[18px]"
        >
          <Icon name="play" size={26} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[15px] font-extrabold lg:text-lg">{offer.name}</span>
          <span className="text-[13px] text-text-2 max-lg:hidden">{t('offer.text')}</span>
          <span className="flex items-baseline gap-2 lg:hidden">
            <span className="text-sm font-extrabold text-primary-text">
              {t('amount', { amount: f.number(offer.price) })}
            </span>
            {offer.old_price !== null && (
              <del className="text-[11px] text-text-3">{f.number(offer.old_price)}</del>
            )}
          </span>
        </span>
        <span className="flex flex-none flex-col items-end gap-0.5 max-lg:hidden">
          <span className="text-lg font-extrabold text-primary-text">
            {t('amount', { amount: f.number(offer.price) })}
          </span>
          {offer.old_price !== null && (
            <del className="text-xs text-text-3">{f.number(offer.old_price)}</del>
          )}
        </span>
        <span className={buttonClass('primary', 'max-lg:hidden')}>{t('offer.buy')}</span>
        <span
          aria-hidden="true"
          className="flex size-8 flex-none items-center justify-center rounded-full bg-track text-text-2 lg:hidden"
        >
          <Icon name="chevronEnd" size={15} />
        </span>
      </a>
    </section>
  );
}
