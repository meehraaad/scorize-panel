# PWA

Scorize can be installed from Android Chrome or added to the home screen from iOS Safari. The
manifest uses relative URLs so the same app assets work both at `/panel/` and at the root of
`panel.scorize.com`. The Docker build enables the service worker by default.

## Preview

```sh
VITE_ENABLE_PWA=true pnpm build
pnpm preview
```

The local preview uses `/panel/`. Set `PANEL_BASE=/` for both commands to preview the production
layout. Service workers require HTTPS or localhost. See [deployment](../deploy/README.md) for
the production image.

## Behavior

- Workbox precaches the app shell and static build assets. Sign-in and private data require a
  connection to Django. No API responses are cached by the service worker.
- The worker leaves Django proxy routes out of the app-shell navigation fallback, including when
  the worker is scoped to the root of the panel domain.
- A new build loads by itself, without a banner (`src/pwa/AutoUpdate.tsx`): the worker checks for
  one when the tab comes back to the front and every 10 minutes; once it is installed, the page
  switches to it when the tab comes back to the front or at the next page change, never while a
  save or upload is running, and at most once a minute.
- The offer to add the panel to the home screen (`src/pwa/InstallPrompt.tsx`) shows on phones
  only, never on desktop or in the installed app. `WorkspaceLayout` loads `InstallGate` for a
  logged-in user in PWA builds; the gate loads the sheet only on a phone that can install. It opens
  1.5 s after a panel page is on screen (`PanelLayout` counts itself in through `markPanelOpen`,
  `src/pwa/panelOpen.ts`), so never over login, `/start`, `/choose` or the new-hire form, and waits
  while any other popup is open. Android Chrome's install event is kept from the app's start
  (`captureInstallPrompt.ts`, it often comes before login); with it the sheet's «نصب اسکورایز» opens
  Chrome's own install dialog, once per event. Without it (Firefox, in-app browsers, Chrome's own
  cool-down) the sheet shows the ⋮ menu steps instead of a button that can't work. iPhone Safari
  gets the Share → Add to Home Screen steps; other iPhone browsers a link to open in Safari. Any
  close hides it for 14 days on that device (`localStorage` `scorize.pwaInstallSnoozedUntil`). Its
  band shows `src/pwa/images/band.webp` (`src/pwa/PROMPTS.md`).
- nginx serves the worker and manifest with `Cache-Control: no-cache` and the manifest as
  `application/manifest+json`.

## Staging checklist

1. Install on Android Chrome and use Safari’s **Add to Home Screen** on iOS. Launch from the home
   screen, sign in and out, and open a direct panel link.
2. Launch again offline and verify the shell can load and the panel requires a connection for
   private data.
3. With a form open, deploy a second PWA-enabled build. Check that the page does not reload while
   you type, and loads the new build at the next page change or when you come back to the tab.

build.scorize.com builds with `VITE_ENABLE_PWA=false` and `VITE_PWA_SELF_DESTROY=true` (lang
`deploy/test-server/docker-compose.yml`): no worker is registered, and `sw.js` is one that
unregisters itself and deletes its caches, so browsers that installed the old worker get a plain
refresh there. Production never sets `VITE_PWA_SELF_DESTROY`.

When rolling back application code after releasing the service worker, publish an image with
`VITE_ENABLE_PWA=true` so installed clients can receive the rollback. Omitting the service worker
file does not remove registrations already in users’ browsers.
