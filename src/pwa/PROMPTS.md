# Artwork for the install offer («اسکورایز را به صفحهٔ اصلی اضافه کنید»)

The dark band at the top of `InstallPrompt` can show one picture behind the real Scorize icon and
the home-screen slots. It is used as soon as `images/band.webp` exists, with no code change.
Until then, the band is drawn in CSS with the same plum and gold.

## File

| File               | What it shows                                                           |
| ------------------ | ----------------------------------------------------------------------- |
| `images/band.webp` | An abstract dark plum and gold backdrop, like a blurred phone wallpaper |

- **Size:** generate at 1536×1024. The band crops its centre to about 3.5:1, so keep the
  interest in the middle horizontal strip and nothing important near the top or bottom.
- **Convert:** `cwebp -q 80 -resize 1200 0 band.png -o images/band.webp` (`pacman -S libwebp`).
  Aim for under 60 KB.
- **No text, no icons, no logos, no phone.** The app's real icon and the slots are drawn on
  top of it in HTML, and image models get Persian and the logo wrong.
- The same picture is used in light and dark mode: the band is always dark.

## Prompt

```
Abstract premium background artwork, wide landscape, 1536×1024. A very dark aubergine base
(#14060f) with soft, out-of-focus pools of light: a deep wine-magenta glow (#96165c) upper
right, a muted plum-violet haze (#481660) upper left, and a warm antique-gold glow (#d4a65c)
low on the left, like a phone's home-screen wallpaper seen through frosted glass. Fine
film-grain texture, gentle silky gradients, a few faint thin gold light-streaks curving
across the middle third. The centre band stays calm and fairly dark so white icons placed on
it stay readable. Luxurious, quiet, editorial. No text, no letters, no numbers, no logos, no
icons, no devices, no people, no hard edges, no geometric shapes, no glossy 3D objects.
```
