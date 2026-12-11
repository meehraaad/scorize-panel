import { useLocation, type To } from 'react-router';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { DESKTOP_QUERY, useMediaQuery } from '@/lib/useMediaQuery';

/** What a link to a product's page gets: its address, and that it opened the sheet. */
export interface ProductLink {
  to: To;
  state?: { productSheet: true };
  preventScrollReset?: boolean;
}

/** Marks a sheet this panel opened: closing it goes back rather than adding a step. */
export const openedSheet = (state: unknown) =>
  typeof state === 'object' && state !== null && 'productSheet' in state;

/**
 * A product's page in the panel. Wide: its own page (`/services/products/:id`). Phones and tablets:
 * a full-screen sheet over the academy (`/services?product=<id>`, keeping the tab and shelf).
 * Undefined while Django doesn't serve it (`productPage`).
 */
export function useProductLink() {
  const wide = useMediaQuery(DESKTOP_QUERY);
  const { pathname, search } = useLocation();
  return (id: number): ProductLink | undefined => {
    if (!ON_SERVER.productPage) return undefined;
    if (wide) return { to: `/services/products/${String(id)}` };
    const params = new URLSearchParams(pathname === '/services' ? search : '');
    params.set('product', String(id));
    return {
      to: { pathname: '/services', search: `?${params.toString()}` },
      state: { productSheet: true },
      preventScrollReset: true,
    };
  };
}
