import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';
import { FilterTabs } from '@/components/ui/Filters';
import { Icon } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import { idParam } from '@/lib/router/lazyPage';
import { useSearchParams } from '@/lib/router/searchParams';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { MineTab } from './academy/MineTab';
import { mineCount, mineOf, shelfOf } from './academy/model';
import { StoreNight } from './academy/StoreNight';
import { StoreTab } from './academy/StoreTab';
import { useStore } from './academy/useStore';

/** A product over the academy on phones (its code comes with the product page's). */
const ProductSheet = lazy(() =>
  import('./ProductPage').then((module) => ({ default: module.ProductSheet })),
);

const TABS = ['store', 'mine'] as const;
type Tab = (typeof TABS)[number];

/**
 * «آکادمی»: the store («ویترین») and what the person bought («خریدهای من», `?tab=mine`). Wide: the
 * title, the wallet and the tabs in one row. Phones: the store opens on its night top (title, tabs,
 * stories); «خریدهای من» and a single shelf keep the plain title. Open with or without a contract.
 * Design: canvas «آکادمی v2» (AcademyV2Desktop, AcademyStore, AcademyMine).
 */
export default function ServicesPage() {
  const { t } = useTranslation('services');
  const f = useFormat();
  const wide = useMediaQuery(DESKTOP_QUERY);
  const [search, setSearch] = useSearchParams();
  const tab: Tab = search.get('tab') === 'mine' ? 'mine' : 'store';
  const store = useStore();
  const count = mineCount(mineOf(store.services, store.offers));
  const night = !wide && tab === 'store' && shelfOf(search.get('shelf')) === 'all';
  useDocumentTitle(t('title'));
  const product = idParam(search.get('product') ?? undefined);
  // Wide, a product has its own page; phones open it over the academy.
  const sheet =
    product === null ? null : wide ? (
      <Navigate to={`/services/products/${String(product)}`} replace />
    ) : (
      <Suspense fallback={null}>
        <ProductSheet id={product} />
      </Suspense>
    );

  const pick = (next: Tab) =>
    setSearch(next === 'mine' ? { tab: 'mine' } : {}, { replace: true, preventScrollReset: true });

  const tabs = (
    <div className={wide ? 'w-[340px] max-w-full' : ''}>
      <FilterTabs
        label={t('tabs')}
        look="segmented"
        stretch
        tone={night ? 'night' : 'plain'}
        value={tab}
        onChange={pick}
        options={TABS.map((id) => ({
          value: id,
          label: t(`tab.${id}`),
          ...(id === 'mine' && count > 0 && { badge: f.number(count) }),
        }))}
      />
    </div>
  );
  const title = (
    <h1 className="m-0 font-display text-[30px] leading-[1.5] font-bold lg:text-[40px]">
      {t('title')}
    </h1>
  );

  if (night)
    return (
      <div className="flex flex-col">
        <StoreNight
          header={
            <>
              <div className="flex h-[52px] items-center">{title}</div>
              {tabs}
            </>
          }
          onLanguage={() =>
            document.getElementById('store-language')?.scrollIntoView({ behavior: 'smooth' })
          }
        />
        <StoreTab wide={false} />
        {sheet}
      </div>
    );

  return (
    <div className="flex flex-col gap-3.5 lg:gap-7">
      <div className="flex flex-col gap-3.5 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-4 lg:pt-3">
        <div className="flex h-[52px] items-center lg:h-auto">{title}</div>
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
          {wide && store.services.credit > 0 && (
            <button
              type="button"
              onClick={() => pick('mine')}
              className="flex h-[50px] items-center gap-2.5 rounded-[14px] bg-surface px-[18px] text-text shadow-[0_1px_2px_rgb(36_22_31/0.06)]"
            >
              <Icon name="card" size={20} className="text-academy-wine" />
              <span className="flex flex-col leading-[1.35]">
                <span className="text-caption text-text-2">{t('credit')}</span>
                <span className="text-[15px] font-bold tabular-nums">
                  {f.number(store.services.credit)}{' '}
                  <span className="text-caption font-normal text-text-2">{t('store.toman')}</span>
                </span>
              </span>
            </button>
          )}
          {tabs}
        </div>
      </div>
      {tab === 'mine' ? <MineTab wide={wide} /> : <StoreTab wide={wide} />}
      {sheet}
    </div>
  );
}
