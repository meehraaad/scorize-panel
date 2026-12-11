import { useTranslation } from 'react-i18next';
import { useFormat } from '@/lib/i18n/useFormat';
import type { AcademyProduct } from '../api';

/** «ویدیو», «دوره · ۴ جلسه» or «دوره». */
export function useKind() {
  const { t } = useTranslation('services');
  const f = useFormat();
  return (product: Pick<AcademyProduct, 'kind' | 'lessons'>) =>
    product.kind === 'video'
      ? t('store.kind.video')
      : product.lessons > 1
        ? t('store.kind.lessons', { n: f.number(product.lessons) })
        : t('store.kind.course');
}
