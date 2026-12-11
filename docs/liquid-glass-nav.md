# Liquid glass on the phone tabs (prototype)

The phone's bottom tabs (`src/app/layouts/BottomTabs.tsx`) are CSS frosted glass (`glass-bar`). On
capable phones the selected tab's pill now travels as a glass lens from Liquid Glass UI
(liquidglass.onemorethink.dev, MIT, source github.com/bilalgursen/liquid-glass), vendored in
`src/vendor/liquid-glass/` (`GlassLens` with its engine and DOM snapshot; local changes marked `PANEL`).

## How the library draws

One WebGL2 canvas renders every glass surface and copies it into each glass's 2D canvas. To bend
the page, "clear" glass first repaints the page behind it into a canvas in JavaScript
(`dom-snapshot.ts`: walks the DOM, reads computed styles, draws text and boxes), uploads it as a
texture and shades it. It sleeps when nothing moves.

## What was measured (2026-12-11)

Headless Chromium, Pixel 7 profile, the applicant home with the test mocks, a steady 600 px/s
scroll for 4 s; three runs, medians. GPU is software (SwiftShader), so GPU-side numbers are
pessimistic; the DOM repaint is CPU and real.

| Variant                     | CPU       | Scroll fps | Main thread busy | Texture uploads/s |
| --------------------------- | --------- | ---------- | ---------------- | ----------------- |
| CSS frosted bar (today)     | 6x slower | 57         | 21–25%           | 0                 |
| Selected-tab lens (shipped) | 6x slower | 57         | 27%              | 0                 |
| Whole bar of clear glass    | 1x        | 10         | 100%             | 11                |
| Whole bar of clear glass    | 6x slower | 7.5        | 100%             | 8                 |

- The JS repaint of the page under the bar alone costs 0.8 ms (1x) to 5.6 ms median / 14 ms p90
  (6x) per frame, before the upload and shading. A fixed bar over a scrolling page needs it on
  every scroll frame, so the whole-bar variant is not viable on any phone.
- The lens refracts only the bar's own icons, which don't move while the page scrolls: it does no
  work at all during a scroll, and about half a second of drawing when the tab changes.

## The bar itself (2026-12-12)

On capable devices the whole bar is Apple-style glass in CSS (`liquid-bar`: a light 6px blur, much
more saturation, a faint tint, a sheen and light along the rim) and, in Chromium, a lens edge:
`liquid-bar-refract` adds `backdrop-filter: url(#nav-liquid)`, an SVG `feDisplacementMap` whose map
(`lib/glass/refraction.ts`) is drawn once per bar size and pushes the page inwards along the rim. The
browser's compositor does this, not JavaScript: scrolling measured the same as the frosted bar (55–57
fps at 6x CPU, no extra GPU-process time). Safari and Firefox get the CSS glass without the edge.
The selected tab's pill now covers the whole tab (icon and label), and the WebGL lens carries it
between tabs; its colour is the opaque `--lens` token, since the lens reads its colour from it.

## Gate and fallback

`lib/glass/capable.ts`: WebGL2, no reduced motion or transparency, no Data Saver, at least 4 GB
memory where the browser reports it and at least 4 cores. Everywhere else the same pill simply
jumps, as before, and the lens's ~38 KB gzip chunk is never loaded. `localStorage['scorize.glassNav']`
= `on` / `off` forces it for testing.

The library's own inline `<style>` is left out (the CSP allows no inline styles); the one rule the
lens needs is in `styles/index.css`.
