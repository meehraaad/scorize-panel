/**
 * Shortcuts for test accounts on build.scorize.com, only in the dev server (`pnpm dev` with
 * VITE_SCORIZE_BUILD_TEST_OTP=true in .env.local). A built bundle never has them: `import.meta.env.DEV`
 * is false there. Django gives the code back only for emails ending in TEST_EMAIL_DOMAIN on build
 * (shamrad/lang user_profile/authentication/build_otp.py).
 */
export const TEST_EMAIL_DOMAIN = '@build-otp.invalid';

/** Read on every call (not once at import), so tests can switch it with vi.stubEnv. */
export function buildTestAccounts(): boolean {
  return import.meta.env.DEV && import.meta.env.VITE_SCORIZE_BUILD_TEST_OTP === 'true';
}

/** A fresh number in 0900…, a range no real operator hands out. */
export function newTestPhone(): string {
  return `0900${String(Math.floor(Math.random() * 10_000_000)).padStart(7, '0')}`;
}

export function isTestPhone(phone: string): boolean {
  return /^0900\d{7}$/.test(phone);
}

export function testEmail(phone: string): string {
  return `test-${phone}${TEST_EMAIL_DOMAIN}`;
}
