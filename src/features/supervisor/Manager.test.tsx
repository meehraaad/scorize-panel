import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';

const MARYAM = 2; // supervisor with can_assign_supervisor (src/mocks/handlers.ts)
const NIMA = 3; // seller

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};
const sections = () => screen.getByRole('navigation', { name: 'بخش‌های مدیریت اجرایی' });

describe('supervisor manager section', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it("shows the team's load and opens one person's cases", async () => {
    const user = userEvent.setup();
    loginAs(MARYAM);
    const router = renderApp('/executive/manager/team');
    expect(await screen.findByRole('heading', { name: 'تیم', level: 1 })).toBeInTheDocument();
    expect(within(sections()).getByRole('link', { name: 'تیم' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const summary = screen.getByRole('region', { name: 'خلاصه‌ی تیم' });
    expect(within(summary).getByText('پرونده‌های بدون سرپرست')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'دیدن پرونده‌های بدون سرپرست' })).toBeInTheDocument();

    // «پرونده‌های تیم» is «قراردادها» with the person's filter now.
    await user.click(screen.getByRole('link', { name: 'علی نوری' }));
    expect(await screen.findByRole('heading', { name: 'قراردادها', level: 1 })).toBeVisible();
    expect(router.state.location.pathname).toBe('/executive/manager');
    expect(router.state.location.search).toBe('?supervisor=11');
    expect(screen.getByRole('combobox', { name: 'سرپرست' })).toHaveValue('11');
  });

  it("puts the tabs in the board's order, without «پرونده‌های تیم»", async () => {
    loginAs(MARYAM);
    renderApp('/executive/manager/team');
    await screen.findByRole('heading', { name: 'تیم', level: 1 });
    expect(
      within(sections())
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'قراردادها',
      'تیم',
      'سرپرست‌ها و دامنه‌ها',
      'وضعیت خدمت‌ها',
      'تنظیم خدمت‌ها',
      'گزارش',
      'انتقال پرونده‌ها',
      'ایمیل‌ها',
    ]);
  });

  it('the old «پرونده‌های تیم» address opens «قراردادها», with its person or none', async () => {
    loginAs(MARYAM);
    const router = renderApp('/executive/manager/cases?supervisor=none');
    expect(await screen.findByRole('heading', { name: 'قراردادها', level: 1 })).toBeVisible();
    expect(router.state.location.pathname).toBe('/executive/manager');
    expect(router.state.location.search).toBe('?supervisor=none');
    expect(router.state.historyAction).toBe('REPLACE');
    expect(screen.getByRole('combobox', { name: 'سرپرست' })).toHaveValue('none');

    const plain = renderApp('/executive/manager/cases?supervisor=x');
    await waitFor(() => expect(plain.state.location.pathname).toBe('/executive/manager'));
    expect(plain.state.location.search).toBe('');
  });

  it("moves all of one person's open cases from the team page", async () => {
    const user = userEvent.setup();
    loginAs(MARYAM);
    renderApp('/executive/manager/team');
    const ali = (await screen.findByRole('link', { name: 'علی نوری' })).closest(
      'li',
    ) as HTMLElement;
    await user.click(within(ali).getByRole('button', { name: 'انتقال پرونده‌ها' }));
    const dialog = await screen.findByRole('dialog', { name: 'انتقال پرونده‌های علی نوری' });
    await user.click(within(dialog).getByRole('button', { name: 'انتقال پرونده‌ها' }));
    expect(within(dialog).getByText('انتخاب کنید پرونده‌ها به چه کسی سپرده شوند.')).toBeVisible();
    await user.selectOptions(within(dialog).getByLabelText('سپردن به'), '7');
    await user.click(within(dialog).getByRole('button', { name: 'انتقال پرونده‌ها' }));
    expect(
      await toasts().findByText(/^.+ پرونده و ۰ خدمت به مریم کاظمی سپرده شد\.$/),
    ).toBeVisible();
  });

  it('opens a move from the move page', async () => {
    const user = userEvent.setup();
    loginAs(MARYAM);
    renderApp('/executive/manager/move');
    await screen.findByRole('heading', { name: 'انتقال پرونده‌ها', level: 1 });
    await user.selectOptions(screen.getByLabelText('پرونده‌های چه کسی؟'), '11');
    expect(screen.getByRole('link', { name: 'انتخاب چند پرونده' })).toHaveAttribute(
      'href',
      '/executive/manager?supervisor=11',
    );
    await user.click(screen.getByRole('button', { name: /^انتقال همه‌ی .+ پرونده‌ی فعال$/ }));
    expect(
      await screen.findByRole('dialog', { name: 'انتقال پرونده‌های علی نوری' }),
    ).toBeInTheDocument();
  });

  it('is only for those who assign supervisors', async () => {
    loginAs(NIMA);
    const router = renderApp('/executive/manager/team');
    await screen.findByRole('heading', { level: 1 });
    expect(router.state.location.pathname).not.toBe('/executive/manager/team');
  });

  it("moved from the supervisor panel: the old addresses open the executive panel's tab", async () => {
    loginAs(MARYAM);
    const router = renderApp('/supervisor/manager/cases?supervisor=11');
    expect(await screen.findByRole('heading', { name: 'قراردادها', level: 1 })).toBeVisible();
    expect(router.state.location.pathname).toBe('/executive/manager');
    expect(router.state.location.search).toBe('?supervisor=11');
    expect(within(sections()).getByRole('link', { name: 'ایمیل‌ها' })).toBeInTheDocument();
  });
});
