/**
 * The edge of Apple-style glass: a displacement map for a capsule `w`×`h` (CSS px) whose pixels
 * near the rim push the backdrop inwards, more the closer they are to the edge, as a thick lens
 * would. Red is x, green is y, 128 is no shift. Read by the `#nav-liquid` SVG filter that
 * `backdrop-filter: url(#nav-liquid)` applies (Chromium only); drawn once per size.
 */
export function capsuleDisplacementMap(w: number, h: number, band = 16): string {
  const canvas = document.createElement('canvas');
  const width = Math.max(1, Math.round(w));
  const height = Math.max(1, Math.round(h));
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const image = ctx.createImageData(width, height);
  const r = height / 2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Nearest point on the capsule's spine, and the outward normal from it.
      const px = x + 0.5;
      const py = y + 0.5;
      const cx = Math.min(Math.max(px, r), width - r);
      let nx = px - cx;
      let ny = py - r;
      const len = Math.hypot(nx, ny) || 1;
      nx /= len;
      ny /= len;
      const fromEdge = r - len; // px inside the rim
      const t = fromEdge >= band || fromEdge < 0 ? 0 : (1 - fromEdge / band) ** 2;
      const i = (y * width + x) * 4;
      image.data[i] = 128 - nx * t * 127;
      image.data[i + 1] = 128 - ny * t * 127;
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
