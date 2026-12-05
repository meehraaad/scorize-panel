import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';

beforeEach(async () => {
  localStorage.clear();
  await i18n.changeLanguage('fa');
});

it('seller next step stays usable while the day waits; insights fetch only when seen', async () => {
  localStorage.setItem('scorize.mock.session', '3');
  // The month and the chances load when they scroll into view: a stand-in observer to scroll.
  // Once scrolled, an observer made later (the section mounted again) sees it at once too.
  const observers: ((entries: { isIntersecting: boolean }[]) => void)[] = [];
  let scrolled = false;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {
        observers.push(callback);
      }
      observe() {
        if (scrolled) this.callback([{ isIntersecting: true }]);
      }
      disconnect() {}
    },
  );
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const insights = vi.fn();
  server.use(
    http.get('/api/sales/v1/today/activity/', async () => {
      await held;
      return HttpResponse.json({
        tasks: { overdue: 0, requests: 0, team: 0 },
        consultations: { count: 0, page_size: 20, results: [] },
        calendar_calls: { count: 0, page_size: 50, results: [] },
      });
    }),
    http.get('/api/sales/v1/today/insights/', () => {
      insights();
      return HttpResponse.json({}, { status: 400 });
    }),
  );
  try {
    renderApp('/sales');
    expect(await screen.findByRole('region', { name: 'کار بعدی شما' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ثبت لید دستی' })).toBeInTheDocument();
    expect(insights).not.toHaveBeenCalled();
    act(() => {
      scrolled = true;
      for (const callback of observers) callback([{ isIntersecting: true }]);
    });
    await waitFor(() => expect(insights).toHaveBeenCalledOnce());
    expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.sectionTitle'));
    expect(screen.getByRole('region', { name: 'کار بعدی شما' })).toBeInTheDocument();
  } finally {
    release();
    vi.unstubAllGlobals();
  }
});
