/**
 * Makes photos lighter before they are uploaded: a phone photo of a receipt is 3–8 MB, and 300 KB
 * reads just as well. Loaded only when a FormData holds a big JPEG or PNG (`client.ts`), so it is
 * not in the entry chunk.
 *
 * - The long side is cut to MAX_SIDE (an A4 page at about 220 dpi: passports, transcripts and
 *   small print stay sharp) and the picture is saved as a JPEG at QUALITY.
 * - Saving again drops the photo's metadata, so its location (GPS) and camera don't reach the server.
 * - Transparent PNG areas become white, not black.
 * - When it can't be read here (an old browser, a broken file) or wouldn't get much smaller, the
 *   original file goes as it is: the server checks every file's real type either way.
 * - PDFs, Office files and sound are never touched.
 */

export const MAX_SIDE = 2560;
export const QUALITY = 0.85;
/** Smaller than this share of the original, or the original is kept. */
const WORTH_IT = 0.9;

function jpegName(name: string) {
  const dot = name.lastIndexOf('.');
  return `${dot > 0 ? name.slice(0, dot) : name || 'image'}.jpg`;
}

function toJpeg(canvas: HTMLCanvasElement) {
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', QUALITY);
  });
}

/** The photo as a lighter JPEG, or the same file when that doesn't help. */
export async function shrinkImage(file: File): Promise<File> {
  if (typeof createImageBitmap !== 'function') return file;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await toJpeg(canvas);
    if (!blob || blob.size >= file.size * WORTH_IT) return file;
    return new File([blob], jpegName(file.name), {
      type: 'image/jpeg',
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}

/** The same form with each big photo made lighter; every other field and file as it was. */
export async function shrinkImages(
  body: FormData,
  worthShrinking: (value: FormDataEntryValue) => value is File,
): Promise<FormData> {
  const lighter = new FormData();
  for (const [key, value] of body.entries()) {
    lighter.append(key, worthShrinking(value) ? await shrinkImage(value) : value);
  }
  return lighter;
}
