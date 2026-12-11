/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  /** "true" turns on the service worker (offline cache, install, update prompt). */
  readonly VITE_ENABLE_PWA?: string;
  /** Set by vite.config.ts at build time: tells one build's saved cache from another's. */
  readonly VITE_APP_BUILD?: string;
  /** "true" keeps the assessment preview pages in a build (the test server only). */
  readonly VITE_ASSESSMENT_PREVIEW?: string;
  /** Comma-separated `ON_SERVER` entries this build turns on (the test server only). */
  readonly VITE_SERVER_FEATURES?: string;
  /** Dev only: "true" adds test-account shortcuts against build.scorize.com (features/auth/buildTest.ts). */
  readonly VITE_SCORIZE_BUILD_TEST_OTP?: string;
  /** Dev only: "true" serves the API from src/mocks (MSW) instead of Django. */
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
