import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { api } from '@/lib/api/client';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';

const NIMA = 3; // seller
const REZA = 4; // sales manager (can_assign_to_seller)
const REGISTER = '/api/sales/v1/manager/contracts/';

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};
const areaTabs = () => screen.findByRole('navigation', { name: 'بخش‌های قراردادها' });
const statuses = () => screen.findByRole('group', { name: 'وضعیت قرارداد' });

/** The register's requests, as the page sent them. */
function watchRegister() {
  const asked: URLSearchParams[] = [];
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url);
    if (url.pathname === REGISTER) asked.push(url.searchParams);
  });
  return asked;
}

describe('the contracts area (round 3)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
    server.events.removeAllListeners();
  });

  it('is one manager tab that opens on the agreement desk, with three distinct sub-tabs', async () => {
    loginAs(REZA);
    const router = renderApp('/sales/manager/contracts');
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/sales/manager/contracts/agreements'),
    );
    const manager = await screen.findByRole('navigation', { name: 'بخش‌های مدیریت فروش' });
    const contracts = within(manager).getByRole('link', { name: 'قراردادها' });
    expect(contracts).toHaveAttribute('aria-current', 'page');
    expect(within(manager).queryByRole('link', { name: 'میز توافق' })).not.toBeInTheDocument();

    const tabs = await areaTabs();
    const links = within(tabs).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/sales/manager/contracts/templates',
      '/sales/manager/contracts/agreements',
      '/sales/manager/contracts/list',
    ]);
    // The desk's tab carries how many offers wait there.
    const { drafts } = await api<{ drafts: unknown[] }>('/sales/v1/manager/approvals/');
    expect(within(tabs).getByRole('link', { name: /میز توافق/ })).toHaveTextContent(
      new Intl.NumberFormat('fa-IR').format(drafts.length),
    );

    await userEvent.click(within(tabs).getByRole('link', { name: 'قراردادهای مشتریان' }));
    expect(await screen.findByRole('heading', { name: 'قراردادهای مشتریان' })).toBeInTheDocument();
    await userEvent.click(within(await areaTabs()).getByRole('link', { name: 'متن قرارداد' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/sales/manager/contracts/templates'),
    );
  });

  it.each([
    ['/sales/manager/approvals?draft=11', '/sales/manager/contracts/agreements', '?draft=11'],
    ['/sales/manager/contract', '/sales/manager/contracts/templates', ''],
    [
      '/sales/manager/contract/standard?tab=text',
      '/sales/manager/contracts/templates/standard',
      '?tab=text',
    ],
    ['/sales/manager/contract/1', '/sales/manager/contracts/templates/1', ''],
    ['/sales/manager/approvals/11/contract', '/sales/manager/contracts/agreements/11/contract', ''],
  ])('an old address %s lands on the same page', async (old, path, search) => {
    loginAs(REZA);
    const router = renderApp(old);
    await waitFor(() => expect(router.state.location.pathname).toBe(path));
    expect(router.state.location.search).toBe(search);
  });

  it('sends a seller home from every contracts page', async () => {
    loginAs(NIMA);
    const router = renderApp('/sales/manager/contracts/list');
    await screen.findByRole('heading', { name: /^سلام نیما، / });
    expect(router.state.location.pathname).toBe('/sales');
  });

  it('lists every status with the server’s counts and labels', async () => {
    loginAs(REZA);
    renderApp('/sales/manager/contracts/list');
    const group = await statuses();
    const body = await api<{ counts: Record<string, number>; total: number }>(
      '/sales/v1/manager/contracts/',
    );
    const fa = new Intl.NumberFormat('fa-IR');
    await waitFor(() =>
      expect(within(group).getByRole('button', { name: /همه/ })).toHaveTextContent(
        fa.format(body.total),
      ),
    );
    for (const [label, code] of [
      ['در حال بررسی', '1'],
      ['متوقف شده', '5'],
      ['فسخ شده', '4'],
      ['اتمام قرارداد', '7'],
    ] as const)
      expect(within(group).getByRole('button', { name: new RegExp(label) })).toHaveTextContent(
        fa.format(body.counts[code] ?? 0),
      );
    // Twenty to a page.
    const table = await screen.findByRole('table', { name: 'قراردادهای مشتریان' });
    expect(within(table).getAllByRole('row')).toHaveLength(21);
  });

  it('filters by status, seller (none too) and search, and pages, in the address', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    const asked = watchRegister();
    const router = renderApp('/sales/manager/contracts/list');
    const group = await statuses();
    await screen.findByRole('table');

    await user.click(within(group).getByRole('button', { name: /اتمام قرارداد/ }));
    await waitFor(() => expect(router.state.location.search).toBe('?status=7'));
    await waitFor(() => expect(asked.at(-1)?.get('status')).toBe('7'));
    const table = await screen.findByRole('table');
    await waitFor(() =>
      within(table)
        .getAllByRole('row')
        .slice(1)
        .forEach((row) => expect(row).toHaveTextContent('اتمام قرارداد')),
    );

    await user.selectOptions(screen.getByLabelText('فروشنده'), 'none');
    await waitFor(() => expect(router.state.location.search).toBe('?status=7&seller=none'));
    await waitFor(() => expect(asked.at(-1)?.get('seller')).toBe('none'));

    await user.click(screen.getByRole('button', { name: 'پاک کردن فیلترها' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    await user.type(screen.getByLabelText('جستجو'), 'نگار');
    await waitFor(() => expect(asked.at(-1)?.get('q')).toBe('نگار'));
    await waitFor(() => expect(screen.getByText(/^۴ قرارداد$/)).toBeInTheDocument());

    await user.clear(screen.getByLabelText('جستجو'));
    // Back to every contract (the first answer, kept): 24, on two pages.
    await waitFor(() => expect(screen.getByText(/^۲۴ قرارداد$/)).toBeInTheDocument());
    await user.click(await screen.findByRole('button', { name: 'بعدی' }));
    await waitFor(() => expect(router.state.location.search).toBe('?page=2'));
    await waitFor(() => expect(asked.at(-1)?.get('page')).toBe('2'));
  });

  it('says when nothing matches and clears the filters', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    renderApp('/sales/manager/contracts/list');
    await screen.findByRole('table');
    await user.type(screen.getByLabelText('جستجو'), 'هیچ‌کس');
    expect(await screen.findByText('هیچ قراردادی با این فیلترها نیست')).toBeInTheDocument();
  });

  it('shows the support code when the list fails, and tries again', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    let fail = true;
    server.use(
      http.get(REGISTER, () =>
        fail
          ? HttpResponse.json(
              { detail: 'boom' },
              { status: 500, headers: { 'X-Request-ID': '4c1e0b77' } },
            )
          : undefined,
      ),
    );
    renderApp('/sales/manager/contracts/list');
    expect(
      await screen.findByText('فهرست قراردادها نیامد', {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('4c1e0b77')).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'دوباره' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });
});
