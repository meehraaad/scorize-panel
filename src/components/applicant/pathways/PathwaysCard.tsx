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

/**
 * The pathway finder on the home («مسیر»): the same banner as «مسیر مهاجرت» (start, carry on,
 * the last result), its questions opening over the home.
 */
export function PathwaysCard() {
  return (
    // The banner's shape while it loads. Not `Bone`: importing Skeleton here splits the first load
    // into dozens of small chunks (+15 KB gzip, 2026-12-08).
    <Suspense
      fallback={
        <span
          aria-hidden="true"
          className="block min-h-[12.25rem] animate-pulse rounded-[1.625rem] bg-track lg:min-h-[16.25rem] lg:rounded-[2rem]"
        />
      }
    >
      <FinderHome />
    </Suspense>
  );
}
