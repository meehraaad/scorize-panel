import { screen, within } from '@testing-library/react';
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
      // Crash reports (scorize docs/request-ids.md): on once Django's POST /metrics/v1/errors/ is live.
      ['clientErrors', false],
      ['siteHealth', false],
      ['acquisition', false],
      // The sales report (lang docs/sales-report): on once its real view replaces the stub.
      ['salesReport', false],
      // The supervisor panel's retirement: on once lang's one set of supervisor and executive tasks is live.
      ['supervisorRetired', false],
      // Behind Django's SCORIZE_CLIENT_SERVICES (backend-changes.md SVC4, SVC5).
      ['clientServices', false],
      ['turkey', false],
      ['assistantOrganize', false],
    ]);
  });

  it('opens the guest home on the pathway finder', async () => {
    loginAs(2); // Maryam: no contract
    renderApp('/');
    expect(
      await screen.findByRole('region', { name: 'راه مهاجرتت را پیدا کن' }),
    ).toBeInTheDocument();
  });

  it('offers the GPA calculator, webinar sign-up and package pages on the services page', async () => {
    loginAs(SARA);
    renderApp('/services');
    const nav = await screen.findByRole('navigation', { name: 'بخش‌های این صفحه' });
    expect(within(nav).getByRole('link', { name: /GPA/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /GPA/ })).toBeInTheDocument();
    expect(screen.getByText('وبینار پیش رو')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /آمادگی تافل ۱۲۰/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/services\/packages\/\d+$/),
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
