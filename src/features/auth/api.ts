import { ApiError, request } from '@/lib/api/client';
import { AuthCode, OTP_LENGTH } from './codes';

/**
 * Django's session-based login API (user_profile/authentication/views.py), reused as is.
 * Each step stores state in the Django session, so calls must follow the documented order
 * (docs/backend-integration.md).
 */
const AUTH_BASE = '/profile/authentication';

export type FieldErrors = Partial<Record<string, unknown>>;

export interface AuthResult {
  code: AuthCode;
  status: number;
  /** Per-field validation errors (keys = field names). Server text is not shown to users. */
  errors?: FieldErrors;
  /** INVALID_OTP: wrong codes still allowed before OTP_MAX_TRY_EXCEEDED (A14). */
  tries_left?: number;
  /** TOO_MANY_REQUESTS: seconds until this IP, phone or account may try again (A1, A3). */
  retry_after?: number;
  /** OTP_SENT by email: the address it went to, masked ("al•••@gmail.com"). */
  email?: string;
  testOtp?: string;
}

async function post(step: string, body?: object): Promise<AuthResult> {
  const { status, data } = await request(`${AUTH_BASE}/${step}/`, { method: 'POST', body });
  const payload = data as {
    code?: unknown;
    errors?: unknown;
    tries_left?: unknown;
    retry_after?: unknown;
    email?: unknown;
    test_otp?: unknown;
  } | null;
  // Anything without a numeric code (HTML error page, proxy error, CSRF failure) is unexpected.
  if (typeof payload?.code !== 'number') throw new ApiError(status, data);
  const errors =
    payload.errors && typeof payload.errors === 'object'
      ? (payload.errors as FieldErrors)
      : undefined;
  const testOtp =
    import.meta.env.DEV &&
    import.meta.env.VITE_SCORIZE_BUILD_TEST_OTP === 'true' &&
    step === 'send-otp' &&
    payload.code === AuthCode.OTP_SENT &&
    typeof payload.test_otp === 'string' &&
    payload.test_otp.length === OTP_LENGTH &&
    /^[0-9]+$/.test(payload.test_otp)
      ? payload.test_otp
      : undefined;
  return {
    code: payload.code as AuthCode,
    status,
    ...(errors ? { errors } : {}),
    ...(typeof payload.tries_left === 'number' ? { tries_left: payload.tries_left } : {}),
    ...(typeof payload.retry_after === 'number' ? { retry_after: payload.retry_after } : {}),
    ...(typeof payload.email === 'string' ? { email: payload.email } : {}),
    ...(testOtp ? { testOtp } : {}),
  };
}

export type Identifier = { type: 'phone'; value: string } | { type: 'email'; value: string };

export interface RegistrationDetails {
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string;
}

export const authApi = {
  /** Starts a login: answers SEND_OTP (phone), ENTER_PASSWORD (email) or USER_DOES_NOT_EXIST. */
  begin: (identifier: Identifier) =>
    post(
      'begin',
      identifier.type === 'phone'
        ? { phone_number: identifier.value }
        : { email: identifier.value },
    ),
  sendOtp: () => post('send-otp'),
  /** The login code by email instead, for when the SMS doesn't arrive (an account that exists). */
  sendEmailOtp: () => post('send-email-otp'),
  verifyOtp: (otp: string) => post('otp', { otp }),
  password: (password: string) => post('password', { password }),
  preRegister: (details: RegistrationDetails) => post('pre-registration-check', details),
  register: (otp: string, names: Pick<RegistrationDetails, 'first_name' | 'last_name'>) =>
    post('registration', { otp, ...names }),
  beginPasswordReset: () => post('begin-password-reset'),
  resetPassword: (token: string, password: string, passwordConfirmation: string) =>
    post('password-reset', { token, password, password_confirmation: passwordConfirmation }),
};
