import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { server } from '@/test/server';
import { onDesktop } from '@/test/viewport';

// Also covers features Django doesn't serve yet (src/lib/applicant/onServer.ts): switch them on.
vi.mock('@/lib/applicant/onServer', async (original) => {
  const { ON_SERVER } = await original<{ ON_SERVER: Record<string, boolean> }>();
  return { ON_SERVER: Object.fromEntries(Object.keys(ON_SERVER).map((key) => [key, true])) };
});

const SARA = 1; // owns products 1–2, a booked consultation, events, saved GPA (src/mocks/applicant.ts)
const MARYAM = 2; // no contract, nothing bought: the page is open to her too

const open = async (id: number, path = '/services') => {
  localStorage.setItem('scorize.mock.session', String(id));
  renderApp(path);
  await screen.findByRole('heading', { name: 'آکادمی', level: 1 });
};

const tab = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'بخش‌های آکادمی' })).getByRole('button', { name });

describe('the academy', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('opens on phones at night: stories, a stage pick and the shelves', async () => {
    const user = userEvent.setup();
    await open(SARA);
    expect(tab(/^ویترین/)).toHaveAttribute('aria-pressed', 'true');
    const stories = screen.getByRole('tablist', { name: 'پیشنهادهای آکادمی' });
    const storyTabs = within(stories).getAllByRole('tab');
    expect(storyTabs).toHaveLength(3);
    expect(storyTabs[0]).toHaveAccessibleName('اپلای دکترا');
    expect(storyTabs[1]).toHaveAccessibleName('نگارش');
    expect(storyTabs[2]).toHaveAccessibleName('فروشگاه');
    expect(within(stories).getByRole('button', { name: 'زبان · به‌زودی' })).toBeVisible();
    expect(storyTabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('خودتان اپلای کنید، با مربی خودتان');

    const match = screen.getByRole('region', { name: 'الان کجای مسیرید؟' });
    await user.click(within(match).getByRole('button', { name: 'دارم مدارک را آماده می‌کنم' }));
    expect(
      within(match).getByRole('button', { name: 'دارم مدارک را آماده می‌کنم' }),
    ).toHaveAttribute('aria-pressed', 'true');

    const courses = screen.getByRole('region', { name: 'دوره‌ها و ویدیوها' });
    // Owned: watched in the panel.
    expect(within(courses).getByRole('link', { name: 'تماشای آمادگی تافل ۱۲۰' })).toHaveAttribute(
      'href',
      '/services/packages/1',
    );
    expect(screen.getByRole('region', { name: 'زبان و آزمون' })).toBeInTheDocument();
  });

  it('opens wide on the title row: wallet, self-apply, shelves and the coming soon band', async () => {
    onDesktop();
    await open(SARA);
    expect(screen.getByRole('button', { name: /اعتبار کیف پول/ })).toHaveTextContent('۵٬۰۰۰');
    expect(screen.queryByRole('tablist', { name: 'پیشنهادهای آکادمی' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'شروع کنید' })[0]).toHaveAttribute(
      'href',
      '/contract',
    );

    const courses = screen.getByRole('region', { name: 'دوره‌ها' });
    expect(within(courses).getByText('پرفروش‌ترین')).toBeInTheDocument();
    expect(
      within(courses)
        .getAllByRole('link', { name: /^تماشای/ })
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/services/packages/1', '/services/packages/2']);

    const events = screen.getByRole('region', { name: 'رویدادها، رایگان‌ها و ابزارها' });
    expect(within(events).getByRole('article', { name: /ویزای استارتاپ/ })).toHaveTextContent(
      '۴۲ جای خالی',
    );
    expect(within(events).getByText('۳٫۵')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'زبان و آزمون' })).toBeInTheDocument();
  });

  it('shows one shelf from its chip, in the address', async () => {
    const user = userEvent.setup();
    // Sara's contract has writing in it: the shelf is Maryam's.
    await open(MARYAM, '/services?shelf=courses');
    const chips = screen.getByRole('group', { name: 'نمایش بخش' });
    await user.click(within(chips).getByRole('button', { name: 'نگارش' }));
    expect(await screen.findByRole('region', { name: 'نگارش' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'دوره‌ها و ویدیوها' })).not.toBeInTheDocument();
    // Back to all: the night top again.
    await user.click(within(chips).getByRole('button', { name: 'همه' }));
    expect(await screen.findByRole('tablist', { name: 'پیشنهادهای آکادمی' })).toBeInTheDocument();
  });

  it('buys a free film and opens it', async () => {
    const user = userEvent.setup();
    await open(MARYAM, '/services?shelf=courses');
    await user.click(screen.getByRole('button', { name: 'تماشای قدم‌های اول مهاجرت' }));
    expect(
      await screen.findByRole('heading', { name: 'قدم‌های اول مهاجرت', level: 1 }),
    ).toBeInTheDocument();
  });

  it('sends a paid course from its story to the payment page', async () => {
    const user = userEvent.setup();
    await open(MARYAM);
    await user.click(screen.getByRole('tab', { name: 'فروشگاه' }));
    const story = screen.getByRole('tabpanel', {
      name: 'کارگاه جامع نگارش انگیزه‌نامه و استادی‌پلن',
    });
    await user.click(within(story).getByRole('button', { name: /خرید کارگاه/ }));
    // Maryam has no invoices in the fake: the payment page says so, at the right address.
    expect(await screen.findByText('این پرداخت پیدا نشد')).toBeInTheDocument();
  });

  it('signs up for a free webinar', async () => {
    const user = userEvent.setup();
    await open(MARYAM, '/services?shelf=events');
    const webinar = screen.getByRole('article', { name: 'اپلای کارشناسی ارشد کانادا ۲۰۲۷' });
    await user.click(within(webinar).getByRole('button', { name: 'ثبت‌نام' }));
    expect(await within(webinar).findByRole('link', { name: 'ثبت‌نام کرده‌اید' })).toHaveAttribute(
      'href',
      '/services/events/31',
    );
  });

  it('asks to hear about language classes, and takes it back', async () => {
    const user = userEvent.setup();
    await open(MARYAM, '/services?shelf=language');
    await user.click(screen.getByRole('button', { name: 'خبرم کن' }));
    const on = await screen.findByRole('button', { name: 'وقتی آماده شد خبرتان می‌کنیم' });
    expect(on).toHaveAttribute('aria-pressed', 'true');
    await user.click(on);
    expect(await screen.findByRole('button', { name: 'خبرم کن' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('calculates GPA from the courses', async () => {
    const user = userEvent.setup();
    await open(SARA, '/services?shelf=events');
    await user.click(screen.getByRole('button', { name: /محاسبه‌ی آنلاین GPA/ }));
    const gpa = screen.getByRole('region', { name: 'محاسبه‌ی آنلاین GPA' });
    expect(within(gpa).getByText('۱۱')).toBeInTheDocument(); // credits

    await user.click(within(gpa).getByRole('button', { name: 'افزودن درس' }));
    await user.click(within(gpa).getByRole('button', { name: 'ثبت و محاسبه' }));
    expect(within(gpa).getByRole('alert')).toHaveTextContent('برای هر درس نام');

    await user.type(within(gpa).getByLabelText('نام درس ۵'), 'Databases');
    await user.type(within(gpa).getByLabelText('واحد درس ۵'), '۳');
    await user.type(within(gpa).getByLabelText('نمره‌ی درس ۵'), '۲۰');
    expect(within(gpa).getByText('۱۴')).toBeInTheDocument();
    await user.click(within(gpa).getByRole('button', { name: 'ثبت و محاسبه' }));
    // Django's table: 18.5, 19, 17, 20 → 4 and 15.25 → 3, so (4×3 + 4×3 + 3×3 + 4×2 + 4×3) / 14.
    expect(await within(gpa).findByText('۳٫۷۹')).toBeInTheDocument();
  });

  it('lists what Sara bought: the next session, courses, events and what is finished', async () => {
    const user = userEvent.setup();
    await open(SARA);
    await user.click(tab(/^خریدهای من/));
    const next = await screen.findByRole('region', { name: 'جلسه‌ی بعدی' });
    expect(within(next).getByText('مشاوره‌ی تخصصی اپلای دکترا')).toBeInTheDocument();
    expect(within(next).getByRole('link', { name: 'ورود به جلسه' })).toHaveAttribute(
      'href',
      '/?session=41',
    );
    expect(within(next).getByRole('button', { name: 'افزودن به تقویم' })).toBeInTheDocument();
    const going = screen.getByRole('region', { name: 'در جریان' });
    expect(within(going).getByRole('link', { name: 'ادامه‌ی آمادگی تافل ۱۲۰' })).toHaveAttribute(
      'href',
      '/services/packages/1',
    );
    expect(within(going).getByText('اپلای کارشناسی ارشد کانادا ۲۰۲۷')).toBeInTheDocument();

    const done = screen.getByRole('region', { name: 'تمام‌شده' });
    expect(within(done).getByRole('link', { name: 'نوشتن SOP بدون اشتباه' })).toHaveAttribute(
      'href',
      '/services/events/32',
    );
    expect(within(done).getByRole('link', { name: 'تماشا' })).toBeInTheDocument();
    expect(within(done).getByText(/فیلم به‌زودی/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'اعتبار کیف پول' })).toHaveTextContent('۵٬۰۰۰');
    expect(screen.getByRole('link', { name: 'رسیدها و فاکتورها' })).toHaveAttribute(
      'href',
      '/payments',
    );
  });

  it('says so when nothing is bought yet, with the way to the store', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/applicant/v1/services/', () =>
        HttpResponse.json({
          credit: 0,
          webinar: null,
          packages: [],
          offer: null,
          consultations: { upcoming: [], total: 0 },
          events: [],
          gpa: { courses: [], result: null },
        }),
      ),
    );
    await open(MARYAM, '/services?tab=mine');
    expect(screen.getByText('هنوز چیزی اینجا نیست')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'رفتن به ویترین' }));
    expect(await screen.findByRole('region', { name: 'دوره‌ها و ویدیوها' })).toBeInTheDocument();
  });
});
