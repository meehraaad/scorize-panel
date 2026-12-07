import { lazy, Suspense } from 'react';
import { installPlatform } from './install';

const InstallPrompt = installPlatform ? lazy(() => import('./InstallPrompt')) : null;

/**
 * Loaded lazily by WorkspaceLayout in PWA builds: works out whether this browser can get the install
 * offer and only then loads the sheet, so desktops download this small check and nothing more.
 */
export default function InstallGate() {
  if (!InstallPrompt || !installPlatform) return null;
  return (
    <Suspense fallback={null}>
      <InstallPrompt platform={installPlatform} />
    </Suspense>
  );
}
