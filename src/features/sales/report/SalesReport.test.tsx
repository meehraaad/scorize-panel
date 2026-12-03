import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';

vi.mock('@/lib/applicant/onServer', async (original) => {
  const { ON_SERVER } = await original<{ ON_SERVER: Record<string, boolean> }>();
  return { ON_SERVER: { ...ON_SERVER, salesReport: true, foundersAssistant: true } };
});

const NIMA = 3; // seller
const REZA = 4; // sales manager
const BAHAR = 5; // a founder (no staff record)

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('sales report', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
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
    // What the two settled steps count rides on them.
    expect(screen.getAllByRole('img', { name: /^راهنما:/ })).toHaveLength(2);
    // «بدون پاسخ» in two: never called, and called but never answered.
    expect(screen.getByText('۱۴۰ تماس نگرفته · ۷۲ جواب نداد')).toBeInTheDocument();
    // Calls aren't stored in lang yet; money in a currency without a rate is named, not counted.
    expect(screen.getByText(/از مرکز تلفن به سیستم نمی‌آید/)).toBeInTheDocument();
    expect(screen.getByText('مدت مشاورهٔ غیرحضوری هنوز ثبت نمی‌شود')).toBeInTheDocument();
    expect(screen.getByText(/^مبلغ‌های دلار آمریکا نرخ تبدیل ندارند/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'دریافت فایل اکسل گزارش' })).toHaveAttribute(
      'href',
      '/api/sales/v1/manager/report/export/?period=month',
    );
    expect(screen.getByRole('region', { name: 'فعالیت‌ها' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'فروش و قرارداد' })).toBeInTheDocument();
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
    expect(await screen.findByText('قرارداد از ۲۳۶ مشاوره')).toBeInTheDocument();
    expect(
      screen.getByText('مشاورهٔ حضوری ۲۹٪ به قرارداد رسید و غیرحضوری ۱۳٪.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^نوع مشاوره:/ }));
    await user.click(screen.getByRole('option', { name: /^غیرحضوری/ }));
    expect(router.state.location.search).toBe('?start=consultation&kind=online');
    expect(await screen.findByText('نرخ تبدیل مشاورهٔ غیرحضوری به قرارداد')).toBeInTheDocument();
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
    expect(screen.queryByRole('link', { name: 'دریافت فایل اکسل گزارش' })).not.toBeInTheDocument();
  });
});
