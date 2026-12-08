import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';

const MARYAM = 2; // supervisor with can_assign_supervisor (src/mocks/handlers.ts)
const NIMA = 3; // seller

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};
const sections = () => screen.getByRole('navigation', { name: 'بخش‌های مدیریت اجرایی' });
const card = (name: string) =>
  screen.getByRole('heading', { name, level: 2 }).closest('li') as HTMLElement;

describe('supervisor manager section', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it("shows each person's load, busiest first, and opens their cases", async () => {
    const user = userEvent.setup();
    loginAs(MARYAM);
    const router = renderApp('/executive/manager/team');
    expect(await screen.findByRole('heading', { name: 'تیم', level: 1 })).toBeInTheDocument();
    expect(within(sections()).getByRole('link', { name: 'تیم' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const names = () =>
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    // Load ÷ capacity: مریم 18 of 12, علی 12 of 24, نگار 6 of 22; امید has no capacity.
    // The people load after the page's heading.
    await waitFor(() =>
      expect(names()).toEqual(['مریم کاظمی', 'علی نوری', 'نگار صادقی', 'امید جعفری']),
    );
    const maryam = card('مریم کاظمی');
    expect(within(maryam).getByText('شلوغ')).toBeVisible();
    expect(within(maryam).getByText('۱۸ خدمت از ظرفیت ۱۲')).toBeVisible();
    expect(within(card('امید جعفری')).getByText('۴ خدمت · ظرفیت —')).toBeVisible();
    expect(within(card('علی نوری')).queryByText('شلوغ')).not.toBeInTheDocument();

    // The tiles and the team chips filter, in the address.
    const summary = screen.getByRole('region', { name: 'خلاصه‌ی تیم' });
    await user.click(within(summary).getByRole('button', { name: /شلوغ‌ها/ }));
    expect(router.state.location.search).toBe('?show=busy');
    await waitFor(() => expect(names()).toEqual(['مریم کاظمی']));
    await user.click(within(summary).getByRole('button', { name: /شلوغ‌ها/ }));
    await user.click(screen.getByRole('button', { name: 'ویزا' }));
    expect(router.state.location.search).toBe('?team=visa');
    await waitFor(() => expect(names()).toEqual(['نگار صادقی']));
    expect(screen.getByText('شلوغ‌ترها اول · ۱ نفر')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'همه' }));
    await waitFor(() => expect(names()).toHaveLength(4));

    // «پرونده‌های تیم» is «قراردادها» with the person's filter now.
    await user.click(
      within(card('علی نوری')).getByRole('link', { name: 'پرونده‌هایش در قراردادها' }),
    );
    expect(await screen.findByRole('heading', { name: 'قراردادها', level: 1 })).toBeVisible();
    expect(router.state.location.pathname).toBe('/executive/manager');
    expect(router.state.location.search).toBe('?supervisor=11');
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

  it("moves chosen cases to someone of the person's team or the executive team", async () => {
    const user = userEvent.setup();
    loginAs(MARYAM);
    const router = renderApp('/executive/manager/team');
    await screen.findByRole('heading', { name: 'تیم', level: 1 });
    await user.click(within(card('مریم کاظمی')).getByRole('button', { name: 'انتقال کار' }));
    expect(router.state.location.search).toBe('?person=7');
    const dialog = await screen.findByRole('dialog', { name: 'کار مریم کاظمی' });
    expect(within(dialog).getByRole('radio', { name: /^چند پرونده/ })).toBeChecked();
    expect(within(dialog).getByText('پرونده‌هایی را که منتقل می‌شوند انتخاب کنید.')).toBeVisible();
    // An executive person's work goes only to the executive team: not to نگار (visa) or امید (search).
    const to = within(dialog).getByRole('combobox', { name: 'به چه کسی' });
    expect(
      within(to)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['انتخاب کنید…', expect.stringMatching(/^علی نوری · ۱۲ ← ۱۲ از ۲۴$/)]);
    const boxes = await within(dialog).findAllByRole('checkbox');
    await user.click(boxes[0] as HTMLElement);
    expect(within(dialog).getByText(/^۱ پرونده و .+ خدمتی که مریم کاظمی/)).toBeVisible();
    await user.selectOptions(to, '11');
    await user.click(within(dialog).getByRole('button', { name: 'انتقال ۱ پرونده به علی نوری' }));
    expect(await toasts().findByText(/^۱ پرونده و .+ خدمت به علی نوری سپرده شد\./)).toBeVisible();
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('keeps the dialog and its choices when the move is refused', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('/api/supervisor/v1/manager/move/', () =>
        HttpResponse.json({ detail: 'No.', code: 'cannot_own' }, { status: 409 }),
      ),
    );
    loginAs(MARYAM);
    renderApp('/executive/manager/team?person=7');
    const dialog = await screen.findByRole('dialog', { name: 'کار مریم کاظمی' });
    await user.click(within(dialog).getByRole('radio', { name: /^همه‌ی .+ پرونده‌ی فعال/ }));
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'به چه کسی' }), '11');
    await user.click(
      within(dialog).getByRole('button', { name: /^انتقال .+ پرونده به علی نوری$/ }),
    );
    expect(
      await within(dialog).findByText(/^علی نوری نمی‌تواند مسئول بعضی از این خدمت‌ها باشد/),
    ).toBeVisible();
    expect(within(dialog).getByRole('combobox', { name: 'به چه کسی' })).toHaveValue('11');
  });

  it('«بارش در تیم» (?focus=) rings that person without opening their move', async () => {
    loginAs(MARYAM);
    renderApp('/executive/manager/team?focus=11');
    await waitFor(() => expect(card('علی نوری').className).toContain('outline-primary'));
    expect(card('مریم کاظمی').className).not.toContain('outline-primary');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('the report links its alerts to «قراردادها» and its people to «تیم»', async () => {
    loginAs(MARYAM);
    renderApp('/executive/manager/report');
    const alerts = await screen.findByRole('region', { name: 'هشدارها' });
    expect(within(alerts).getByRole('link', { name: /پرونده بی‌سرپرست/ })).toHaveAttribute(
      'href',
      '/executive/manager?supervisor=none',
    );
    expect(within(alerts).getByRole('link', { name: /خدمت بی‌مسئول/ })).toHaveAttribute(
      'href',
      '/executive/manager?lane=unowned',
    );
    expect(await screen.findByRole('link', { name: 'علی نوری' })).toHaveAttribute(
      'href',
      '/executive/manager/team?focus=11',
    );
  });

  it("the old «انتقال پرونده‌ها» address opens «تیم», with its person's move", async () => {
    loginAs(MARYAM);
    const router = renderApp('/executive/manager/move?person=11');
    expect(await screen.findByRole('dialog', { name: 'کار علی نوری' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/executive/manager/team');
    expect(router.state.location.search).toBe('?person=11');
    expect(router.state.historyAction).toBe('REPLACE');

    const old = renderApp('/supervisor/manager/move');
    await waitFor(() => expect(old.state.location.pathname).toBe('/executive/manager/team'));

    const unknown = renderApp('/executive/manager/team?person=999');
    await screen.findAllByRole('heading', { name: 'تیم', level: 1 });
    await waitFor(() => expect(unknown.state.location.search).toBe(''));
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
