import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeAll, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { oldSiteUrl } from '@/lib/oldSite';
import { oldCrmPath } from '../oldCrm';
import { OldCrmNotice } from './OldCrmNotice';

beforeAll(async () => {
  await i18n.loadNamespaces('sales');
});

function renderAt(url: string) {
  const router = createMemoryRouter(
    [
      { path: '/sales/leads', element: <OldCrmNotice /> },
      { path: '/sales/customers/:id/*', element: <OldCrmNotice /> },
    ],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const stayOld = (next: string) =>
  oldSiteUrl(`/profile/crm/stay-old/?next=${encodeURIComponent(next)}`);

describe('OldCrmNotice', () => {
  it('is hidden on a plain visit', () => {
    renderAt('/sales/customers/41');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it.each([
    ['/sales/leads?from=old-crm&old=seller', '/profile/crm/seller/'],
    ['/sales/customers/41?from=old-crm&old=report', '/profile/crm/41/user-report/'],
    ['/sales/customers/41/info?from=old-crm&old=detail', '/profile/crm/41/user-detail/'],
    ['/sales/customers/41?from=old-crm&old=todo', '/profile/crm/41/todo/'],
    ['/sales/customers/41?from=old-crm&old=history', '/profile/crm/41/contact-history/'],
    ['/sales/customers/41/money?from=old-crm&old=purchases', '/profile/crm/41/purchases/'],
    ['/sales/customers/41/money?from=old-crm&old=payments', '/profile/crm/41/payments/'],
    ['/sales/customers/41/money?payment=7&from=old-crm&old=payment', '/profile/crm/41/payments/7/'],
    ['/sales/customers/41?sell=all&from=old-crm&old=sell', '/profile/crm/41/sell/'],
  ])('%s links back to %s', (url, old) => {
    renderAt(url);
    expect(screen.getByRole('link', { name: 'بازگشت به نسخهٔ قدیمی' })).toHaveAttribute(
      'href',
      stayOld(old),
    );
  });

  it('never puts the query into the link', () => {
    renderAt('/sales/customers/41/money?payment=//evil.com&from=old-crm&old=../../admin');
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      stayOld('/profile/crm/41/user-detail/'),
    );
  });

  it('closes by dropping its params and keeps the rest', async () => {
    const router = renderAt('/sales/customers/41/money?payment=7&from=old-crm&old=payment');
    await userEvent.click(screen.getByRole('button', { name: 'بستن' }));
    expect(screen.queryByRole('status')).toBeNull();
    expect(router.state.location.search).toBe('?payment=7');
  });
});

describe('oldCrmPath', () => {
  it('falls back to the payments list without a payment id', () => {
    expect(oldCrmPath('payment', 41, null)).toBe('/profile/crm/41/payments/');
  });
  it('sends the leads page back to the seller page whatever the key', () => {
    expect(oldCrmPath('todo', null, null)).toBe('/profile/crm/seller/');
  });
  it('ignores keys inherited from Object', () => {
    expect(oldCrmPath('toString', 41, null)).toBe('/profile/crm/41/user-detail/');
  });
});

describe('oldSiteUrl', () => {
  it('maps the panel domain to the main site', () => {
    expect(
      oldSiteUrl('/profile/x/', {
        protocol: 'https:',
        hostname: 'panel.scorize.com',
        origin: 'https://panel.scorize.com',
      }),
    ).toBe('https://scorize.com/profile/x/');
  });
  it('keeps the origin where the panel is under /panel/', () => {
    expect(
      oldSiteUrl('/profile/x/', {
        protocol: 'https:',
        hostname: 'build.scorize.com',
        origin: 'https://build.scorize.com',
      }),
    ).toBe('https://build.scorize.com/profile/x/');
  });
});
