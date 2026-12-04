import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { mockWorkspace, setMockWorkspace } from '@/mocks/handlers';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';

/** Logs in as one of the mock accounts in src/mocks/handlers.ts without going through the form. */
const loginAs = (id: 1 | 2 | 3 | 6) => {
  localStorage.setItem('scorize.mock.session', String(id));
};
const SARA = 1; // applicant only
const MARYAM = 2; // staff: the executive panel only (supervisor and writer roles)
const NIMA = 3; // staff: sales only
const AMIR = 6; // a superuser: every panel

describe('panels', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('asks staff with several panels where to start on their first login', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    const router = renderApp('/start');
    expect(
      await screen.findByRole('heading', { name: 'سلام امیر، امروز از کدام پنل شروع کنیم؟' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/choose');
    // Work panels only, each card opens its panel; no supervisor panel (the executive panel
    // replaced it).
    const cards = within(screen.getByRole('navigation', { name: 'پنل‌ها' })).getAllByRole('link');
    const hrefs = cards.map((card) => card.getAttribute('href'));
    expect(hrefs[0]).toBe('/executive');
    expect(hrefs).not.toContain('/supervisor');
    expect(screen.getByRole('link', { name: 'ورود به پنل به‌عنوان کاربر عادی' })).toHaveAttribute(
      'href',
      '/',
    );

    await user.click(
      within(screen.getByRole('navigation', { name: 'پنل‌ها' })).getByRole('link', {
        name: /پنل اجرا/,
      }),
    );
    expect(await screen.findByRole('heading', { name: 'مشتری‌ها' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/executive/customers');
    await waitFor(() => {
      expect(mockWorkspace(AMIR)).toEqual({
        last_workspace: 'executive',
        workspace_mode: 'last',
      });
    });
  });

  it('sends staff straight to the panel they used last; the old supervisor panel opens the executive one', async () => {
    loginAs(AMIR);
    setMockWorkspace(AMIR, { last_workspace: 'supervisor' });
    const router = renderApp('/start');
    expect(await screen.findByRole('heading', { name: 'مشتری‌ها' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/executive/customers');
  });

  it('follows the "open after login" choice: always ask, or always one panel', async () => {
    loginAs(AMIR);
    setMockWorkspace(AMIR, { last_workspace: 'executive', workspace_mode: 'ask' });
    let router = renderApp('/start');
    await screen.findByRole('heading', { name: /کدام پنل/ });
    expect(router.state.location.pathname).toBe('/choose');
    cleanup();

    setMockWorkspace(AMIR, { last_workspace: 'writer', workspace_mode: 'always' });
    router = renderApp('/start');
    expect(await screen.findByRole('heading', { name: 'مشتری‌ها' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/executive/customers');
    await waitFor(() => {
      expect(mockWorkspace(AMIR)).toEqual({
        last_workspace: 'executive',
        workspace_mode: 'always',
      });
    });
  });

  it('sends someone whose only work panel is the executive one straight to it', async () => {
    loginAs(MARYAM);
    setMockWorkspace(MARYAM, { last_workspace: 'supervisor' });
    const router = renderApp('/start');
    expect(await screen.findByRole('heading', { name: 'مشتری‌ها' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/executive/customers');
  });

  it('switches panels from the button beside the logo and remembers the choice', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    const router = renderApp('/executive/customers');

    const header = within(await screen.findByRole('banner'));
    await user.click(await header.findByRole('button', { name: 'پنل اجرا' }));
    const switcher = screen.getByRole('navigation', { name: 'پنل‌های شما' });
    const links = within(switcher).getAllByRole('link');
    expect(links[0]).toHaveAttribute('href', '/executive');
    expect(links[0]).toHaveAttribute('aria-current', 'page');

    await user.selectOptions(screen.getByLabelText('بعد از ورود باز شود'), 'همیشه بپرس');
    await waitFor(() => {
      expect(mockWorkspace(AMIR).workspace_mode).toBe('ask');
    });

    await user.click(within(switcher).getByRole('link', { name: /پنل فروش/ }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/sales');
    });
    // Opening the executive panel saved it as the last one; under "always ask" the sales panel
    // isn't saved over it.
    expect(mockWorkspace(AMIR)).toEqual({ last_workspace: 'executive', workspace_mode: 'ask' });
  });

  it('sends staff with one work panel straight to it', async () => {
    const user = userEvent.setup();
    loginAs(NIMA);
    const router = renderApp('/start');
    expect(await screen.findByRole('heading', { name: /^سلام نیما، / })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/sales');

    // The switcher still offers the applicant panel, but no "open after login" choice.
    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'پنل فروش' }));
    const links = within(screen.getByRole('navigation', { name: 'پنل‌های شما' })).getAllByRole(
      'link',
    );
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/sales', '/']);
    expect(screen.queryByLabelText('بعد از ورود باز شود')).toBeNull();

    // Nothing to choose either.
    cleanup();
    const again = renderApp('/choose');
    await screen.findByRole('heading', { name: /^سلام نیما، / });
    expect(again.state.location.pathname).toBe('/sales');
  });

  it('keeps people out of panels they have no role for', async () => {
    loginAs(SARA);
    const router = renderApp('/supervisor/files');
    expect(
      await screen.findByRole('heading', { name: 'سلام سارا، پرونده‌ی شما در مرحله‌ی اپلای است' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('shows no panel switcher to someone with one panel', async () => {
    loginAs(SARA);
    renderApp('/');
    await screen.findByRole('heading', { name: 'سلام سارا، پرونده‌ی شما در مرحله‌ی اپلای است' });
    expect(
      within(screen.getByRole('banner')).queryByRole('button', { name: 'پنل متقاضی' }),
    ).toBeNull();
  });

  it('lets staff open the panel as a regular customer, and switch back to work', async () => {
    const user = userEvent.setup();
    loginAs(NIMA);
    const router = renderApp('/sales');
    await screen.findByRole('heading', { name: /^سلام نیما، / });

    await user.click(screen.getByRole('button', { name: /^حساب کاربری/ }));
    await user.click(screen.getByRole('link', { name: 'پنل کاربر عادی' }));
    expect(
      await screen.findByRole('heading', { name: 'سلام نیما، به اسکورایز خوش آمدید' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');

    // Not one of his panels, but always listed, so he can get back.
    await user.click(
      within(screen.getByRole('banner')).getByRole('button', { name: 'پنل متقاضی' }),
    );
    await user.click(
      within(screen.getByRole('navigation', { name: 'پنل‌های شما' })).getByRole('link', {
        name: /پنل فروش/,
      }),
    );
    expect(
      await screen.findByRole('heading', { name: /^سلام نیما، .*کار فوری/ }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/sales');

    // And from work, back to the applicant panel again.
    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'پنل فروش' }));
    await user.click(
      within(screen.getByRole('navigation', { name: 'پنل‌های شما' })).getByRole('link', {
        name: /پنل متقاضی/,
      }),
    );
    expect(
      await screen.findByRole('heading', { name: 'سلام نیما، به اسکورایز خوش آمدید' }),
    ).toBeInTheDocument();
  });

  it('logs out for real: the session is gone', async () => {
    const user = userEvent.setup();
    loginAs(SARA);
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'حساب کاربری' }));
    await user.click(screen.getByRole('button', { name: 'خروج از حساب' }));
    await waitFor(() => {
      expect(localStorage.getItem('scorize.mock.session')).toBeNull();
    });
  });

  it('shows shared pages inside the last-used panel', async () => {
    loginAs(MARYAM);
    setMockWorkspace(MARYAM, { last_workspace: 'writer' });
    renderApp('/settings');
    expect(await screen.findByRole('heading', { name: 'تنظیمات' })).toBeInTheDocument();
    // jsdom applies no CSS, so the desktop menu (header) is the one to check.
    expect(
      within(screen.getByRole('banner')).getByRole('navigation', { name: 'منوی پنل اجرا' }),
    ).toBeInTheDocument();
  });

  it('lets staff outside sales request a softphone extension, without the desk phone setting', async () => {
    server.use(
      http.get('/api/sales/v1/calls/mobile/', () =>
        HttpResponse.json({
          available: true,
          status: 'none',
          extension: null,
          password: null,
          domain: null,
          server: null,
          linphone: null,
        }),
      ),
    );
    loginAs(MARYAM);
    renderApp('/settings');
    expect(await screen.findByRole('button', { name: 'درخواست داخلی موبایل' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'تلفن دفتر' })).not.toBeInTheDocument();
    cleanup();
    loginAs(SARA);
    renderApp('/settings');
    expect(await screen.findByRole('heading', { name: 'تنظیمات' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'درخواست داخلی موبایل' })).not.toBeInTheDocument();
  });

  it('shows a not-found page inside the panel, keeping its menu', async () => {
    loginAs(SARA);
    renderApp('/no-such-page');
    expect(await screen.findByRole('heading', { name: 'این صفحه پیدا نشد' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('banner')).getByRole('navigation', { name: 'منوی پنل متقاضی' }),
    ).toBeInTheDocument();
  });
});
