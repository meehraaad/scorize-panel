import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { patchMockActivity } from '@/mocks/activities';
import { MOCK_GATE_KEY } from '@/mocks/applicant';
import { activitiesQuery } from '@/lib/applicant/activities';
import { queryClient } from '@/lib/api/queryClient';

// Django doesn't serve activities yet (src/lib/applicant/onServer.ts): switch them on.
vi.mock('@/lib/applicant/onServer', async (original) => {
  const { ON_SERVER } = await original<{ ON_SERVER: Record<string, boolean> }>();
  return { ON_SERVER: { ...ON_SERVER, activities: true } };
});

const SARA = 1; // four to-dos (src/mocks/activities.ts)
const MARYAM = 2; // none

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('the to-do box', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('opens from the pill, required first, and answers a survey in place', async () => {
    const user = userEvent.setup();
    loginAs(SARA);
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: /کارهای شما: ۴/ }));

    const box = screen.getByRole('dialog', { name: 'کارهای شما' });
    expect(box).toHaveTextContent('۴ کار · ۲ لازم');
    const items = within(box).getAllByRole('heading', { level: 3 });
    expect(items.map((item) => item.textContent)).toEqual([
      'اسکن صفحه‌ی اول پاسپورت',
      'فرم انگیزه‌نامه',
      'بعد از جلسه‌ی دیروز، تصمیمت چی شد؟',
      'جلسه‌ی مشاوره چطور بود؟',
    ]);
    // A started form opens its page; required ones can't be dismissed.
    expect(within(box).getByRole('link', { name: 'ادامه' })).toHaveAttribute(
      'href',
      '/documents/sop',
    );
    expect(within(box).getAllByRole('button', { name: 'رد کردن' })).toHaveLength(2);

    const survey = items[2]?.closest('li');
    if (!survey) throw new Error('survey row missing');
    await user.click(within(survey).getByRole('button', { name: 'ارسال' }));
    expect(within(survey).getByRole('alert')).toHaveTextContent('اول یک گزینه را انتخاب کنید.');
    await user.click(within(survey).getByRole('radio', { name: 'هنوز فکر می‌کنم' }));
    await user.click(within(survey).getByRole('button', { name: 'ارسال' }));

    expect(await screen.findByText('ممنون؛ جوابتان فرستاده شد.')).toBeInTheDocument();
    expect(await within(box).findByText('۳ کار · ۲ لازم')).toBeInTheDocument();
  });

  it('puts one off and collapses back to the pill', async () => {
    const user = userEvent.setup();
    loginAs(SARA);
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: /کارهای شما: ۴/ }));
    const box = screen.getByRole('dialog', { name: 'کارهای شما' });
    const [first] = within(box).getAllByRole('button', { name: 'بعداً' });
    if (!first) throw new Error('no later button');
    await user.click(first);
    expect(await screen.findByText('فردا دوباره یادآوری می‌کنیم.')).toBeInTheDocument();
    expect(await within(box).findByText('۳ کار · ۱ لازم')).toBeInTheDocument();

    await user.click(within(box).getByRole('button', { name: 'جمع کردن کارها' }));
    expect(await screen.findByRole('button', { name: /کارهای شما: ۳/ })).toBeInTheDocument();
  });

  it('opens by itself for an urgent to-do, once a day', async () => {
    loginAs(SARA);
    patchMockActivity(SARA, 902, { level: 'urgent' });
    renderApp('/');
    expect(await screen.findByRole('dialog', { name: 'کارهای شما' })).toBeInTheDocument();

    // The same day, on the next visit: only the pill.
    cleanup();
    renderApp('/');
    expect(await screen.findByRole('button', { name: /کارهای شما: ۴/ })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'کارهای شما' })).not.toBeInTheDocument();
  });

  it('stays out of the way while paying, and when there is nothing to do', async () => {
    loginAs(SARA);
    const router = renderApp('/');
    expect(await screen.findByRole('button', { name: /کارهای شما/ })).toBeInTheDocument();
    await router.navigate('/payments/1');
    await screen.findByRole('heading', { name: 'جزئیات پرداخت', level: 1 });
    expect(screen.queryByRole('button', { name: /کارهای شما/ })).not.toBeInTheDocument();

    loginAs(MARYAM);
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: /کارهای شما/ })).not.toBeInTheDocument();
  });

  it('refreshes at the invoice deadline and follows a server-side extension', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    try {
      loginAs(SARA);
      const firstDeadline = new Date(Date.now() + 10_000).toISOString();
      const extendedDeadline = new Date(Date.now() + 20_000).toISOString();
      patchMockActivity(SARA, 904, {
        kind: 'pay',
        due_at: firstDeadline,
        payload: { href: '/payments/7' },
      });

      renderApp('/');
      expect(await screen.findByRole('button', { name: /کارهای شما: ۴/ })).toBeVisible();
      patchMockActivity(SARA, 904, { due_at: extendedDeadline });

      await act(() => vi.advanceTimersByTimeAsync(10_001));
      await waitFor(() =>
        expect(queryClient.getQueryData(activitiesQuery.queryKey)?.results).toEqual(
          expect.arrayContaining([expect.objectContaining({ id: 904, due_at: extendedDeadline })]),
        ),
      );
      expect(screen.getByRole('button', { name: /کارهای شما: ۴/ })).toBeVisible();

      await act(() => vi.advanceTimersByTimeAsync(10_000));
      expect(await screen.findByRole('button', { name: /کارهای شما: ۳/ })).toBeVisible();
    } finally {
      cleanup();
      vi.useRealTimers();
    }
  });

  it("links a page of the old site, such as a campaign's form after payment", async () => {
    const user = userEvent.setup();
    loginAs(SARA);
    patchMockActivity(SARA, 904, { payload: { url: '/campaign/registration-confirmation/7/' } });
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: /کارهای شما: ۴/ }));
    const box = screen.getByRole('dialog', { name: 'کارهای شما' });
    expect(within(box).getByRole('link', { name: 'ادامه' })).toHaveAttribute(
      'href',
      '/campaign/registration-confirmation/7/',
    );
  });

  it('asks supervisor surveys in the box, not as a gate before the panel', async () => {
    loginAs(SARA);
    localStorage.setItem(MOCK_GATE_KEY, 'surveys');
    renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: /سارا/ })).toBeVisible();
    expect(screen.queryByRole('form', { name: /نظرسنجی/ })).not.toBeInTheDocument();
  });
});
