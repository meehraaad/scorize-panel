import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { monthRange } from '@/lib/calendar';
import { salesReportOf } from '@/mocks/salesReport';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { rangeProblem } from './api';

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
    expect(screen.getByText(/^مبلغ‌های دلار آمریکا نرخ تبدیل ندارند/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'دریافت فایل اکسل گزارش کل این بازه' }),
    ).toHaveAttribute('href', '/api/sales/v1/manager/report/export/?period=month');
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
    expect(await screen.findByText('۴۶ قرارداد از ۲۳۶ مشاورهٔ برگزارشده')).toBeInTheDocument();
    // Whatever the filter, the big number is the conversion rate (the last step over the first).
    expect(screen.getByText('۱۹٪')).toBeInTheDocument();
    expect(
      screen.getByText('مشاورهٔ حضوری ۲۹٪ به قرارداد رسید و غیرحضوری ۱۳٪.'),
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
      screen.getByRole('img', { name: /^قیف لید: ۱۸۰ لید، ۱۵۱ تماس، ۱۴ خرید محصول$/ }),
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
      screen.queryByRole('link', { name: 'دریافت فایل اکسل گزارش کل این بازه' }),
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
    expect(screen.queryByRole('link', { name: /اکسل/ })).not.toBeInTheDocument();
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

  it('shows the last numbers while newer ones are built, then the new ones (phase 4)', async () => {
    let asked = 0;
    server.use(
      http.get(REPORT, ({ request }) => {
        const report = salesReportOf(new URL(request.url).searchParams);
        return HttpResponse.json(
          ++asked === 1 ? { ...report, stale: true, built_at: '2026-12-04T07:12:00Z' } : report,
        );
      }),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    expect(await screen.findByText('در حال به‌روزرسانی…')).toBeInTheDocument();
    expect(screen.getByText(/^اعداد زیر از ساعت ۱۰:۴۲/)).toBeInTheDocument();
    expect(screen.getByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
    await waitForGone('در حال به‌روزرسانی…');
    expect(asked).toBe(2);
  }, 15_000);

  it('says the report is busy after a minute of building, and tries again (phase 4)', async () => {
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
    await vi.advanceTimersByTimeAsync(62_000);
    expect(
      await screen.findByText(
        'گزارش این بازه در حال آماده شدن است. چند ثانیهٔ دیگر دوباره تلاش کنید.',
      ),
    ).toBeInTheDocument();
    building = false;
    await user.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
    expect(await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).toBeInTheDocument();
  }, 15_000);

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
    server.use(
      http.get(REPORT, async ({ request }) => {
        const search = new URL(request.url).searchParams;
        if (search.get('source')) await delay(400);
        return HttpResponse.json(salesReportOf(search));
      }),
    );
    loginAs(REZA);
    renderApp('/sales/manager/report');
    await screen.findByText('۶۱ قرارداد از ۱٬۲۴۸ لید');
    await user.click(screen.getByRole('button', { name: /^منبع لید:/ }));
    await user.click(screen.getByRole('option', { name: /کمپین وبینار آلمان/ }));
    // While k1 loads, the last view's numbers are gone (and so is its export link).
    expect(screen.queryByText('۶۱ قرارداد از ۱٬۲۴۸ لید')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /اکسل/ })).not.toBeInTheDocument();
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
});
