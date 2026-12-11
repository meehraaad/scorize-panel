import { ON_SERVER } from '@/lib/applicant/onServer';

/** A product's own page in the panel; undefined while Django doesn't serve it (`productPage`). */
export const productPath = (id: number) =>
  ON_SERVER.productPage ? `/services/products/${String(id)}` : undefined;
