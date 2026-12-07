import { lazy, Suspense } from 'react';
import i18n from '@/lib/i18n';

// The pill, its words and its popup load after the page, never with the panel's first load.
const Bubble = lazy(async () => {
  const [module] = await Promise.all([
    import('./components/RatesBubble'),
    i18n.loadNamespaces(['finance']),
  ]);
  return module;
});

/** The finance header's rates bubble (`PanelDefinition.headerAction`): nothing until it has loaded. */
export function RatesBubble() {
  return (
    <Suspense fallback={null}>
      <Bubble />
    </Suspense>
  );
}
