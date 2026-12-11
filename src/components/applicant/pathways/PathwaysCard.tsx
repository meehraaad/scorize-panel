import { lazy, Suspense } from 'react';

import i18n from '@/lib/i18n';

// The banner, its questions and the finder's dictionary load with their own chunk, not the home's.
const FinderHome = lazy(async () => {
  const [module] = await Promise.all([
    import('@/components/applicant/pathways/FinderHome'),
    i18n.loadNamespaces(['pathways']),
  ]);
  return { default: module.FinderHome };
});
// The same chunk: the story's other half under the banner.
const FinderDetails = lazy(async () => {
  const [module] = await Promise.all([
    import('@/components/applicant/pathways/FinderHome'),
    i18n.loadNamespaces(['pathways']),
  ]);
  return { default: module.FinderDetails };
});

/**
 * The pathway finder on the home («مسیر»): the same banner as «مسیر مهاجرت» (start, carry on,
 * the last result), its questions opening over the home.
 */
export function PathwaysCard({ bare = false }: { bare?: boolean }) {
  return (
    // The banner's shape while it loads. Not `Bone`: importing Skeleton here splits the first load
    // into dozens of small chunks (+15 KB gzip, 2026-12-08).
    <Suspense
      fallback={
        <span
          aria-hidden="true"
          className={`block animate-pulse rounded-[1.625rem] bg-track lg:rounded-[2rem] ${bare ? 'min-h-(--story-banner-height)' : 'min-h-[12.25rem] lg:min-h-[16.25rem]'}`}
        />
      }
    >
      <FinderHome bare={bare} />
    </Suspense>
  );
}

/** The finder's story on the home, its other half: the countries it checks, or the last result. */
export function PathwaysDetails() {
  return (
    <Suspense
      fallback={
        <span
          aria-hidden="true"
          className="block h-(--story-wheel-height) animate-pulse rounded-[1.625rem] bg-on-primary/10 lg:mx-11 lg:mb-(--story-banner-pad)"
        />
      }
    >
      <FinderDetails />
    </Suspense>
  );
}
