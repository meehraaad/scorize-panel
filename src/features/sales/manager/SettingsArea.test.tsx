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
const BAHAR = 5; // founders (the sales report, no manager key)

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};
const managerTabs = () => screen.findByRole('navigation', { name: 'بخش‌های مدیریت فروش' });
const groups = () => screen.findByRole('navigation', { name: 'تنظیمات فروش' });

/** Nima with only the phone key (`can_manage_phone`). */
async function phoneOnly() {
  loginAs(NIMA);
  const me = await api<Record<string, unknown>>('/profile/auth/v1/whoami/');
  server.use(
    http.get('/api/profile/auth/v1/whoami/', () =>
      HttpResponse.json({ ...me, permissions: [{ codename: 'can_manage_phone' }] }),
    ),
  );
}

describe('the settings area (round 3)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('is the last manager tab, with the six groups in their own row', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    const router = renderApp('/sales/manager/settings');
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/sales/manager/settings/tags'),
    );
    const manager = await managerTabs();
    expect(
      within(manager)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'تخصیص لید',
      'تیم و منابع لید',
      'گزارش',
      'پورسانت',
      'سلامت پیگیری',
      'قراردادها',
      'تنظیمات',
    ]);
    await waitFor(() =>
      expect(within(manager).getByRole('link', { name: 'تنظیمات' })).toHaveAttribute(
        'aria-current',
        'page',
      ),
    );

    const row = await groups();
    expect(
      within(row)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual([
      '/sales/manager/settings/tags',
      '/sales/manager/settings/sources',
      '/sales/manager/settings/pathways',
      '/sales/manager/settings/stages',
      '/sales/manager/settings/consultations',
      '/sales/manager/settings/phone',
    ]);

    await user.click(within(row).getByRole('link', { name: 'مرحله‌های برد' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/sales/manager/settings/stages'),
    );
    // Click on once the page has drawn, like a person would: clicked while its lazy code still
    // loads, the menu is redrawn under the click and the click is lost (slow CI runners).
    expect(
      await screen.findByRole('heading', { name: 'مرحله‌ها و فعالیت‌ها', level: 1 }),
    ).toBeInTheDocument();
    await user.click(within(await groups()).getByRole('link', { name: 'تلفن' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/sales/manager/settings/phone/overview'),
    );
    // A phone page keeps its group and the manager tab current (once its lazy route has drawn:
    // slower on CI's runners).
    await waitFor(async () => {
      expect(within(await groups()).getByRole('link', { name: 'تلفن' })).toHaveAttribute(
        'aria-current',
        'page',
      );
    });
    expect(await screen.findByRole('navigation', { name: 'بخش‌های تلفن' })).toBeInTheDocument();
  });

  it('renames lead sources, the system’s too, and adds new ones', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    renderApp('/sales/manager/settings/sources');
    expect(
      await screen.findByRole('heading', { name: 'منبع‌های لید', level: 1 }),
    ).toBeInTheDocument();

    const system = screen.getByRole('region', { name: 'منبع‌های سیستمی' });
    const field = within(system).getByRole('textbox', { name: 'نام منبع کمپین و وبینار' });
    await user.clear(field);
    await user.type(field, 'فرم ارزیابی رایگان{Enter}');
    expect(await within(system).findByText('فرم ارزیابی رایگان')).toBeInTheDocument();
    expect(within(system).getByText('نام پیش‌فرض: کمپین و وبینار')).toBeInTheDocument();
    // Another source's name is taken.
    const manual = within(system).getByRole('textbox', { name: 'نام منبع ثبت دستی' });
    await user.clear(manual);
    await user.type(manual, 'فرم ارزیابی رایگان{Enter}');
    expect(await within(system).findByText('منبعی با همین نام هست.')).toBeInTheDocument();
    // And back to the default.
    await user.click(within(system).getByRole('button', { name: 'نام پیش‌فرض' }));
    await waitFor(() => expect(within(system).queryByText('فرم ارزیابی رایگان')).toBeNull());

    const added = screen.getByRole('region', { name: 'منبع تازه' });
    await user.type(within(added).getByRole('textbox', { name: 'نام منبع' }), 'وبینار پاییز');
    await user.click(within(added).getByRole('button', { name: 'افزودن' }));
    const own = screen.getByRole('region', { name: 'منبع‌های تیم' });
    expect(await within(own).findByText('وبینار پاییز', { selector: 'span' })).toBeInTheDocument();
  });

  it('puts a source under a category, and the filter lists it there', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    renderApp('/sales/manager/settings/sources');
    const added = await screen.findByRole('region', { name: 'منبع تازه' });
    await user.type(within(added).getByRole('textbox', { name: 'نام منبع' }), 'ارزیابی رایگان');
    await user.selectOptions(within(added).getByRole('combobox', { name: 'دسته' }), 'campaign');
    await user.click(within(added).getByRole('button', { name: 'افزودن' }));
    const own = screen.getByRole('region', { name: 'منبع‌های تیم' });
    expect(await within(own).findByText('زیرِ کمپین و وبینار')).toBeInTheDocument();
    const system = screen.getByRole('region', { name: 'منبع‌های سیستمی' });
    expect(await within(system).findByText('زیرمجموعه‌ها: ارزیابی رایگان')).toBeInTheDocument();

    // Under a team source, then back to the top.
    const category = within(own).getByRole('combobox', { name: 'دستهٔ منبع ارزیابی رایگان' });
    await user.selectOptions(category, 'c1');
    expect(await within(own).findByText('زیرِ اینستاگرام')).toBeInTheDocument();
    expect(within(own).getByText('دسته')).toBeInTheDocument();
    await user.selectOptions(
      within(own).getByRole('combobox', { name: 'دستهٔ منبع ارزیابی رایگان' }),
      '',
    );
    await waitFor(() => expect(within(own).queryByText('زیرِ اینستاگرام')).toBeNull());
  });

  it('reaches the bookings from the consultation types and back', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    const router = renderApp('/sales/manager/settings/consultations');
    await user.click(await screen.findByRole('link', { name: 'رزروها و جلسه‌ها' }));
    expect(await screen.findByRole('heading', { name: 'جلسه‌های مشاوره' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/sales/manager/settings/consultations/sessions');
    // Still under «مشاوره‌ها».
    expect(within(await groups()).getByRole('link', { name: 'مشاوره‌ها' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await user.click(screen.getByRole('link', { name: 'انواع مشاوره' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/sales/manager/settings/consultations'),
    );
  });

  it.each([
    ['/sales/manager/tags', '/sales/manager/settings/tags', ''],
    ['/sales/manager/stages', '/sales/manager/settings/stages', ''],
    ['/sales/manager/pathways', '/sales/manager/settings/pathways', ''],
    ['/sales/manager/pathways/1', '/sales/manager/settings/pathways/1', ''],
    ['/sales/manager/consultations', '/sales/manager/settings/consultations', ''],
    ['/sales/manager/consultations/2', '/sales/manager/settings/consultations/2', ''],
    ['/sales/manager/consultations/types/2', '/sales/manager/settings/consultations/2', ''],
    [
      '/sales/manager/consultations/sessions?view=unassigned&mode=in_person',
      '/sales/manager/settings/consultations/sessions',
      '?view=unassigned&mode=in_person',
    ],
    ['/sales/manager/phone', '/sales/manager/settings/phone/overview', ''],
    ['/sales/manager/phone/menus?menu=1', '/sales/manager/settings/phone/menus', '?menu=1'],
    ['/sales/manager/hours', '/sales/manager/settings/phone/hours', ''],
    ['/sales/manager/phone-teams', '/sales/manager/settings/phone/teams', ''],
    // AUDIT-R3 R3-3: the oldest phone addresses keep their query strings too.
    ['/sales/manager/hours?day=6', '/sales/manager/settings/phone/hours', '?day=6'],
    ['/sales/manager/phone-menus?menu=1', '/sales/manager/settings/phone/menus', '?menu=1'],
  ])('an old address %s lands on the same page', async (old, path, search) => {
    loginAs(REZA);
    const router = renderApp(old);
    await waitFor(() => expect(router.state.location.pathname).toBe(path));
    expect(router.state.location.search).toBe(search);
  });

  it('sends a seller home from the settings', async () => {
    loginAs(NIMA);
    const router = renderApp('/sales/manager/settings/tags');
    await screen.findByRole('heading', { name: /^سلام نیما، / });
    expect(router.state.location.pathname).toBe('/sales');
  });

  it('opens no manager page for the founders’ report access alone', async () => {
    loginAs(BAHAR);
    const router = renderApp('/sales/manager/settings/stages');
    await waitFor(() => expect(router.state.location.pathname).not.toMatch(/^\/sales\/manager/));
  });

  it.each([
    ['/sales/manager/settings/tags', '/sales/manager/settings/phone/overview'],
    ['/sales/manager', '/sales/manager/settings/phone/overview'],
    ['/sales/manager/phone/hours', '/sales/manager/settings/phone/hours'],
    ['/sales/manager/hours', '/sales/manager/settings/phone/hours'],
  ])('the phone key alone at %s reaches only the phone settings', async (from, to) => {
    await phoneOnly();
    const router = renderApp(from);
    await waitFor(() => expect(router.state.location.pathname).toBe(to));
    // (The mock's office hours answer only the manager, so that page's nav isn't checked here.)
    if (to.endsWith('/overview')) {
      expect(await screen.findByRole('navigation', { name: 'بخش‌های تلفن' })).toBeInTheDocument();
      expect(screen.queryByRole('navigation', { name: 'تنظیمات فروش' })).not.toBeInTheDocument();
    }
  });
});
