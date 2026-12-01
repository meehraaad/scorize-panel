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
- nginx serves the worker and manifest with `Cache-Control: no-cache` and the manifest as
  `application/manifest+json`.

## Staging checklist

1. Install on Android Chrome and use Safari’s **Add to Home Screen** on iOS. Launch from the home
   screen, sign in and out, and open a direct panel link.
2. Launch again offline and verify the shell can load and the panel requires a connection for
   private data.
3. With a form open, deploy a second PWA-enabled build. Check that the page does not reload while
   you type, and loads the new build at the next page change or when you come back to the tab.

When rolling back application code after releasing the service worker, publish an image with
`VITE_ENABLE_PWA=true` so installed clients can receive the rollback. Omitting the service worker
file does not remove registrations already in users’ browsers.
