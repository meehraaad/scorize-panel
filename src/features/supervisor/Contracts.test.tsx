import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';

// The contracts page waits for Django (src/lib/applicant/onServer.ts): switch it on.
vi.mock('@/lib/applicant/onServer', async (original) => {
  const { ON_SERVER } = await original<{ ON_SERVER: Record<string, boolean> }>();
  return { ON_SERVER: { ...ON_SERVER, clientServices: true, contractsPage: true } };
});

const MARYAM = 2; // supervisor with can_assign_supervisor (src/mocks/handlers.ts)

const card = (name: string) => screen.findByRole('article', { name });

describe('contracts page', () => {
  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('scorize.mock.session', String(MARYAM));
    await i18n.changeLanguage('fa');
  });

  it('lists new and started contracts and gives a service to its suggested owner', async () => {
    const user = userEvent.setup();
    renderApp('/executive/manager');
    expect(await screen.findByRole('heading', { name: 'قراردادها', level: 1 })).toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation', { name: 'بخش‌های مدیریت اجرایی' })).getByRole('link', {
        name: 'قراردادها',
      }),
    ).toBeInTheDocument();

    // A new contract, ready to start, with its supervisor suggested.
    const fresh = await card('آرمان صادقی');
    expect(within(fresh).getByText('آماده‌ی شروع')).toBeInTheDocument();

    // A started case whose visas nobody owns yet: one tap gives one to the visa expert.
    const sara = await card('سارا محمدی');
    expect(within(sara).getByText('۲ خدمت بدون مسئول')).toBeInTheDocument();
    const quick = within(sara).getAllByRole('button', { name: /به نگار صادقی/ });
    await user.click(quick[0] as HTMLElement);
    expect(await toasts().findByText('ویزا · کانادا به نگار صادقی سپرده شد.')).toBeInTheDocument();
    expect(await within(sara).findByText('۱ خدمت بدون مسئول')).toBeInTheDocument();
  });

  it('hands all of a customer’s services to one person after reviewing the changes', async () => {
    const user = userEvent.setup();
    renderApp('/executive/manager?lane=unowned');
    const sara = await card('سارا محمدی');
    await user.click(within(sara).getByRole('button', { name: 'همه به یک نفر' }));

    const dialog = await screen.findByRole('dialog');
    // The visa expert may own only the visas; the executive team may own them all.
    const negar = within(dialog).getByRole('button', { name: /نگار صادقی/ });
    expect(negar).toHaveTextContent(/از ۴ خدمت در تیم اوست/);
    await user.click(within(dialog).getByRole('button', { name: /علی نوری/ }));

    expect(within(dialog).getByText('بازبینی ۴ تغییر')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره‌ی ۴ تغییر' }));
    expect(await toasts().findByText('۴ خدمت به علی نوری سپرده شد.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('starts a ready contract with its supervisor and the owners of its services', async () => {
    const user = userEvent.setup();
    renderApp('/executive/manager?lane=new');
    const fresh = await card('آرمان صادقی');
    expect(within(fresh).getByRole('list', { name: 'خدمت‌های این قرارداد' })).toHaveTextContent(
      'آلمان',
    );
    await user.click(within(fresh).getByRole('button', { name: /شروع پرونده و سپردن/ }));
    expect(await toasts().findByText(/پرونده‌ی آرمان صادقی با سوپروایزری/)).toBeInTheDocument();
  });
});
