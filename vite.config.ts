import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { type Connect, defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { routeStyles } from './scripts/styles/routeStyles.ts';

// Where the panel is served, with its trailing slash. `/panel/` on the same domain as Django (local
// dev, the test server); `/` on panel.scorize.com, whose nginx also proxies /api to Django, so the
// session cookie and CSRF token work without CORS either way. The image's PANEL_BASE build arg sets it.
const BASE = (process.env.PANEL_BASE || '/panel/').replace(/\/?$/, '/');

// `/panel` (no trailing slash) would otherwise get Vite's "did you mean /panel/?" page.
const redirectBareBase = (): Plugin => {
  const bare = BASE.slice(0, -1);
  const redirect: Connect.NextHandleFunction = (req, res, next) => {
    const [path, query] = (req.url ?? '').split(/\?(.*)/s);
    if (!bare || path !== bare) {
      next();
      return;
    }
    res.writeHead(301, { Location: query ? `${BASE}?${query}` : BASE }).end();
  };
  return {
    name: 'redirect-bare-base',
    configureServer: (server) => void server.middlewares.use(redirect),
    configurePreviewServer: (server) => void server.middlewares.use(redirect),
  };
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backend = env.SCORIZE_BACKEND_URL || 'http://127.0.0.1:8000';

  return {
    base: BASE,
    plugins: [
      redirectBareBase(),
      react(),
      routeStyles(fileURLToPath(new URL('.', import.meta.url))),
      tailwindcss(),
      VitePWA({
        // Enabled by the Docker build. Local builds can opt in for preview (docs/PWA.md).
        // VITE_PWA_SELF_DESTROY (build.scorize.com only, with VITE_ENABLE_PWA off): sw.js is a worker
        // that removes itself and its caches from browsers that still have the old one, so a plain
        // refresh shows the latest deploy there. Never set in production.
        disable: env.VITE_ENABLE_PWA !== 'true' && env.VITE_PWA_SELF_DESTROY !== 'true',
        selfDestroying: env.VITE_PWA_SELF_DESTROY === 'true',
        // The page decides when to switch to a new worker (src/pwa/AutoUpdate.tsx): never mid-typing.
        registerType: 'prompt',
        injectRegister: false,
        manifest: false, // public/manifest.webmanifest is the source of truth
        workbox: {
          navigateFallback: `${BASE}index.html`,
          // On the dedicated panel domain the worker's scope is /, including Django proxy paths.
          navigateFallbackDenylist: [/^\/(?:api|profile|static|media|admin)(?:[/?]|$)/],
          globPatterns: ['**/*.{js,css,html,woff2,svg,png}'],
          // Rare font subsets (math, symbols) load on demand instead of on install.
          globIgnores: ['**/*-{math,symbols}-*.woff2'],
        },
      }),
    ],
    define: {
      // Changes with every build: a cache saved by an older build is discarded (src/lib/api/persist.ts).
      'import.meta.env.VITE_APP_BUILD': JSON.stringify(Date.now().toString(36)),
    },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      // Everything that is not the panel goes to the local Django server (scorize repo).
      proxy: Object.fromEntries(
        ['/api', '/profile', '/static', '/media', '/admin'].map((path) => [
          path,
          { target: backend, changeOrigin: false },
        ]),
      ),
    },
    build: {
      target: 'es2022',
      sourcemap: 'hidden',
      // Warn in review if a dependency bloats the first load (react-dom alone is ~190 kB raw).
      chunkSizeWarningLimit: 250,
      rolldownOptions: {
        output: {
          // Libraries change rarely, app code changes every deploy: separate chunks keep the
          // library chunks cached in users' browsers across deploys.
          codeSplitting: {
            groups: [
              { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
              {
                name: 'board-drag',
                test: /node_modules[\\/]@dnd-kit[\\/]/,
                priority: 20,
                includeDependenciesRecursively: false,
              },
              // Only the libraries every page needs (the shell): any other library (a QR code,
              // a chart) loads with the page that uses it, never on the first load.
              {
                name: 'vendor',
                test: /node_modules[\\/](@tanstack[\\/]|i18next|react-i18next|react-router)/,
              },
            ],
          },
        },
      },
    },
  };
});
