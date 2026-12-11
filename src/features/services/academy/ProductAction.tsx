import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { safeHref } from '@/lib/url';
import type { AcademyProduct } from '../api';
import { SOFT_ACTION } from './parts';
import { useProductLink } from './paths';
import { useBuy } from './useStore';

/**
 * A course's or film's action: watch it when owned (or free), else its page: the panel's own
 * product page, or the main site's while Django doesn't serve it.
 */
export function ProductAction({ product }: { product: AcademyProduct }) {
  const { t } = useTranslation('services');
  const { buy, pending } = useBuy();
  const productLink = useProductLink();
  if (product.owned)
    return (
      <Link
        to={`/services/packages/${String(product.id)}`}
        aria-label={t('store.watchNamed', { title: product.title })}
        className={SOFT_ACTION}
      >
        {t('store.watch')}
      </Link>
    );
  if (product.price === 0)
    return (
      <button
        type="button"
        onClick={() => buy(product)}
        disabled={pending === product.id}
        aria-label={t('store.watchNamed', { title: product.title })}
        className={`${SOFT_ACTION} disabled:opacity-60`}
      >
        {t('store.watch')}
      </button>
    );
  const page = productLink(product.id);
  if (page)
    return (
      <Link
        {...page}
        aria-label={t('store.viewNamed', { title: product.title })}
        className={SOFT_ACTION}
      >
        {t('store.view')}
      </Link>
    );
  return (
    <a
      href={safeHref(product.url)}
      target="_blank"
      rel="noopener"
      aria-label={t('store.viewNamed', { title: product.title })}
      className={SOFT_ACTION}
    >
      {t('store.view')}
    </a>
  );
}
