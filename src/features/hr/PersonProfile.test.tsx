import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';

const AMIR = 6; // superuser: HR and pay's keys (src/mocks/hr.ts)
const MARYAM = 2; // trial contract, an approved form, two documents, a rich history

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('HR staff profile (phase 4)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('opens on the overview: hero, quick actions, the week’s days and the KPIs', async () => {
    loginAs(AMIR);
    renderApp(`/hr/staff/${String(MARYAM)}`);
    const hero = await screen.findByRole('region', { name: 'خلاصه‌ی پرونده' });
    expect(within(hero).getByText(/مدیر: رضا کامرانی/)).toBeInTheDocument();
    expect(within(hero).getByText('امروز سر کار است')).toBeInTheDocument();
    const quick = within(hero).getByRole('navigation', { name: 'کارهای سریع' });
    expect(within(quick).getByRole('link', { name: 'تماس' })).toHaveAttribute(
      'href',
      'tel:09121000002',
    );
    expect(within(hero).getByText('امتیاز این ماه')).toBeInTheDocument();
    expect(within(hero).getByText('روز مانده')).toBeInTheDocument();
    expect(within(hero).getByText('۱۵')).toBeInTheDocument();
    const days = await screen.findByRole('list', { name: 'حضور روزها' });
    expect(within(days).getAllByRole('listitem')).toHaveLength(7);
    expect(screen.getByRole('heading', { name: /^شاخص‌های / })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'اطلاعات کاری' })).toBeInTheDocument();
  });

  it('keeps the tab in the address and shows the month’s KPIs on their own tab', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    const router = renderApp(`/hr/staff/${String(MARYAM)}`);
    await user.click(await screen.findByRole('button', { name: 'عملکرد و KPI' }));
    await waitFor(() => {
      expect(router.state.location.search).toBe('?tab=kpi');
    });
    expect(await screen.findByRole('region', { name: 'امتیاز ماه' })).toBeInTheDocument();
    const kpis = screen.getByRole('region', { name: 'شاخص‌ها' });
    expect(within(kpis).getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'پاداش و کسر این ماه' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ویرایش برنامه' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/hr\/staff\/rules\/position%3A\d+$/),
    );
  });

  it('shows the file with the IBAN masked, each kept document and an add on empty details', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp(`/hr/staff/${String(MARYAM)}?tab=file`);
    const bank = await screen.findByRole('region', { name: 'حساب بانکی و تماس اضطراری' });
    expect(within(bank).getByText('IR•• •••• •••• 4821')).toBeInTheDocument();
    expect(within(bank).queryByText(/IR1201700/)).toBeNull();
    const documents = screen.getByRole('list', { name: 'مدارک' });
    const card = within(documents).getByText('کارت ملی').closest('li');
    expect(card && within(card).getByText('بارگذاری شده')).toBeInTheDocument();
    const degree = within(documents).getByText('مدرک تحصیلی').closest('li');
    if (!degree) throw new Error('no degree slot');
    await user.click(within(degree).getByRole('button', { name: 'بارگذاری' }));
    const dialog = await screen.findByRole('dialog', { name: 'افزودن مدرک' });
    await waitFor(() => {
      expect(within(dialog).getByRole('combobox')).toHaveValue('2');
    });
    // Maryam's national code and address are empty: each has its own «افزودن».
    expect(screen.getAllByRole('button', { name: 'افزودن' }).length).toBeGreaterThan(1);
  });

  it('groups the history by month and narrows it by kind', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp(`/hr/staff/${String(MARYAM)}?tab=history`);
    const history = await screen.findByRole('region', { name: 'تاریخچه' });
    expect(within(history).getByText('اعتراض به «قرارداد» پذیرفته شد')).toBeInTheDocument();
    expect(within(history).getByText('فرم اطلاعات فردی تأیید شد')).toBeInTheDocument();
    await user.click(within(history).getByRole('button', { name: 'مدارک' }));
    expect(within(history).getByText('مدرک بارگذاری شد: کارت ملی')).toBeInTheDocument();
    expect(within(history).queryByText('اعتراض به «قرارداد» پذیرفته شد')).toBeNull();
  });

  it('starts a new task for the person from the hero', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp(`/hr/staff/${String(MARYAM)}`);
    await user.click(await screen.findByRole('button', { name: 'کار جدید' }));
    const dialog = await screen.findByRole('dialog', { name: /کار/ });
    expect(within(dialog).getAllByText(/مریم کریمی/).length).toBeGreaterThan(0);
  });
});
