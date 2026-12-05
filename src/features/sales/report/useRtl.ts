import { useTranslation } from 'react-i18next';

/** The page's direction, for the chart's drawing. */
export function useRtl() {
  const { i18n } = useTranslation('sales');
  return i18n.dir() === 'rtl';
}
