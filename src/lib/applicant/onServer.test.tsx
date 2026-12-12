import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { ON_SERVER } from './onServer';

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};
const SARA = 1;

describe('features by what Django serves', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('keeps unshipped endpoints off', () => {
    expect(Object.entries(ON_SERVER).filter(([, on]) => !on)).toEqual([
      // The applicant's phone-line status: lang doesn't serve it yet (docs/backend-changes.md).
      ['applicantPhoneStatus', false],
      // The Turkey page: lang has no Turkey applicant endpoints yet.
      ['turkey', false],
      // The seller's own code entry and exact card transfers for instalments (CI1, CI2).
      ['salesSignCode', false],
      ['instalmentShortcut', false],
    ]);
  });

  it('opens the guest home on the pathway finder', async () => {
    loginAs(2); // Maryam: no contract
    renderApp('/');
    expect(
      await screen.findByRole('region', { name: 'کدام کشور، با کدام راه؟' }),
    ).toBeInTheDocument();
  });

  it('offers the GPA calculator, webinar sign-up and package pages on the services page', async () => {
    loginAs(SARA);
    renderApp('/services');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /محاسبه‌ی آنلاین GPA/ }));
    expect(await screen.findByRole('heading', { name: /GPA/ })).toBeInTheDocument();
    const webinar = screen.getByRole('article', { name: 'اپلای کارشناسی ارشد کانادا ۲۰۲۷' });
    expect(within(webinar).getByRole('link', { name: 'ثبت‌نام کرده‌اید' })).toHaveAttribute(
      'href',
      '/services/events/31',
    );
    const openEvent = screen.getByRole('article', { name: /ویزای استارتاپ/ });
    expect(within(openEvent).getByRole('button', { name: 'ثبت‌نام' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'تماشای آمادگی تافل ۱۲۰' })).toHaveAttribute(
      'href',
      '/services/packages/1',
    );
  });

  it('opens the recommendation, professor-list, PS and DS forms', async () => {
    loginAs(SARA);
    renderApp('/documents/ps');
    expect(
      await screen.findByRole('heading', { name: 'اطلاعات بیانیه‌ی شخصی', level: 1 }),
    ).toBeInTheDocument();
    const tabs = screen.getByRole('navigation', { name: 'سفارش‌های نگارش شما' });
    for (const name of ['توصیه‌نامه', 'بیانیه‌ی تنوع \\(DS\\)', 'فهرست استادها'])
      expect(within(tabs).getByRole('link', { name: new RegExp(name) })).toBeInTheDocument();
  });

  it('sends the Turkey page to "coming soon"', async () => {
    loginAs(SARA);
    renderApp('/turkey');
    expect(
      await screen.findByText('این صفحه به‌زودی با طراحی جدید آماده می‌شود.'),
    ).toBeInTheDocument();
  });
});
