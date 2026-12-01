import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_SIDE, shrinkImage, shrinkImages } from './shrinkImages';

const photo = (size: number, name = 'receipt.png', type = 'image/png') =>
  new File([new Uint8Array(size)], name, { type });

/** A browser that decodes a 4000×3000 photo and saves the canvas as a JPEG of `jpegBytes`. */
function fakeBrowser(jpegBytes: number) {
  const drawn: number[][] = [];
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(() => Promise.resolve({ width: 4000, height: 3000, close: vi.fn() })),
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        fillRect: vi.fn(),
        drawImage: (_image: unknown, ...box: number[]) => drawn.push(box),
      }) as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) => {
    done(new Blob([new Uint8Array(jpegBytes)], { type: type ?? '' }));
  });
  return drawn;
}

describe('shrinkImage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('cuts the long side and saves a JPEG', async () => {
    const drawn = fakeBrowser(300_000);
    const lighter = await shrinkImage(photo(5_000_000, 'scan.final.PNG'));
    expect(drawn).toEqual([[0, 0, MAX_SIDE, 1920]]);
    expect(lighter.name).toBe('scan.final.jpg');
    expect(lighter.type).toBe('image/jpeg');
    expect(lighter.size).toBe(300_000);
  });

  it('keeps the original when it would not get much smaller', async () => {
    fakeBrowser(980_000);
    const original = photo(1_000_000);
    expect(await shrinkImage(original)).toBe(original);
  });

  it('keeps the original when the browser cannot read it', async () => {
    const original = photo(1_000_000);
    vi.stubGlobal('createImageBitmap', undefined);
    expect(await shrinkImage(original)).toBe(original);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.reject(new Error('broken'))),
    );
    expect(await shrinkImage(original)).toBe(original);
  });
});

describe('shrinkImages', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('changes only the photos it is told to and keeps every other field', async () => {
    fakeBrowser(200_000);
    const pdf = new File(['%PDF'], 'contract.pdf', { type: 'application/pdf' });
    const form = new FormData();
    form.append('type', 'passport');
    form.append('file', photo(4_000_000, 'passport.jpg', 'image/jpeg'));
    form.append('scan', pdf);
    const sent = await shrinkImages(
      form,
      (value): value is File => value instanceof File && value.type.startsWith('image/'),
    );
    expect(sent.get('type')).toBe('passport');
    expect((sent.get('file') as File).size).toBe(200_000);
    expect((sent.get('scan') as File).name).toBe('contract.pdf');
  });
});
