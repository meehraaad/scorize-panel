import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { monthRange } from '@/lib/calendar';
import { salesReportOf } from '@/mocks/salesReport';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { PHONE_QUERY } from '@/lib/useMediaQuery';
import { queryClient } from '@/lib/api/queryClient';
import { SALES_KEY } from '@/lib/sales/api';
import { BUILD_WAIT_MS, rangeProblem, REPORT_KEY, reportFilterOf, reportQueryKey } from './api';

/** This test runs at a phone's width (below `sm`). */
function onPhone() {
  const spy = vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: query === PHONE_QUERY,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  );
  onTestFinished(() => {
    spy.mockRestore();
  });
}

const NIMA = 3; // seller
const REZA = 4; // sales manager
const BAHAR = 5; // a founder (no staff record)

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

const waitForGone = (text: string) =>
  waitFor(() => expect(screen.queryByText(text)).not.toBeInTheDocument(), { timeout: 8000 });

describe('sales report', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens from the sales manager’s tabs with this month’s lead funnel', async () => {
    loginAs(REZA);
    renderApp('/sales/manager/report');
    expect(await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'گزارش فروش' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'بخش‌های مدیریت فروش' })).toContainElement(
      screen.getByRole('link', { name: 'گزارش' }),
    );
    expect(
      screen.getByRole('img', { name: /^قیف لید: ۱٬۲۴۸ لید، ۱٬۰۳۶ تماس/ }),
    ).toBeInTheDocument();
    // No stray «؟» marks: what each step counts is in its explanation.
    expect(screen.queryByText('؟')).not.toBeInTheDocument();
    // «بدون پاسخ» in two: never called, and called but never answered.
    expect(screen.getByText('۱۴۰ لید بی‌تماس · ۷۲ لید بی‌پاسخ')).toBeInTheDocument();
    // Calls aren't stored in lang yet; money in a currency without a rate is named, not counted.
    expect(screen.getByText(/از مرکز تلفن به سیستم نمی‌آید/)).toBeInTheDocument();
    expect(screen.getByText('مدت مشاورهٔ غیرحضوری هنوز ثبت نمی‌شود')).toBeInTheDocument();
    expect(
      screen.getByText(/^بازهٔ اصلی — مبلغ‌های دلار آمریکا نرخ تبدیل ندارند/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'دریافت فایل اکسل گزارش کل این بازه' }),
    ).toBeVisible();
    expect(screen.getByRole('region', { name: 'فعالیت‌ها' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'فروش و قرارداد' })).toBeInTheDocument();
  });

  it('explains each funnel part on focus and hover', async () => {
    loginAs(REZA);
    const user = userEvent.setup();
    renderApp('/sales/manager/report');
    await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید');
    // A stage, from the keyboard: its count, its share of the start, and what it counts.
    const step = screen.getByText('تماس پاسخ‌داده').closest('[tabindex]');
    expect(step).not.toBeNull();
    if (step instanceof HTMLElement) step.focus();
    const tip = await screen.findByRole('tooltip');
    expect(tip).toHaveTextContent('۱٬۰۳۶ لید');
    expect(tip).toHaveTextContent('۸۳٪ از ۱٬۲۴۸ لیدِ تخصیص‌یافته');
    expect(tip).toHaveTextContent(/دست‌کم یک تماسِ پاسخ‌داده/);
    expect(step).toHaveAttribute('aria-describedby', tip.id);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    // The band after the first stage, by pointer: who went on and the two kinds of drop.
    const bands = screen
      .getAllByText((_, node) => node?.getAttribute('tabindex') === '0' && !node.textContent)
      .filter((node) => node.className.includes('absolute'));
    const first = bands[0];
    expect(first).toBeDefined();
    if (first) await user.hover(first);
    const band = await screen.findByRole('tooltip');
    expect(band).toHaveTextContent('از «لید تخصیص‌یافته» به «تماس پاسخ‌داده»');
    expect(band).toHaveTextContent('با ۱۴۰ لید هنوز هیچ تماسی گرفته نشده');
    expect(band).toHaveTextContent('با ۷۲ لید تماس گرفته شد ولی پاسخی نیامد');
    if (first) await user.unhover(first);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('branches the lead funnel after the first answered call (phase 5)', async () => {
    loginAs(REZA);
    renderApp('/sales/manager/report');
    const chart = await screen.findByRole('img', { name: /^قیف لید: ۱٬۲۴۸ لید/ });
    expect(chart).toHaveAccessibleName(
      'قیف لید: ۱٬۲۴۸ لید، ۱٬۰۳۶ تماس پاسخ‌داده؛ بعد ۳۸۴ مشاوره، ۹۶ مراجعهٔ حضوری، ۳۱۸ تماس یا پیام دیگر، ۱۴ مستقیم به قرارداد، ۲۲۴ هنوز قدم بعدی برنداشته‌اند؛ ۶۱ قرارداد',
    );
    expect(screen.getByText('قدم بعد از اولین تماس پاسخ‌داده')).toBeInTheDocument();
    // Each branch: its rate to the end, who didn't reach it; direct always does, none never can.
    const visit = screen.getByText('مراجعهٔ حضوری').closest('[tabindex]');
    expect(visit).toHaveTextContent('۹۶');
    expect(visit).toHaveTextContent('۹٫۴٪ به قرارداد');
    expect(visit).toHaveTextContent('۸۷ نرسید');
    expect(screen.getByText('مستقیم به قرارداد').closest('[tabindex]')).toHaveTextContent(
      'همه قرارداد',
    );
    expect(screen.getByText('هنوز قدم بعدی برنداشته‌اند').closest('[tabindex]')).toHaveTextContent(
      'پس از اولین تماس، هنوز پیگیری نشده‌اند',
    );
    expect(
      screen.getByText(
        'بعد از اولین تماس پاسخ‌داده، مراجعهٔ حضوری (۹٫۴٪) و مشاوره (۸٫۱٪) بیشترین قرارداد را آوردند. با ۲۲۴ لید هنوز قدم بعدی برداشته نشده.',
      ),
    ).toBeInTheDocument();
    // A branch explains itself from the keyboard.
    if (visit instanceof HTMLElement) visit.focus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/جلسهٔ حضوری در دفتر/);
  });

  it('lists the branches as rows on a phone (phase 5)', async () => {
    onPhone();
    loginAs(REZA);
    renderApp('/sales/manager/report');
    const list = await screen.findByTestId('lead-branches-list');
    expect(screen.queryByRole('img', { name: /^قیف لید/ })).not.toBeInTheDocument();
    expect(within(list).getByText('تماس یا پیام دیگر')).toBeInTheDocument();
    expect(within(list).getByText('۳۱۸')).toBeInTheDocument();
    expect(within(list).getByText('۱۴۰ لید بی‌تماس · ۷۲ لید بی‌پاسخ')).toBeInTheDocument();
  });

  it('opens from the founders’ menu as the same page', async () => {
    loginAs(BAHAR);
    renderApp('/founders/sales-report');
    expect(await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
    // In the menu (and the phone's tabs), marked as the open page.
    for (const link of screen.getAllByRole('link', { name: 'گزارش فروش' }))
      expect(link).toHaveAttribute('aria-current', 'page');
  });

  it('is for no seller', async () => {
    loginAs(NIMA);
    const router = renderApp('/sales/manager/report');
    await screen.findByRole('heading', { name: /^سلام نیما، / });
    expect(router.state.location.pathname).toBe('/sales');
  });

  it('writes the sentence filter to the address', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    const router = renderApp('/sales/manager/report');
    await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید');
    await user.click(screen.getByRole('button', { name: /^منبع لید:/ }));
    const sources = screen.getByRole('listbox', { name: 'منبع لید' });
    await user.click(within(sources).getByRole('option', { name: /کمپین وبینار آلمان/ }));
    expect(router.state.location.search).toBe('?source=k1');
    expect(await screen.findByText('۹ قرارداد از ۱۸۰ لید')).toBeInTheDocument();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    // Escape closes a popover and gives the keyboard back to its pill.
    const pill = screen.getByRole('button', { name: /^منبع لید: کمپین وبینار آلمان/ });
    await user.click(pill);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(pill).toHaveFocus();
  });

  it('splits the consultation funnel into in person and online', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    const router = renderApp('/sales/manager/report?source=k1');
    await screen.findByText('۹ قرارداد از ۱۸۰ لید');
    await user.click(screen.getByRole('button', { name: /^نقطهٔ شروع قیف:/ }));
    await user.click(screen.getByRole('option', { name: /مشاوره‌ها/ }));
    // A new start forgets the source.
    expect(router.state.location.search).toBe('?start=consultation');
    // All consultations as one flow (board R2Consult); the big number is the conversion rate.
    expect(await screen.findByText('۴۶ قرارداد از ۲۳۶ مشاورهٔ برگزارشده')).toBeInTheDocument();
    expect(screen.getAllByText('۱۹٪')).not.toHaveLength(0);
    expect(
      screen.getByRole('img', { name: 'قیف مشاوره: ۲۳۶ مشاورهٔ برگزارشده، ۴۶ قرارداد' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/^از هر ۵ مشاوره، یکی به قرارداد رسید/)).toBeInTheDocument();
    // Four kinds: all, in person, online, and both side by side.
    await user.click(screen.getByRole('button', { name: /^نوع مشاوره:/ }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'همهٔ مشاوره‌ها۲۳۶',
      'حضوری۹۲',
      'غیرحضوری۱۴۴',
      'مقایسهٔ حضوری و غیرحضوریدو جریان کنار هم',
    ]);
    await user.click(screen.getByRole('option', { name: /^مقایسهٔ حضوری و غیرحضوری/ }));
    expect(router.state.location.search).toBe('?start=consultation&kind=split');
    expect(
      await screen.findByText('مشاورهٔ حضوری ۲۹٪ به قرارداد رسید و غیرحضوری ۱۳٪.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^نوع مشاوره:/ }));
    await user.click(screen.getByRole('option', { name: /^غیرحضوری/ }));
    expect(router.state.location.search).toBe('?start=consultation&kind=online');
    expect(await screen.findByText('نرخ تبدیل مشاورهٔ غیرحضوری به قرارداد')).toBeInTheDocument();
  });

  it('ends the funnel at a product purchase or a writing order', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    const router = renderApp('/sales/manager/report?source=k1');
    await screen.findByText('۹ قرارداد از ۱۸۰ لید');
    await user.click(screen.getByRole('button', { name: /^پایان قیف:/ }));
    await user.click(screen.getByRole('option', { name: /^خرید محصول/ }));
    // The source stays; the address keeps the ending.
    expect(router.state.location.search).toBe('?source=k1&end=product');
    expect(await screen.findByText('۱۴ خرید محصول از ۱۸۰ لید')).toBeInTheDocument();
    expect(screen.getByText(/^۷.۸٪$/)).toBeInTheDocument();
    // A purchase's path has no consultation step.
    expect(screen.queryByText('مشاوره گرفته')).not.toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: /^قیف لید: ۱۸۰ لید، ۱۵۱ تماس پاسخ‌داده؛ بعد .+؛ ۱۴ خرید محصول$/,
      }),
    ).toBeInTheDocument();
    // A new start keeps the ending.
    await user.click(screen.getByRole('button', { name: /^نقطهٔ شروع قیف:/ }));
    await user.click(screen.getByRole('option', { name: /مشاوره‌ها/ }));
    expect(router.state.location.search).toBe('?end=product&start=consultation');
    expect(await screen.findByText('۷۳ خرید محصول از ۲۳۶ مشاورهٔ برگزارشده')).toBeInTheDocument();
  });

  it('says when a range or a source has nothing', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    const router = renderApp('/sales/manager/report?period=range&from=2026-11-22&to=2026-11-24');
    await user.click(await screen.findByRole('button', { name: 'ماه قبل را ببینید' }));
    expect(router.state.location.search).toBe('?period=last');
    await router.navigate('/sales/manager/report?source=k6');
    expect(
      await screen.findByText('در این بازه از «کمپین بورسیهٔ هلند» لیدی نیامده'),
    ).toBeInTheDocument();
  });

  it('asks for a shorter range than lang serves', async () => {
    loginAs(REZA);
    renderApp('/sales/manager/report?period=range&from=2025-01-01&to=2026-11-30');
    expect(
      await screen.findByText('بازهٔ گزارش حداکثر ۳۶۶ روز است. بازهٔ کوتاه‌تری انتخاب کنید.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'دریافت فایل اکسل گزارش کل این بازه' }),
    ).not.toBeInTheDocument();
  });

  // region Audit 2026-12-03
  const REPORT = '/api/sales/v1/manager/report/';
  /** Counts the report requests while answering them as the mock does. */
  const counted = () => {
    const asked: string[] = [];
    server.use(
      http.get(REPORT, ({ request }) => {
        const search = new URL(request.url).searchParams;
        asked.push(search.toString());
        return HttpResponse.json(salesReportOf(search));
      }),
    );
    return asked;
  };

  it('says why the report failed and retries it (F06)', async () => {
    const user = userEvent.setup();
    let fail = true;
    server.use(
      http.get(REPORT, ({ request }) =>
        fail
          ? HttpResponse.json(
              { detail: 'x' },
              { status: 500, headers: { 'X-Request-ID': 'req-42' } },
            )
          : HttpResponse.json(salesReportOf(new URL(request.url).searchParams)),
      ),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    expect(
      await screen.findByText('گزارش بارگذاری نشد', {}, { timeout: 8000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('req-42')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /اکسل/ })).not.toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
    expect(await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
  }, 15_000);

  it('waits while lang builds a cold report, then shows it (phase 4)', async () => {
    let asked = 0;
    server.use(
      http.get(REPORT, ({ request }) =>
        ++asked <= 2
          ? HttpResponse.json(
              { detail: 'x', code: 'report_building' },
              { status: 202, headers: { 'Retry-After': '1' } },
            )
          : HttpResponse.json(salesReportOf(new URL(request.url).searchParams)),
      ),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    expect(await screen.findByText(/در حال آماده شدن است؛ چند ثانیه/)).toBeInTheDocument();
    expect(
      await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید', {}, { timeout: 8000 }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/در حال آماده شدن است/)).not.toBeInTheDocument();
    expect(asked).toBe(3);
  }, 15_000);

  it('shows the last numbers dimmed while a refresh builds newer ones, then the new ones (phase 3)', async () => {
    const asked: string[] = [];
    server.use(
      http.get(REPORT, ({ request }) => {
        const search = new URL(request.url).searchParams;
        asked.push(search.get('refresh') ? 'refresh' : search.get('since') ? 'since' : 'plain');
        const report = salesReportOf(search);
        if (search.get('refresh'))
          return HttpResponse.json(
            { code: 'report_building', since: '2026-12-04T07:20:00Z' },
            { status: 202, headers: { 'Retry-After': '1' } },
          );
        if (search.get('since')) {
          expect(search.get('since')).toBe('2026-12-04T07:20:00Z');
          return asked.filter((one) => one === 'since').length < 2
            ? HttpResponse.json(
                { code: 'report_building', since: '2026-12-04T07:20:00Z' },
                { status: 202 },
              )
            : HttpResponse.json(report);
        }
        return HttpResponse.json({ ...report, stale: true, built_at: '2026-12-04T07:12:00Z' });
      }),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    expect(await screen.findByText('در حال به‌روزرسانی…')).toBeInTheDocument();
    expect(screen.getByText(/^اعداد زیر از ساعت ۱۰:۴۲/)).toBeInTheDocument();
    expect(screen.getByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
    await waitForGone('در حال به‌روزرسانی…');
    expect(screen.getByRole('button', { name: 'به‌روزرسانی گزارش' })).toBeVisible();
    // The stale copy, one refresh, its `since` sent back until the new numbers came; then quiet.
    expect(asked).toEqual(['plain', 'refresh', 'since', 'since']);
  }, 15_000);

  it('refreshes once a stale report restored from a saved visit, and says so (R4)', async () => {
    const asked: string[] = [];
    server.use(
      http.get(REPORT, ({ request }) => {
        const search = new URL(request.url).searchParams;
        asked.push(search.get('refresh') ? 'refresh' : search.get('since') ? 'since' : 'plain');
        return search.get('refresh')
          ? HttpResponse.json(
              { code: 'report_building', since: '2026-12-04T07:20:00Z' },
              { status: 202, headers: { 'Retry-After': '1' } },
            )
          : HttpResponse.json(salesReportOf(search));
      }),
    );
    loginAs(REZA);
    const router = renderApp('/sales/manager');
    await screen.findByRole('main');
    // What a reload leaves: the last copy in the cache, no job, no request.
    queryClient.setQueryData(reportQueryKey(reportFilterOf(new URLSearchParams())), {
      ...salesReportOf(new URLSearchParams()),
      stale: true,
      built_at: '2026-12-04T07:12:00Z',
    });
    await router.navigate('/sales/manager/report');
    // Never the claim of a failure nobody tried.
    expect(screen.queryByText(/به‌روز کردن گزارش ناموفق بود/)).not.toBeInTheDocument();
    await waitFor(() => expect(asked).toEqual(['refresh', 'since']));
    await waitForGone('در حال به‌روزرسانی…');
    expect(asked).toEqual(['refresh', 'since']);
    expect(screen.queryByText(/اعداد زیر قدیمی‌اند/)).not.toBeInTheDocument();
  }, 15_000);

  it('stops after one failed refresh of a restored stale report and offers a retry (R4)', async () => {
    const user = userEvent.setup();
    let asks = 0;
    server.use(
      http.get(REPORT, () => {
        asks += 1;
        return HttpResponse.json({ code: 'report_failed' }, { status: 500 });
      }),
    );
    loginAs(REZA);
    const router = renderApp('/sales/manager');
    await screen.findByRole('main');
    queryClient.setQueryData(reportQueryKey(reportFilterOf(new URLSearchParams())), {
      ...salesReportOf(new URLSearchParams()),
      stale: true,
      built_at: '2026-12-04T07:12:00Z',
    });
    await router.navigate('/sales/manager/report');
    expect(await screen.findByText(/به‌روز کردن گزارش ناموفق بود/)).toBeVisible();
    const once = asks;
    await new Promise((done) => setTimeout(done, 300));
    expect(asks).toBe(once);
    await user.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
    await waitFor(() => expect(asks).toBeGreaterThan(once));
  }, 15_000);

  it('asks for a refresh again when its first ask failed, never the last copy (AUDIT-R3 R3-1)', async () => {
    const user = userEvent.setup();
    const asked: string[] = [];
    server.use(
      http.get(REPORT, ({ request }) => {
        const search = new URL(request.url).searchParams;
        const kind = search.get('refresh') ? 'refresh' : search.get('since') ? 'since' : 'plain';
        asked.push(kind);
        const report = salesReportOf(search);
        // The gateway dropped the first refresh: no `since` was ever given.
        if (kind === 'refresh' && asked.filter((one) => one === 'refresh').length === 1)
          return new HttpResponse(null, { status: 502 });
        if (kind === 'refresh')
          return HttpResponse.json(
            { code: 'report_building', since: '2026-12-04T07:20:00Z' },
            { status: 202, headers: { 'Retry-After': '1' } },
          );
        if (kind === 'since') return HttpResponse.json(report);
        // A plain read after the first one is lang's last copy while it rebuilds.
        return HttpResponse.json(
          asked.length === 1
            ? report
            : { ...report, stale: true, built_at: '2026-12-04T07:12:00Z' },
        );
      }),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    expect(await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'به‌روزرسانی گزارش' }));
    await waitForGone('در حال به‌روزرسانی…');
    expect(asked).toEqual(['plain', 'refresh', 'refresh', 'since']);
    expect(
      screen.queryByText('به‌روز کردن گزارش ناموفق بود. اعداد زیر از آخرین بارگذاری‌اند.'),
    ).not.toBeInTheDocument();
  }, 15_000);

  it('says the report is busy after four minutes of building, and tries again (review P2-5)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    let building = true;
    server.use(
      http.get(REPORT, ({ request }) =>
        building
          ? HttpResponse.json({ code: 'report_building' }, { status: 202 })
          : HttpResponse.json(salesReportOf(new URL(request.url).searchParams)),
      ),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    await screen.findByText(/در حال آماده شدن است/);
    await vi.advanceTimersByTimeAsync(BUILD_WAIT_MS + 6_000);
    expect(
      await screen.findByText(
        'گزارش این بازه در حال آماده شدن است. چند ثانیهٔ دیگر دوباره تلاش کنید.',
      ),
    ).toBeInTheDocument();
    building = false;
    await user.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
    expect(await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
  }, 15_000);

  it('drops the numbers at once when lang refuses a refresh (review P1)', async () => {
    const user = userEvent.setup();
    let refuse = false;
    let asked = 0;
    server.use(
      http.get(REPORT, ({ request }) => {
        asked += 1;
        return refuse
          ? HttpResponse.json({ detail: 'x' }, { status: 403 })
          : HttpResponse.json(salesReportOf(new URL(request.url).searchParams));
      }),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    expect(await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'دریافت فایل اکسل گزارش کل این بازه' }),
    ).toBeVisible();
    // The key was taken away; the session itself is still good.
    refuse = true;
    await user.click(screen.getByRole('button', { name: 'به‌روزرسانی گزارش' }));
    expect(await screen.findByText('شما به گزارش فروش دسترسی ندارید.')).toBeInTheDocument();
    expect(screen.queryByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'دریافت فایل اکسل گزارش کل این بازه' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'تلاش دوباره' })).not.toBeInTheDocument();
    const cached = queryClient.getQueriesData({ queryKey: REPORT_KEY });
    expect(cached.every(([, data]) => data === undefined)).toBe(true);
    const after = asked;
    await new Promise((resolve) => setTimeout(resolve, 3500));
    expect(asked).toBe(after);
  }, 15_000);

  it.each([401, 403])('clears loaded reports when Excel returns %i', async (status) => {
    const user = userEvent.setup();
    const asked = vi.fn();
    server.use(
      http.get(REPORT, ({ request }) => {
        asked();
        return HttpResponse.json(salesReportOf(new URL(request.url).searchParams));
      }),
      http.get(`${REPORT}export/`, () => new HttpResponse(null, { status })),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید');
    await user.click(screen.getByText('۳ قرارداد دورافتاده (بیش از ۲ سال) جدا شد'));
    expect(screen.getByRole('link', { name: 'سارا محمدی' })).toBeVisible();

    const prefix = REPORT_KEY;
    queryClient.setQueryData([...prefix, 'fa', 'another-view'], { private: 'another result' });
    const requestsBeforeDownload = asked.mock.calls.length;
    const exportButton = screen.getByRole('button', { name: 'دریافت فایل اکسل گزارش کل این بازه' });
    await user.click(exportButton);

    expect(await screen.findByText('شما به گزارش فروش دسترسی ندارید.')).toBeVisible();
    expect(screen.queryByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).not.toBeInTheDocument();
    expect(screen.queryByText('سارا محمدی')).not.toBeInTheDocument();
    expect(exportButton).not.toBeInTheDocument();
    expect(
      queryClient.getQueriesData({ queryKey: prefix }).every(([, data]) => data === undefined),
    ).toBe(true);
    expect(asked).toHaveBeenCalledTimes(requestsBeforeDownload);
  });

  it('keeps the numbers through a failed refresh, with a warning and a retry', async () => {
    const user = userEvent.setup();
    let fail = false;
    server.use(
      http.get(REPORT, ({ request }) =>
        fail
          ? HttpResponse.json({ detail: 'x' }, { status: 500 })
          : HttpResponse.json(salesReportOf(new URL(request.url).searchParams)),
      ),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    expect(await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
    fail = true;
    await user.click(screen.getByRole('button', { name: 'به‌روزرسانی گزارش' }));
    expect(
      await screen.findByText(
        'به‌روز کردن گزارش ناموفق بود. اعداد زیر از آخرین بارگذاری‌اند.',
        {},
        { timeout: 8000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
    // Said on the page only: the corner tray has nothing about it.
    expect(screen.queryByText(/آماده نشد/)).not.toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
    await waitForGone('به‌روز کردن گزارش ناموفق بود. اعداد زیر از آخرین بارگذاری‌اند.');
  }, 15_000);

  it('keeps waiting while lang builds for a minute and a half, then shows the report', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let building = true;
    server.use(
      http.get(REPORT, ({ request }) =>
        building
          ? HttpResponse.json({ code: 'report_building' }, { status: 202 })
          : HttpResponse.json(salesReportOf(new URL(request.url).searchParams)),
      ),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    await screen.findByText(/در حال آماده شدن است/);
    await vi.advanceTimersByTimeAsync(90_000);
    expect(screen.getByText(/در حال آماده شدن است/)).toBeInTheDocument();
    building = false;
    await vi.advanceTimersByTimeAsync(6_000);
    expect(await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
    expect(screen.queryByText('گزارش بارگذاری نشد')).not.toBeInTheDocument();
  }, 15_000);

  it('stops at once when lang’s build failed, and says so', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let asked = 0;
    server.use(
      http.get(REPORT, () =>
        ++asked === 1
          ? HttpResponse.json({ code: 'report_building' }, { status: 202 })
          : HttpResponse.json({ code: 'report_failed' }, { status: 500 }),
      ),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    expect(
      await screen.findByText('ساختن گزارش این بازه انجام نشد. یک دقیقهٔ دیگر دوباره تلاش کنید.', {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'تلاش دوباره' })).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(asked).toBe(2);
  }, 15_000);

  it('keeps building when the page is left, and the corner takes the user back to that view (phase 3)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    let building = true;
    let asked = 0;
    server.use(
      http.get(REPORT, ({ request }) => {
        asked += 1;
        return building
          ? HttpResponse.json({ code: 'report_building' }, { status: 202 })
          : HttpResponse.json(salesReportOf(new URL(request.url).searchParams));
      }),
    );
    loginAs(REZA);
    const router = renderApp('/sales/manager/report?period=last&compare=previous');
    await screen.findByText(/در حال آماده شدن است/);
    await router.navigate('/sales/manager');
    // A short title in the pill; the view's name, range and comparison in its tooltip and name.
    const pill = await screen.findByRole('group', { name: /^گزارش در حال ساخت…/ });
    expect(pill).toHaveAccessibleName(/گزارش فروش.*ماه قبل.*در برابر دورهٔ قبل/);
    expect(within(pill).getByText('گزارش در حال ساخت…')).toBeVisible();
    // Nothing to close while it's still being made.
    expect(screen.queryByRole('button', { name: 'بستن این پیام' })).not.toBeInTheDocument();
    building = false;
    await vi.advanceTimersByTimeAsync(6_000);
    expect(await screen.findByRole('button', { name: 'مشاهده' })).toBeVisible();
    expect(screen.getByRole('group', { name: /^گزارش آماده شد/ })).toHaveAccessibleName(
      /در برابر دورهٔ قبل/,
    );
    // Said once, politely, for screen readers.
    expect(
      screen.getAllByRole('status').filter((one) => /گزارش آماده شد/.test(one.textContent)),
    ).toHaveLength(1);
    const done = asked;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(asked).toBe(done);
    await user.click(screen.getByRole('button', { name: 'مشاهده' }));
    expect(router.state.location.pathname).toBe('/sales/manager/report');
    expect(new URLSearchParams(router.state.location.search).get('period')).toBe('last');
    expect(new URLSearchParams(router.state.location.search).get('compare')).toBe('previous');
    expect(await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
    // Its numbers were kept: going back asked nothing, and the corner is empty again.
    expect(asked).toBe(done);
    expect(screen.queryByRole('button', { name: 'مشاهده' })).not.toBeInTheDocument();
  }, 20_000);

  it('downloads the Excel file once lang has built it, one download at a time', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const saved: string[] = [];
    const created = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
    const revoked = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push(this.download);
    });
    onTestFinished(() => {
      created.mockRestore();
      revoked.mockRestore();
      click.mockRestore();
    });
    const sinces: (string | null)[] = [];
    server.use(
      http.get(`${REPORT}export/`, ({ request }) => {
        sinces.push(new URL(request.url).searchParams.get('since'));
        return sinces.length < 3
          ? HttpResponse.json(
              { code: 'report_building', since: '2026-12-04T20:00:00+03:30' },
              { status: 202 },
            )
          : new HttpResponse(new Blob(['xlsx']), {
              headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition':
                  'attachment; filename="sales-report-2026-12-01-2026-12-04.xlsx"',
              },
            });
      }),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    await user.click(
      await screen.findByRole('button', { name: 'دریافت فایل اکسل گزارش کل این بازه' }),
    );
    // One download at a time: the button is a spinner until the file comes.
    expect(
      await screen.findByRole('status', { name: 'در حال آماده کردن فایل اکسل…' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'دریافت فایل اکسل گزارش کل این بازه' }),
    ).not.toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(4_000);
    await waitFor(() => {
      expect(saved).toEqual(['sales-report-2026-12-01-2026-12-04.xlsx']);
    });
    // lang's own `since`, echoed on each poll (never the browser's clock).
    expect(sinces).toEqual([null, '2026-12-04T20:00:00+03:30', '2026-12-04T20:00:00+03:30']);
    expect(
      await screen.findByRole('button', { name: 'دریافت فایل اکسل گزارش کل این بازه' }),
    ).toBeVisible();
  }, 15_000);

  it('reads one day of product sales at a time and steps to the next (review P2-7)', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    renderApp('/sales/manager/report');
    const days = await screen.findByRole('slider', { name: 'فروش هر روز' });
    days.focus();
    await user.keyboard('{Home}');
    const previous = screen.getByRole('button', { name: 'روز قبل' });
    const next = screen.getByRole('button', { name: 'روز بعد' });
    expect(previous).toBeDisabled();
    const first = days.getAttribute('aria-valuetext');
    expect(first).toMatch(/فروش محصولات: .+ تومان/);
    await user.click(next);
    expect(days).toHaveAttribute('aria-valuenow', '2');
    expect(days.getAttribute('aria-valuetext')).not.toBe(first);
    expect(previous).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'بستن این روز' }));
    expect(screen.queryByRole('button', { name: 'روز بعد' })).not.toBeInTheDocument();
  });

  it('says a refused range is refused instead of loading forever (F06)', async () => {
    server.use(http.get(REPORT, () => HttpResponse.json({ to: ['x'] }, { status: 400 })));
    loginAs(REZA);
    renderApp('/sales/manager/report?period=last');
    expect(
      await screen.findByText('این بازه یا فیلتر پذیرفته نشد. بازهٔ دیگری انتخاب کنید.'),
    ).toBeInTheDocument();
  });

  it('never shows one filter’s title over another’s numbers (F07)', async () => {
    const user = userEvent.setup();
    // k1's answer waits until the test lets it go, so "while it loads" is a state, not a race.
    let release = () => {};
    const answered = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(REPORT, async ({ request }) => {
        const search = new URL(request.url).searchParams;
        if (search.get('source')) await answered;
        return HttpResponse.json(salesReportOf(search));
      }),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید');
    await user.click(screen.getByRole('button', { name: /^منبع لید:/ }));
    await user.click(screen.getByRole('option', { name: /کمپین وبینار آلمان/ }));
    // While k1 loads, the last view's numbers are gone (and so is its export link).
    await waitFor(() => {
      expect(screen.queryByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /اکسل/ })).not.toBeInTheDocument();
    release();
    expect(await screen.findByText('۹ قرارداد از ۱۸۰ لید')).toBeInTheDocument();
  });

  it('names a picked source without leads, and an unknown one, never as all sources (F08)', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    const router = renderApp('/sales/manager/report?source=k6');
    expect(
      await screen.findByText('در این بازه از «کمپین بورسیهٔ هلند» لیدی نیامده'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^منبع لید: کمپین بورسیهٔ هلند/ }),
    ).toBeInTheDocument();
    await router.navigate('/sales/manager/report?source=k999');
    expect(await screen.findByText('این منبع پیدا نشد')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^منبع لید: منبع ناشناخته/ })).toBeInTheDocument();
    expect(screen.queryByText('ماه قبل را ببینید')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'نمایش همهٔ منابع' }));
    expect(router.state.location.search).toBe('');
    // Let that view's report arrive here: left in flight, a slow runner answered it during the
    // next test, which counts every request (F09 saw a stray `period=month`).
    expect(await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
  });

  it('checks a custom range’s days before asking lang (F09)', async () => {
    const today = '2026-12-03';
    const range = (from: string, to: string) => rangeProblem({ period: 'range', from, to }, today);
    expect(range('2026-02-30', '2026-03-02')).toBe('invalid');
    expect(range('2025-02-29', '2025-03-02')).toBe('invalid');
    expect(range('2024-02-29', '2024-03-02')).toBeNull();
    expect(range('2026-13-01', '2026-12-01')).toBe('invalid');
    expect(range('', '2026-12-01')).toBe('invalid');
    expect(range('2026-12-02', '2026-12-01')).toBe('reversed');
    expect(range('2099-01-01', '2099-01-02')).toBe('futureStart');
    expect(range('2026-12-01', '2026-12-09')).toBeNull(); // lang stops at today
    expect(range('2025-12-03', '2026-12-03')).toBeNull(); // 366 days
    expect(range('2025-12-02', '2026-12-03')).toBe('tooLong');

    const asked = counted();
    loginAs(REZA);
    renderApp('/sales/manager/report?period=range&from=2099-01-01&to=2099-01-02');
    expect(await screen.findByText(/روز اول هنوز نرسیده است/)).toBeInTheDocument();
    expect(asked).toEqual([]);
  });

  it('switches the consultation kind without asking lang again (F11)', async () => {
    const user = userEvent.setup();
    const asked = counted();
    loginAs(REZA);
    const router = renderApp('/sales/manager/report?start=consultation');
    expect(await screen.findByText('۴۶ قرارداد از ۲۳۶ مشاورهٔ برگزارشده')).toBeInTheDocument();
    const before = asked.length;
    await user.click(screen.getByRole('button', { name: /^نوع مشاوره:/ }));
    await user.click(screen.getByRole('option', { name: /^غیرحضوری/ }));
    expect(router.state.location.search).toBe('?start=consultation&kind=online');
    expect(await screen.findByText('نرخ تبدیل مشاورهٔ غیرحضوری به قرارداد')).toBeInTheDocument();
    expect(asked.length).toBe(before);
    expect(asked.every((search) => !search.includes('kind'))).toBe(true);
  });

  it('previews the phone’s periods as lang’s Jalali months in English too (F10)', async () => {
    const user = userEvent.setup();
    await i18n.changeLanguage('en');
    loginAs(REZA);
    renderApp('/sales/manager/report');
    await user.click(await screen.findByRole('button', { name: /^This month/ }));
    const sheet = await screen.findByRole('dialog');
    const { from } = monthRange('persian', 0);
    // The Jalali month's first day, written in English («22 November»), not 1 December.
    const first = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(
      new Date(`${from}T12:00:00`),
    );
    expect(within(sheet).getByText(new RegExp(`^, ${first} to `))).toBeInTheDocument();
  });
  it('asks lang nothing for a seller sent away from it', async () => {
    const asked = counted();
    loginAs(NIMA);
    const router = renderApp('/sales/manager/report');
    await screen.findByRole('heading', { name: /^سلام نیما، / });
    expect(router.state.location.pathname).toBe('/sales');
    expect(asked).toEqual([]);
  });
  // endregion

  // region The way to a contract (4A, 4B)
  it('shows how long the contracts took and how many touches, outliers apart', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    renderApp('/sales/manager/report');
    const section = await screen.findByRole('region', { name: 'مسیر مشتری تا قرارداد' });
    expect(
      within(section).getByText('۶۱ قراردادی که در این بازه بسته شد، از اولین آشنایی تا امضا'),
    ).toBeInTheDocument();
    expect(
      within(section).getByRole('img', {
        name: /^قراردادها بر حسب مدت از اولین آشنایی: تا ۷ روز: ۶/,
      }),
    ).toBeInTheDocument();
    expect(within(section).getByText('۴۷')).toBeInTheDocument();
    // The outliers' names open from their pill, each to the customer's page.
    // AUDIT.md R2-3: the pill is a 44 px target.
    expect(
      within(section).getByText('۳ قرارداد دورافتاده (بیش از ۲ سال) جدا شد').closest('summary'),
    ).toHaveClass('min-h-11');
    await user.click(within(section).getByText('۳ قرارداد دورافتاده (بیش از ۲ سال) جدا شد'));
    expect(within(section).getByRole('link', { name: 'سارا محمدی' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/sales\/customers\/31$/),
    );
    // No contract without touches: the touches start at one; incoming calls aren't stored yet.
    expect(
      within(section).getByRole('img', {
        name: 'قراردادها بر حسب تعداد ارتباط، از ۱ تا ۱۰ و بیشتر؛ میانه ۵',
      }),
    ).toBeInTheDocument();
    expect(
      within(section).getByRole('img', {
        name: 'ترکیب ارتباط‌ها برای هر قرارداد: ۲٫۴ تماس، ۱٫۳ پیام، ۰٫۹ مشاوره، ۰٫۳ مراجعه',
      }),
    ).toBeInTheDocument();
    expect(within(section).getByText('۳٫۱')).toBeInTheDocument();
  });

  it('names the outliers without links for the founders, and shows a «۰» bar when there is one', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(REPORT, ({ request }) => {
        const report = salesReportOf(new URL(request.url).searchParams);
        const histogram = report.journey.touches.histogram.map((bar) =>
          bar.touches === 0 ? { ...bar, count: 2 } : bar,
        );
        return HttpResponse.json({
          ...report,
          journey: { ...report.journey, touches: { ...report.journey.touches, histogram } },
        });
      }),
    );
    loginAs(BAHAR);
    renderApp('/founders/sales-report');
    const section = await screen.findByRole('region', { name: 'مسیر مشتری تا قرارداد' });
    await user.click(within(section).getByText('۳ قرارداد دورافتاده (بیش از ۲ سال) جدا شد'));
    expect(within(section).getByText('سارا محمدی')).toBeInTheDocument();
    expect(within(section).queryByRole('link', { name: 'سارا محمدی' })).toBeNull();
    expect(
      within(section).getByRole('img', { name: /^قراردادها بر حسب تعداد ارتباط، از ۰ تا/ }),
    ).toBeInTheDocument();
  });

  it('says so when no contract was signed', async () => {
    loginAs(REZA);
    renderApp('/sales/manager/report?period=range&from=2026-11-01&to=2026-11-02');
    const section = await screen.findByRole('region', { name: 'مسیر مشتری تا قرارداد' });
    expect(within(section).getByText('در این بازه قراردادی بسته نشده است.')).toBeInTheDocument();
    expect(within(section).queryByRole('img')).toBeNull();
  });
  // endregion
  // region «منابع قراردادها» (round 3, phase 4)
  it('traces every contract of the range back to its source, whatever the funnel shows', async () => {
    loginAs(REZA);
    renderApp('/sales/manager/report?source=c2');
    const card = await screen.findByRole('region', { name: 'منابع قراردادها' });
    // The funnel follows one source's assigned leads; the card still counts all 61 wins.
    expect(within(card).getByText('۶۱')).toBeInTheDocument();
    expect(
      within(card).getByText(/به منبع لیدی که فروشش به نام فروشنده ثبت شد.$/),
    ).toBeInTheDocument();
    expect(within(card).queryByText(/اولین آشنایی/)).toBeNull();
    const rows = within(within(card).getByRole('list')).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/^کمپین وبینار آلمانکمپین۱۸۳۰٪$/),
      expect.stringMatching(/^درخواست تماسسیستم۱۲۲۰٪$/),
      expect.stringMatching(/^اینستاگراممنبع تیم۹۱۵٪$/),
      expect.stringMatching(/^تخمین شانس پذیرشسیستم۸۱۳٪$/),
      expect.stringMatching(/^کمپین جشنوارهٔ پاییزکمپین۶۹٫۸٪$/),
      expect.stringMatching(/^گوگل ادزمنبع تیم۴۶٫۶٪$/),
      expect.stringMatching(/^نامشخص یا حذف‌شدهنامشخص یا حذف‌شده۴۶٫۶٪$/),
    ]);
    expect(within(card).getByText(/جمعشان ممکن است ۱۰۰ نشود/)).toBeInTheDocument();
    // The funnel's own end says whose contracts it counts.
    expect(screen.getAllByText('قرارداد از این لیدها').length).toBeGreaterThan(0);
  });

  it('says the forward funnel and the card count different contracts', async () => {
    loginAs(REZA);
    renderApp('/sales/manager/report');
    expect(
      await screen.findByText(/قیف لیدهایی را دنبال می‌کند که در این بازه تخصیص یافتند/),
    ).toBeInTheDocument();
  });

  it('switches the contract sources to a table', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    renderApp('/sales/manager/report');
    const card = await screen.findByRole('region', { name: 'منابع قراردادها' });
    await user.click(within(card).getByRole('button', { name: 'فهرست' }));
    const table = within(card).getByRole('table', { name: /^۶۱ قرارداد در .*، به ترتیب تعداد$/ });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['منبع', 'نوع', 'قرارداد', 'سهم']);
    expect(
      within(table).getByRole('rowheader', { name: 'کمپین وبینار آلمان' }),
    ).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'فهرست' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('compares each source with the other range, new and gone ones too', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    renderApp('/sales/manager/report?compare=previous');
    const card = await screen.findByRole('region', { name: 'منابع قراردادها' });
    expect(within(card).getByText('قبل: ۴۹')).toBeInTheDocument();
    // «کمپین جشنوارهٔ پاییز» had no contracts before: «تازه», not a percentage of nothing.
    expect(
      within(card).getByRole('img', { name: 'در دورهٔ قبل قراردادی از این منبع نبود' }),
    ).toHaveTextContent('تازه');
    expect(within(card).getByRole('img', { name: '۴ بیشتر از دورهٔ قبل' })).toHaveAttribute(
      'data-tone',
      'good',
    );
    await user.click(within(card).getByRole('button', { name: 'فهرست' }));
    expect(within(card).getByRole('columnheader', { name: 'دورهٔ قبل' })).toBeInTheDocument();
  });

  it('shows zero contracts as zero, with no percentages', async () => {
    loginAs(REZA);
    renderApp('/sales/manager/report?period=range&from=2026-11-01&to=2026-11-02');
    const card = await screen.findByRole('region', { name: 'منابع قراردادها' });
    expect(within(card).getByText(/قراردادی بسته نشده$/)).toBeInTheDocument();
    expect(within(card).queryByText(/٪/)).toBeNull();
    expect(within(card).queryByRole('button', { name: 'فهرست' })).toBeNull();
  });

  it('lists the contract sources with bars on a phone, each read as one line', async () => {
    onPhone();
    loginAs(REZA);
    renderApp('/sales/manager/report');
    const card = await screen.findByRole('region', { name: 'منابع قراردادها' });
    expect(within(card).queryByRole('button', { name: 'نمودار' })).toBeNull();
    expect(
      within(card).getByRole('listitem', { name: 'کمپین وبینار آلمان، کمپین: ۱۸ قرارداد، ۳۰٪' }),
    ).toBeInTheDocument();
  });

  it('shows the contract sources on the founders’ report too', async () => {
    loginAs(BAHAR);
    renderApp('/founders/sales-report');
    expect(await screen.findByRole('region', { name: 'منابع قراردادها' })).toBeInTheDocument();
  });
  // endregion

  it('compares with the previous period from the address, coloured by meaning (phase 7)', async () => {
    loginAs(REZA);
    renderApp('/sales/manager/report?compare=previous');
    // The funnel's rate in points, never a percent of a percent; each step's other number.
    expect(
      await screen.findByRole('img', { name: '۰٫۵ واحد درصد بیشتر از دورهٔ قبل' }),
    ).toHaveTextContent('▲ ۰٫۵ واحد درصد');
    expect(screen.getByText(/· قبل: ۴٫۴٪/)).toBeInTheDocument();
    expect(screen.getByText('قبل: ۱٬۱۰۲')).toBeInTheDocument();
    expect(screen.getByText(/نوار خط‌چین: همان مرحله در دورهٔ قبل/)).toBeInTheDocument();
    // More contracts is better; more cancellations worse; a shorter way better; «مانده» neither.
    expect(screen.getAllByRole('img', { name: '۲۴٪ بیشتر از دورهٔ قبل' })[0]).toHaveAttribute(
      'data-tone',
      'good',
    );
    expect(screen.getByRole('img', { name: '۱۰۰٪ بیشتر از دورهٔ قبل' })).toHaveAttribute(
      'data-tone',
      'bad',
    );
    expect(screen.getByRole('img', { name: '۶ روز کمتر از دورهٔ قبل' })).toHaveAttribute(
      'data-tone',
      'good',
    );
    // The funnel's end, the contracts and «منابع قراردادها»'s total.
    expect(screen.getAllByText('قبل: ۴۹')).toHaveLength(3);
    expect(screen.getByText(/ستون کم‌رنگ: همان روزِ دورهٔ قبل/)).toBeInTheDocument();
    expect(screen.getByText(/در برابر/)).toBeInTheDocument();
  });

  it('identifies missing exchange rates in the comparison period and hides financial growth', async () => {
    server.use(
      http.get(REPORT, ({ request }) => {
        const search = new URL(request.url).searchParams;
        const report = salesReportOf(search);
        return HttpResponse.json({
          ...report,
          missing_rates: [],
          compare: salesReportOf(search, true),
        });
      }),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report?compare=previous');

    const contracts = await screen.findByRole('region', { name: 'مبلغ قراردادها' });
    const products = screen.getByRole('region', { name: 'فروش محصولات' });
    expect(
      within(contracts).getByText(/^بازهٔ مقایسه — مبلغ‌های دلار آمریکا نرخ تبدیل ندارند/),
    ).toBeVisible();
    for (const card of [contracts, products]) {
      expect(within(card).queryByRole('img', { name: /٪ (بیشتر|کمتر) از دورهٔ قبل/ })).toBeNull();
    }
    expect(screen.queryByText(/^بازهٔ اصلی — مبلغ‌های/)).not.toBeInTheDocument();
  });

  it('picks a comparison from its popover, and «بدون مقایسه» takes it away', async () => {
    const user = userEvent.setup();
    loginAs(REZA);
    renderApp('/sales/manager/report');
    await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید');
    expect(screen.queryByText('قبل: ۱٬۱۰۲')).not.toBeInTheDocument();
    const [picker] = screen
      .getAllByRole('button', { name: /^مقایسه$/ })
      .filter((button) => button.getAttribute('aria-haspopup') === 'listbox');
    if (!picker) throw new Error('no compare picker');
    await user.click(picker);
    await user.click(screen.getByRole('option', { name: /^دورهٔ قبل/ }));
    expect(await screen.findByText('قبل: ۱٬۱۰۲')).toBeInTheDocument();
    await user.click(picker);
    await user.click(screen.getByRole('option', { name: /^بدون مقایسه/ }));
    await waitForGone('قبل: ۱٬۱۰۲');
  });

  it('refuses a compared range longer than a year before asking lang', async () => {
    loginAs(REZA);
    const asked = vi.fn();
    server.events.on('request:start', ({ request }) => {
      if (request.url.includes('/manager/report/')) asked(request.url);
    });
    onTestFinished(() => server.events.removeAllListeners());
    renderApp('/sales/manager/report?compare=range&cfrom=2025-01-01&cto=2026-11-30');
    expect(await screen.findByText(/بازهٔ مقایسه حداکثر ۳۶۶ روز است/)).toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });
  // region Round 3, phase 3: snapshots and the corner tray
  it('keeps a finished report as it is: time, focus, reconnect, coming back and sales changes ask nothing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const asked = counted();
    loginAs(REZA);
    const router = renderApp('/sales/manager/report');
    expect(await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
    expect(asked).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    await vi.advanceTimersByTimeAsync(6 * 60_000);
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('online'));
    // A lead assigned, a payment: every sales query is refreshed, the report is not.
    await queryClient.invalidateQueries({ queryKey: SALES_KEY });
    await router.navigate('/sales/manager');
    await router.navigate('/sales/manager/report');
    expect(await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(asked).toHaveLength(1);
    expect(screen.getByText(/^ساخته‌شده امروز ساعت /)).toBeInTheDocument();
  }, 20_000);

  it('keeps a job’s address without the app’s base, as the router navigates', async () => {
    const { routerPath } = await import('./query');
    expect(routerPath('/panel/sales/manager/report', '/panel')).toBe('/sales/manager/report');
    expect(routerPath('/sales/manager/report', '/panel')).toBe('/sales/manager/report');
    expect(routerPath('/panelist/x', '/panel')).toBe('/panelist/x');
    expect(routerPath('/sales/manager/report', '')).toBe('/sales/manager/report');
  });

  it('asks once for the same view from two places', async () => {
    const asked = counted();
    loginAs(REZA);
    const search = new URLSearchParams('period=last');
    await Promise.all([
      queryClient.query(
        (await import('./query')).salesReportQuery(
          (await import('./api')).reportFilterOf(search),
          '/sales/manager/report',
        ),
      ),
      (await import('./reportJobs')).startReportJob(
        (await import('./api')).reportFilterOf(search),
        { returnTo: '/founders/sales-report?period=last' },
      ),
    ]);
    expect(asked).toHaveLength(1);
  });

  it('labels each build when the range changes mid-build, in one card', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server.use(
      http.get(REPORT, () => HttpResponse.json({ code: 'report_building' }, { status: 202 })),
    );
    loginAs(REZA);
    const router = renderApp('/sales/manager/report');
    await screen.findByText(/در حال آماده شدن است/);
    await router.navigate('/sales/manager/report?period=last');
    await screen.findByText(/ماه قبل در حال آماده شدن است/);
    await router.navigate('/sales/manager');
    await screen.findByRole('group', { name: /ماه قبل/ });
    // One pill each, stacked, newest first; each names its own range.
    const pills = screen.getAllByRole('group', { name: /^گزارش در حال ساخت…/ });
    expect(pills).toHaveLength(2);
    expect(pills[0]).toHaveAccessibleName(/ماه قبل/);
    expect(pills[1]).toHaveAccessibleName(/این ماه/);
  }, 20_000);

  it('says a build took too long in the corner, with a retry, and stops asking', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    let building = true;
    let asked = 0;
    server.use(
      http.get(REPORT, ({ request }) => {
        asked += 1;
        return building
          ? HttpResponse.json({ code: 'report_building' }, { status: 202 })
          : HttpResponse.json(salesReportOf(new URL(request.url).searchParams));
      }),
    );
    loginAs(REZA);
    const router = renderApp('/sales/manager/report');
    await screen.findByText(/در حال آماده شدن است/);
    await router.navigate('/sales/manager');
    await vi.advanceTimersByTimeAsync(BUILD_WAIT_MS + 6_000);
    expect(await screen.findByRole('group', { name: /^زمان تمام شد/ })).toBeVisible();
    const stopped = asked;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(asked).toBe(stopped);
    building = false;
    await user.click(screen.getByRole('button', { name: 'دوباره' }));
    expect(await screen.findByRole('button', { name: 'مشاهده' })).toBeVisible();
  }, 20_000);

  it('finishes the Excel file after the page is left, and downloads it from the corner', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const saved: string[] = [];
    const created = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
    const revoked = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push(this.download);
    });
    onTestFinished(() => {
      created.mockRestore();
      revoked.mockRestore();
      click.mockRestore();
    });
    let polls = 0;
    server.use(
      http.get(`${REPORT}export/`, () =>
        ++polls < 4
          ? HttpResponse.json({ code: 'report_building', since: 's1' }, { status: 202 })
          : new HttpResponse(new Blob(['xlsx']), {
              headers: { 'Content-Disposition': 'attachment; filename="sales-report.xlsx"' },
            }),
      ),
    );
    loginAs(REZA);
    const router = renderApp('/sales/manager/report');
    await user.click(
      await screen.findByRole('button', { name: 'دریافت فایل اکسل گزارش کل این بازه' }),
    );
    await screen.findByRole('status', { name: 'در حال آماده کردن فایل اکسل…' });
    await router.navigate('/sales/manager');
    expect(await screen.findByRole('group', { name: /^اکسل در حال ساخت…/ })).toBeVisible();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await screen.findByRole('group', { name: /^اکسل آماده شد/ })).toBeVisible();
    // Away from its page it waits for a click: nothing saved by itself.
    expect(saved).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'دانلود' }));
    expect(saved).toEqual(['sales-report.xlsx']);
    expect(screen.queryByRole('group', { name: /^اکسل آماده شد/ })).not.toBeInTheDocument();
  }, 20_000);

  it('waits as long as lang says on a busy 503 and keeps its freshness target (R2)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const asks: (string | null)[] = [];
    server.use(
      http.get(`${REPORT}export/`, ({ request }) => {
        asks.push(new URL(request.url).searchParams.get('since'));
        if (asks.length === 1)
          return HttpResponse.json(
            { code: 'report_busy', since: 's1' },
            { status: 503, headers: { 'Retry-After': '30' } },
          );
        // No `since` of its own: the first target stays.
        if (asks.length === 2) return HttpResponse.json({ code: 'report_busy' }, { status: 503 });
        return new HttpResponse(new Blob(['xlsx']), {
          headers: { 'Content-Disposition': 'attachment; filename="sales-report.xlsx"' },
        });
      }),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    await user.click(
      await screen.findByRole('button', { name: 'دریافت فایل اکسل گزارش کل این بازه' }),
    );
    await waitFor(() => expect(asks).toHaveLength(1));
    await vi.advanceTimersByTimeAsync(29_000);
    expect(asks).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(2_000);
    await waitFor(() => expect(asks).toHaveLength(2));
    // No Retry-After on the second 503: the 5 s fallback.
    await vi.advanceTimersByTimeAsync(6_000);
    await waitFor(() => expect(asks).toHaveLength(3));
    expect(asks).toEqual([null, 's1', 's1']);
  }, 20_000);

  it('says so when the Excel file is an older copy (R3)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    server.use(
      http.get(
        `${REPORT}export/`,
        () =>
          new HttpResponse(new Blob(['xlsx']), {
            headers: {
              'Content-Disposition': 'attachment; filename="sales-report.xlsx"',
              'X-Report-Stale': '1',
            },
          }),
      ),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    await user.click(
      await screen.findByRole('button', { name: 'دریافت فایل اکسل گزارش کل این بازه' }),
    );
    expect(await screen.findByText(/از آخرین نسخهٔ ذخیره‌شده ساخته شده/)).toBeVisible();
  }, 15_000);

  it('forgets the builds and files of an account that logs out', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server.use(
      http.get(REPORT, () => HttpResponse.json({ code: 'report_building' }, { status: 202 })),
    );
    loginAs(REZA);
    const router = renderApp('/sales/manager/report');
    await screen.findByText(/در حال آماده شدن است/);
    await router.navigate('/sales/manager');
    await screen.findByRole('group', { name: /^گزارش در حال ساخت…/ });
    const { clearPersistedCache } = await import('@/lib/api/persist');
    clearPersistedCache();
    await waitFor(() =>
      expect(screen.queryByRole('group', { name: /^گزارش در حال ساخت…/ })).not.toBeInTheDocument(),
    );
  }, 20_000);
  // endregion
});
