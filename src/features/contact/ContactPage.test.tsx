import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { SUPPORT_PHONE } from '@/lib/site';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';

vi.mock(import('@/lib/applicant/onServer'), async (importOriginal) => {
  const { ON_SERVER } = await importOriginal();
  return { ON_SERVER: { ...ON_SERVER, applicantPhoneStatus: true } };
});

it('opens Call us from the mobile More menu and offers the support number', async () => {
  await i18n.changeLanguage('fa');
  localStorage.setItem('scorize.mock.session', '1');
  const user = userEvent.setup();
  renderApp('/');

  await user.click(await screen.findByRole('button', { name: 'بیشتر' }));
  const menu = await screen.findByRole('dialog', { name: 'بیشتر' });
  await user.click(within(menu).getByRole('link', { name: 'تماس با ما' }));

  expect(await screen.findByRole('heading', { name: 'تماس با ما', level: 1 })).toBeVisible();
  expect(screen.queryByRole('dialog', { name: 'بیشتر' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'تماس بگیرید' })).toHaveAttribute(
    'href',
    `tel:${SUPPORT_PHONE}`,
  );

  expect(await screen.findByText('خط پاسخ‌گوست')).toBeVisible();

  const write = vi.spyOn(navigator.clipboard, 'writeText');
  await user.click(screen.getByRole('button', { name: 'کپی شماره تماس' }));
  expect(write).toHaveBeenCalledWith(SUPPORT_PHONE);
});

it('shows the next opening in Tehran time and links to the existing booking flow', async () => {
  await i18n.changeLanguage('fa');
  localStorage.setItem('scorize.mock.session', '1');
  server.use(
    http.get('/api/applicant/v1/phone-status/', () =>
      HttpResponse.json({ open_now: false, changes_at: '2026-12-13T07:00:00Z' }),
    ),
  );
  const user = userEvent.setup();
  renderApp('/contact');

  expect(await screen.findByText('خط بسته است')).toBeVisible();
  expect(screen.getByText(/ساعت ۱۰:۳۰ به وقت تهران/)).toBeVisible();

  await user.click(screen.getByRole('link', { name: 'رزرو مشاوره' }));
  expect(await screen.findByRole('heading', { name: 'رزرو مشاوره', level: 1 })).toBeVisible();
});
