import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  detectInstallPlatform,
  isIphoneSafari,
  isInstallSnoozed,
  SNOOZE_DAYS,
  snoozeInstall,
} from './install';

const iphone =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';

describe('isIphoneSafari', () => {
  it('recognizes a Safari tab on iPhone', () => {
    expect(isIphoneSafari(iphone + ' Version/18.6 Mobile/15E148 Safari/604.1')).toBe(true);
  });

  it.each([
    'CriOS/139.0.0.0 Mobile/15E148 Safari/604.1',
    'FxiOS/139.0 Mobile/15E148 Safari/605.1.15',
    'EdgiOS/139.0.0.0 Version/18.6 Mobile/15E148 Safari/604.1',
    'Mobile/15E148',
    'Version/18.6 Mobile/15E148 Safari/604.1 Instagram 392.0',
  ])('uses the handoff for %s', (product) => {
    expect(isIphoneSafari(iphone + ' ' + product)).toBe(false);
  });
});

describe('detectInstallPlatform', () => {
  it('offers on phones only, and never inside the installed app', () => {
    const safari = iphone + ' Version/18.6 Mobile/15E148 Safari/604.1';
    const android =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/139.0.0.0 Mobile Safari/537.36';
    expect(detectInstallPlatform(android, false)).toBe('android');
    expect(detectInstallPlatform(safari, false)).toBe('iphone-safari');
    expect(detectInstallPlatform(iphone + ' CriOS/139.0.0.0 Mobile/15E148', false)).toBe(
      'iphone-other',
    );
    expect(
      detectInstallPlatform('Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0', false),
    ).toBeNull();
    expect(detectInstallPlatform(android, true)).toBeNull();
  });
});

describe('the 14-day snooze', () => {
  beforeEach(() => localStorage.clear());

  it('lasts 14 days', () => {
    const now = Date.UTC(2026, 11, 7);
    snoozeInstall(now);
    expect(isInstallSnoozed(now + (SNOOZE_DAYS * 24 - 1) * 3_600_000)).toBe(true);
    expect(isInstallSnoozed(now + SNOOZE_DAYS * 24 * 3_600_000 + 1)).toBe(false);
  });

  it('never snoozes when storage is blocked', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(isInstallSnoozed()).toBe(false);
    spy.mockRestore();
  });
});
