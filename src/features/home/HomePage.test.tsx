import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { toasts } from '@/test/toasts';
import '@/test/server';

// Also covers features Django doesn't serve yet (src/lib/applicant/onServer.ts): switch them on.
vi.mock('@/lib/applicant/onServer', async (original) => {
  const { ON_SERVER } = await original<{ ON_SERVER: Record<string, boolean> }>();
  return { ON_SERVER: Object.fromEntries(Object.keys(ON_SERVER).map((key) => [key, true])) };
});

const SARA = 1; // applicant with a contract (mock case in src/mocks/handlers.ts)
const MARYAM = 2; // staff, no applicant file of her own

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

const openHome = async () => {
  loginAs(SARA);
  renderApp('/');
  await screen.findByRole('heading', { name: 'سلام سارا، پرونده‌ی شما در مرحله‌ی اپلای است' });
};

const todos = () => screen.getByRole('region', { name: 'کارهای منتظر شما' });

describe('applicant home', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('shows the case: card, stages, tasks, ticket, deadlines and summary', async () => {
    await openHome();
    const card = screen.getByRole('region', { name: 'کارت پرونده' });
    expect(within(card).getByText('کانادا و آلمان')).toBeInTheDocument();
    expect(within(card).getByText('قرارداد پذیرش، نگارش و ویزا')).toBeInTheDocument();
    const current = within(card)
      .getAllByRole('listitem')
      .find((step) => step.getAttribute('aria-current') === 'step');
    expect(current).toHaveTextContent('اپلای');

    // Five tasks plus the recommendation and professor-list forms to fill in.
    expect(within(todos()).getAllByRole('listitem')).toHaveLength(7);
    expect(within(todos()).getByText(/۱۲۰ دلار کانادا/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'آپلود فایل' })).toHaveAttribute('href', '/documents');

    expect(screen.getByRole('region', { name: 'آخرین پیام‌های تیکت' })).toHaveTextContent(
      'کارنامه را در پرونده ثبت کردم',
    );
    expect(
      screen.getByRole('link', { name: /^University of Toronto، ۱۸ روز مانده، آماده‌ی ارسال$/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'خلاصه‌ی پرونده' })).toHaveTextContent(
      '۴۵٬۰۰۰٬۰۰۰',
    );
  });

  it('approves an application', async () => {
    const user = userEvent.setup();
    await openHome();
    await user.click(screen.getByRole('button', { name: 'تأیید اپلای McGill University' }));
    expect(
      await screen.findByRole('link', { name: /^McGill University، .* آماده‌ی ارسال$/ }),
    ).toBeInTheDocument();
    expect(within(todos()).queryByText(/McGill/)).not.toBeInTheDocument();
  });

  it('asks before rejecting an application', async () => {
    const user = userEvent.setup();
    await openHome();
    await user.click(screen.getByRole('button', { name: 'رد اپلای University of Waterloo' }));
    expect(screen.getByText(/اپلای University of Waterloo رد شود؟/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'انصراف' }));
    expect(screen.queryByText(/رد شود؟/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'رد اپلای University of Waterloo' }));
    await user.click(screen.getByRole('button', { name: 'رد اپلای' }));
    expect(await screen.findByText('۶ مورد')).toBeInTheDocument();
    expect(screen.queryByText('University of Waterloo')).not.toBeInTheDocument();
  });

  it('replies to the ticket and rates a reply', async () => {
    const user = userEvent.setup();
    await openHome();
    const ticket = screen.getByRole('region', { name: 'آخرین پیام‌های تیکت' });
    expect(within(ticket).getByText('۱ جدید')).toBeInTheDocument();

    await user.type(within(ticket).getByLabelText('پاسخ سریع به حسین رحیمی'), 'ممنون، عالی است');
    await user.click(within(ticket).getByRole('button', { name: 'ارسال' }));
    expect(await within(ticket).findByText('ممنون، عالی است')).toBeInTheDocument();
    expect(within(ticket).getByLabelText('پاسخ سریع به حسین رحیمی')).toHaveValue('');
    expect(within(ticket).queryByText('۱ جدید')).not.toBeInTheDocument();

    await user.click(within(ticket).getByRole('button', { name: 'امتیاز ۴ از ۵' }));
    expect(await within(ticket).findByText('امتیاز شما: ۴ از ۵')).toBeInTheDocument();
  });

  it('shows someone without a contract only the stories, each one a tab', async () => {
    loginAs(MARYAM);
    renderApp('/');
    const tabs = await screen.findByRole('tablist', { name: 'اسلایدهای خانه' });
    expect(within(tabs).getAllByRole('tab')).toHaveLength(4);
    // Nothing else on the home: no call card, no ways to start.
    expect(
      screen.queryByRole('region', { name: 'قبل از هر هزینه‌ای، مسیرتان را روشن کنید' }),
    ).toBeNull();
    expect(screen.queryByRole('region', { name: 'از کجا شروع کنیم؟' })).toBeNull();
  });

  it('the finder story shows the countries it checks under its banner', async () => {
    loginAs(MARYAM);
    renderApp('/');
    // Drawn for phones and for wide screens (one of them hidden by CSS).
    const [routes] = await screen.findAllByRole('list', { name: 'راه‌هایی که می‌سنجیم' });
    expect(routes).toBeInTheDocument();
  });

  it('matches the phone browser color to the selected story and clears it on leave', async () => {
    const root = document.documentElement;
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
    root.style.setProperty('--story-finder-top', '#16030f');
    root.style.setProperty('--story-consult-top', '#0b1c38');
    root.style.setProperty('--story-turkey-top', '#3e0a0e');
    onTestFinished(() => {
      meta.remove();
      root.style.removeProperty('--story-finder-top');
      root.style.removeProperty('--story-consult-top');
      root.style.removeProperty('--story-turkey-top');
    });
    const color = () => meta.content;
    const user = userEvent.setup();
    loginAs(MARYAM);
    renderApp('/');
    const tabs = await screen.findByRole('tablist', { name: 'اسلایدهای خانه' });
    expect(color()).toBe('#16030f');
    await user.click(within(tabs).getByRole('tab', { name: 'مشاوره' }));
    expect(color()).toBe('#0b1c38');
    expect(root.style.getPropertyValue('--story-chrome')).toBe('#0b1c38');
    const panels = screen.getAllByRole('tabpanel');
    const track = panels[0]?.parentElement;
    if (!track) throw new Error('Missing story track');
    panels.forEach((panel, index) => {
      Object.defineProperty(panel, 'offsetLeft', { value: -index * 360 });
    });
    track.scrollLeft = -1080;
    fireEvent.scroll(track);
    expect(color()).toBe('#3e0a0e');

    const [academy] = screen.getAllByRole('link', { name: 'آکادمی' });
    if (!academy) throw new Error('Missing Academy navigation');
    await user.click(academy);
    await waitFor(() => {
      expect(color()).toBe('#F6F4F7');
    });
    expect(root.style.getPropertyValue('--story-chrome')).toBe('');
  });

  it('saves the tablet form', async () => {
    const user = userEvent.setup();
    loginAs(MARYAM);
    renderApp('/background');
    await screen.findByRole('heading', { name: 'فرم سوابق', level: 1 });
    expect(
      screen.getByText('برای کامل شدن: شهر و دست‌کم یک مدرک با دانشگاه و معدل.'),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('شهر محل زندگی'), 'اصفهان');
    await user.click(screen.getByRole('button', { name: 'افزودن مدرک تحصیلی' }));
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی فرم' }));
    expect(screen.getByLabelText('دانشگاه')).toHaveFocus();
    expect(screen.getByLabelText('دانشگاه')).toHaveAccessibleDescription('این بخش را پر کنید.');
    await user.type(screen.getByLabelText('دانشگاه'), 'دانشگاه اصفهان');
    await user.type(screen.getByLabelText('معدل'), '۱۷٫۵');
    await user.click(screen.getByRole('button', { name: 'افزودن آزمون' }));
    await user.type(screen.getByLabelText('نمره'), '7');
    await user.click(screen.getByRole('button', { name: 'ذخیره‌ی فرم' }));
    expect(await toasts().findByText('فرم سوابق ذخیره شد.')).toBeInTheDocument();
    expect(await screen.findByText('فرم کامل است؛ مشاور همه‌چیز را دارد.')).toBeInTheDocument();
  });

  it('tells someone whose contract is in review where it stands', async () => {
    loginAs(SARA);
    localStorage.setItem('scorize.mock.access', 'pending');
    renderApp('/');
    expect(
      await screen.findByRole('heading', { name: 'سلام سارا، قرارداد شما ثبت شد', level: 1 }),
    ).toBeInTheDocument();
    const hero = screen.getByRole('region', { name: 'قرارداد پذیرش و نگارش · کانادا و آلمان' });
    const current = within(hero)
      .getAllByRole('listitem')
      .find((step) => step.getAttribute('aria-current') === 'step');
    expect(current).toHaveTextContent('بررسی و تأیید');
    expect(within(hero).queryByRole('button')).toBeNull();
    expect(within(hero).queryByRole('link')).toBeNull();
    // The prepayment is paid on the contract page; the home only points there.
    const action = screen.getByRole('link', { name: /یک کار در صفحه‌ی قرارداد/ });
    expect(action).toHaveAttribute('href', '/contract');
    expect(action).toHaveTextContent('پیش‌پرداخت قرارداد (۱٬۲۰۰٬۰۰۰ تومان) را بپردازید');
    expect(screen.queryByRole('region', { name: 'بخش‌هایی که به‌زودی فعال می‌شوند' })).toBeNull();
  });

  it('shows each service and where the visa stands (SVC4)', async () => {
    await openHome();
    const card = screen.getByRole('region', { name: 'خدمت‌های شما' });
    expect(within(card).getByText('ویزا · کانادا')).toBeInTheDocument();
    expect(within(card).getByText('مسئول: نگار صادقی')).toBeInTheDocument();
    const steps = within(card).getByRole('list', { name: 'مرحله‌های ویزا · کانادا' });
    // Done up to the appointment; the outcome is one "result" step until reached.
    expect(within(steps).getAllByText('انجام شد')).toHaveLength(2);
    expect(within(steps).getByText('نتیجه')).toBeInTheDocument();
    expect(within(steps).queryByText('ویزا رد شد')).toBeNull();
  });
});
