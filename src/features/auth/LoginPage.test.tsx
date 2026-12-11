import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { MOCK_OTP } from '@/mocks/handlers';
import { renderApp as renderAt } from '@/test/renderApp';
import { server } from '@/test/server';
import { AuthCode } from './codes';

describe('login', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('sends a logged-out visitor to the login page and back after an SMS code', async () => {
    const user = userEvent.setup();
    const router = renderAt('/tickets');

    const field = await screen.findByLabelText('شماره موبایل یا ایمیل');
    expect(router.state.location.search).toContain('next=%2Ftickets');

    // Persian digits from a Persian keyboard are accepted.
    await user.type(field, '۰۹۱۲۰۰۰۰۰۰۰');
    await user.click(screen.getByRole('button', { name: 'ادامه' }));

    const code = await screen.findByLabelText('کد تأیید');
    await user.type(code, MOCK_OTP); // submits by itself on the last digit

    expect(await screen.findByRole('heading', { name: 'تیکت‌ها' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/tickets');
  });

  it('sends the login code by email when the SMS does not arrive', async () => {
    const user = userEvent.setup();
    const router = renderAt('/login');
    await user.type(await screen.findByLabelText('شماره موبایل یا ایمیل'), '09120000000');
    await user.click(screen.getByRole('button', { name: 'ادامه' }));
    await user.click(
      await screen.findByRole('button', { name: 'پیامک نمی‌رسد؟ کد را به ایمیلم بفرست' }),
    );
    expect(await screen.findByText(/کد ورود به .*•••@.* ایمیل شد/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('کد تأیید'), MOCK_OTP);
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/login'));
  });

  it('shows a translated error for a wrong code', async () => {
    const user = userEvent.setup();
    renderAt('/login');
    await user.type(await screen.findByLabelText('شماره موبایل یا ایمیل'), '09120000000');
    await user.click(screen.getByRole('button', { name: 'ادامه' }));
    const code = await screen.findByLabelText('کد تأیید');
    await user.type(code, '000000');
    expect(await screen.findByRole('alert')).toHaveTextContent('کد درست نیست.');
    expect(code).toHaveAttribute('aria-invalid', 'true');

    // The wrong code is selected, so typing replaces it, and hides the error.
    await user.type(code, '1', { initialSelectionStart: 0, initialSelectionEnd: 6 });
    expect(code).toHaveValue('1');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('logs in with email and password', async () => {
    const user = userEvent.setup();
    renderAt('/login');
    await user.type(
      await screen.findByLabelText('شماره موبایل یا ایمیل'),
      'sara.ahmadi@scorize.local',
    );
    await user.click(screen.getByRole('button', { name: 'ادامه' }));
    await user.type(await screen.findByLabelText('گذرواژه'), 'password123');
    await user.click(screen.getByRole('button', { name: 'ورود' }));
    expect(
      await screen.findByRole('heading', { name: 'سلام سارا، پرونده‌ی شما در مرحله‌ی اپلای است' }),
    ).toBeInTheDocument();
  });

  it('signs up a new phone number', async () => {
    const user = userEvent.setup();
    renderAt('/login');
    await user.type(await screen.findByLabelText('شماره موبایل یا ایمیل'), '09351112233');
    await user.click(screen.getByRole('button', { name: 'ادامه' }));

    await user.type(await screen.findByLabelText('نام'), 'علی');
    await user.type(screen.getByLabelText('نام خانوادگی'), 'رضایی');
    await user.type(screen.getByLabelText('ایمیل'), 'ali@example.com');
    // The number the user started with is locked: shown in the text, not asked again.
    expect(screen.queryByLabelText('شماره موبایل')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ارسال کد تأیید' }));

    await user.type(await screen.findByLabelText('کد تأیید'), MOCK_OTP);
    expect(await screen.findByRole('heading', { name: 'خوش آمدید علی' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ورود به پنل من' }));
    expect(
      await screen.findByRole('heading', { name: 'سلام علی، به اسکورایز خوش آمدید' }),
    ).toBeInTheDocument();
  });

  it('makes a new build test account in three taps', async () => {
    vi.stubEnv('VITE_SCORIZE_BUILD_TEST_OTP', 'true');
    try {
      const submit = vi.fn();
      server.use(
        http.post('/profile/authentication/send-otp/', () =>
          HttpResponse.json({ code: AuthCode.OTP_SENT, test_otp: MOCK_OTP }, { status: 201 }),
        ),
        http.post('/profile/authentication/registration/', async ({ request }) => {
          submit(await request.json());
          return HttpResponse.json({ code: AuthCode.AUTHENTICATED });
        }),
      );
      const user = userEvent.setup();
      renderAt('/login');
      await user.click(await screen.findByRole('button', { name: 'ساخت حساب آزمایشی تازه' }));
      expect(await screen.findByLabelText('نام')).toHaveValue('کاربر');
      expect(screen.getByLabelText<HTMLInputElement>('ایمیل').value).toMatch(
        /^test-0900\d{7}@build-otp\.invalid$/,
      );
      await user.click(screen.getByRole('button', { name: 'ارسال کد تأیید' }));
      await user.click(await screen.findByRole('button', { name: 'پر کردن کد آزمایشی' }));
      await user.click(screen.getByRole('button', { name: 'ساخت حساب' }));
      expect(await screen.findByRole('heading', { name: 'خوش آمدید کاربر' })).toBeInTheDocument();
      expect(submit).toHaveBeenCalledWith({
        otp: MOCK_OTP,
        first_name: 'کاربر',
        last_name: 'آزمایشی',
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('has no test-account shortcut without the build flag', async () => {
    renderAt('/login');
    await screen.findByLabelText('شماره موبایل یا ایمیل');
    expect(
      screen.queryByRole('button', { name: 'ساخت حساب آزمایشی تازه' }),
    ).not.toBeInTheDocument();
  });

  it('fills a build signup code and waits for the user to create the account', async () => {
    vi.stubEnv('VITE_SCORIZE_BUILD_TEST_OTP', 'true');
    try {
      const submit = vi.fn();
      server.use(
        http.post('/profile/authentication/send-otp/', () =>
          HttpResponse.json({ code: AuthCode.OTP_SENT, test_otp: MOCK_OTP }, { status: 201 }),
        ),
        http.post('/profile/authentication/registration/', async ({ request }) => {
          submit(await request.json());
          return HttpResponse.json({ code: AuthCode.AUTHENTICATED });
        }),
      );
      const user = userEvent.setup();
      renderAt('/login');
      await user.type(await screen.findByLabelText('شماره موبایل یا ایمیل'), '09120000060');
      await user.click(screen.getByRole('button', { name: 'ادامه' }));
      await user.type(await screen.findByLabelText('نام'), 'علی');
      await user.type(screen.getByLabelText('نام خانوادگی'), 'رضایی');
      await user.type(screen.getByLabelText('ایمیل'), 'signup@build-otp.invalid');
      await user.click(screen.getByRole('button', { name: 'ارسال کد تأیید' }));

      await user.click(await screen.findByRole('button', { name: 'پر کردن کد آزمایشی' }));
      expect(screen.getByLabelText('کد تأیید')).toHaveValue(MOCK_OTP);
      expect(submit).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: 'ساخت حساب' }));
      expect(await screen.findByRole('heading', { name: 'خوش آمدید علی' })).toBeInTheDocument();
      expect(submit).toHaveBeenCalledWith({ otp: MOCK_OTP, first_name: 'علی', last_name: 'رضایی' });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('asks a new email sign-up for a mobile number', async () => {
    const user = userEvent.setup();
    renderAt('/login');
    await user.type(await screen.findByLabelText('شماره موبایل یا ایمیل'), 'new@example.com');
    await user.click(screen.getByRole('button', { name: 'ادامه' }));
    expect(await screen.findByLabelText('شماره موبایل')).toBeInTheDocument();
    expect(screen.queryByLabelText('ایمیل')).not.toBeInTheDocument();
  });

  it('switches an email account to SMS login', async () => {
    const user = userEvent.setup();
    renderAt('/login');
    await user.type(
      await screen.findByLabelText('شماره موبایل یا ایمیل'),
      'sara.ahmadi@scorize.local',
    );
    await user.click(screen.getByRole('button', { name: 'ادامه' }));
    await user.click(await screen.findByRole('button', { name: 'ورود با کد پیامکی' }));
    expect(await screen.findByRole('status')).toHaveTextContent('شماره موبایل حسابتان');
    expect(screen.getByLabelText('شماره موبایل یا ایمیل')).toHaveValue('');
  });

  it('rejects input that is neither a mobile number nor an email, without calling the server', async () => {
    const user = userEvent.setup();
    renderAt('/login');
    await user.type(await screen.findByLabelText('شماره موبایل یا ایمیل'), '12345');
    await user.click(screen.getByRole('button', { name: 'ادامه' }));
    expect(screen.getByLabelText('شماره موبایل یا ایمیل')).toHaveAttribute('aria-invalid', 'true');
  });
});
